import { type NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import cloudinary from '@/lib/cloudinary';
import { moderatePostContent } from "@/lib/moderation/moderatePost";
import { extractLinkPreview } from "@/lib/utils/fetchLinkPreview";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7);
  try {
    return jwt.verify(token, JWT_SECRET) as any;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request);
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 });
    }

    const client = await clientPromise;
    const db = client.db("socializenow");
    const posts = db.collection("posts");

    const userId = new ObjectId(user.userId);

    const postsList = await posts
      .aggregate([
        {
          // Feed público: esconde flagged/rejected; posts antigos sem
          // moderationStatus continuam visíveis ($nin casa campo ausente).
          $match: {
            moderationStatus: { $nin: ["flagged", "rejected"] },
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "authorId",
            foreignField: "_id",
            as: "author",
          },
        },
        {
          $unwind: "$author",
        },
        {
          $lookup: {
            from: "pages",
            localField: "pageId",
            foreignField: "_id",
            as: "pageData",
          },
        },
        {
          // Posts de páginas removidas pela moderação somem do feed
          $match: {
            $or: [
              { pageId: { $exists: false } },
              { "pageData.isDeleted": { $ne: true } },
            ],
          },
        },
        {
          $lookup: {
            from: "likes",
            let: { postId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [{ $eq: ["$postId", "$$postId"] }, { $eq: ["$userId", userId] }],
                  },
                },
              },
            ],
            as: "userLiked",
          },
        },
        {
          $lookup: {
            from: "comments",
            localField: "_id",
            foreignField: "postId",
            as: "comments",
          },
        },
        {
          $lookup: {
            from: "posts",
            localField: "sharedPostId",
            foreignField: "_id",
            as: "sharedPostData",
          },
        },
        {
          $lookup: {
            from: "users",
            let: { sharedAuthorId: { $arrayElemAt: ["$sharedPostData.authorId", 0] } },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$sharedAuthorId"] } } },
            ],
            as: "sharedPostAuthor",
          },
        },
        {
          // Página do post original partilhado (quando existir): o bloco
          // interno mostra a página, nunca os dados pessoais do dono
          $lookup: {
            from: "pages",
            let: { sharedPageId: { $arrayElemAt: ["$sharedPostData.pageId", 0] } },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$sharedPageId"] } } },
            ],
            as: "sharedPostPage",
          },
        },
        {
          $addFields: {
            likedByUser: { $gt: [{ $size: "$userLiked" }, 0] },
            commentsCount: { $size: "$comments" },
          },
        },
        {
          $project: {
            content: 1,
            image: 1,
            linkPreview: 1,
            createdAt: 1,
            likes: 1,
            likedByUser: 1,
            commentsCount: 1,
            sharesCount: 1,
            pageId: 1,
            authorId: 1,
            // Autor de exibição: se o post é de uma página, o cabeçalho
            // mostra a página (nome/avatar/selo/link); senão, o utilizador
            author: {
              $cond: {
                if: { $gt: [{ $size: "$pageData" }, 0] },
                then: {
                  _id: { $arrayElemAt: ["$pageData._id", 0] },
                  name: { $arrayElemAt: ["$pageData.name", 0] },
                  avatar: { $arrayElemAt: ["$pageData.avatar", 0] },
                  isVerified: { $arrayElemAt: ["$pageData.isVerified", 0] },
                  badgeType: { $arrayElemAt: ["$pageData.badgeType", 0] },
                  pageCustomUrl: { $arrayElemAt: ["$pageData.customUrl", 0] },
                  isPage: true,
                },
                else: {
                  _id: "$author._id",
                  name: "$author.name",
                  email: "$author.email",
                  avatar: "$author.avatar",
                  isVerified: "$author.isVerified",
                  badgeType: "$author.badgeType",
                  pageCustomUrl: null,
                  isPage: false,
                },
              },
            },
            sharedPost: {
              $cond: {
                if: { $gt: [{ $size: "$sharedPostData" }, 0] },
                then: {
                  _id: { $arrayElemAt: ["$sharedPostData._id", 0] },
                  content: { $arrayElemAt: ["$sharedPostData.content", 0] },
                  image: { $arrayElemAt: ["$sharedPostData.image", 0] },
                  createdAt: { $arrayElemAt: ["$sharedPostData.createdAt", 0] },
                  author: {
                    $cond: {
                      if: { $gt: [{ $size: "$sharedPostPage" }, 0] },
                      then: {
                        _id: { $arrayElemAt: ["$sharedPostPage._id", 0] },
                        name: { $arrayElemAt: ["$sharedPostPage.name", 0] },
                        avatar: { $arrayElemAt: ["$sharedPostPage.avatar", 0] },
                        isVerified: { $arrayElemAt: ["$sharedPostPage.isVerified", 0] },
                        badgeType: { $arrayElemAt: ["$sharedPostPage.badgeType", 0] },
                        pageCustomUrl: { $arrayElemAt: ["$sharedPostPage.customUrl", 0] },
                        isPage: true,
                      },
                      else: {
                        $cond: {
                          if: { $gt: [{ $size: "$sharedPostAuthor" }, 0] },
                          then: {
                            _id: { $arrayElemAt: ["$sharedPostAuthor._id", 0] },
                            name: { $arrayElemAt: ["$sharedPostAuthor.name", 0] },
                            avatar: { $arrayElemAt: ["$sharedPostAuthor.avatar", 0] },
                            isVerified: { $arrayElemAt: ["$sharedPostAuthor.isVerified", 0] },
                            badgeType: { $arrayElemAt: ["$sharedPostAuthor.badgeType", 0] },
                            pageCustomUrl: null,
                            isPage: false,
                          },
                          else: null,
                        },
                      },
                    },
                  },
                },
                else: null,
              },
            },
          },
        },
        {
          $sort: { createdAt: -1 },
        },
      ])
      .toArray();

    return NextResponse.json({ posts: postsList });
  } catch (error) {
    console.error("Get posts error:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request);
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type");
    let content = "";
    let imagePath = "";
    let pageIdRaw = "";

    if (contentType?.includes("multipart/form-data")) {
      // Post com imagem
      const formData = await request.formData();
      content = (formData.get("content") as string) || "";
      pageIdRaw = (formData.get("pageId") as string) || "";
      const image = formData.get("image") as File;

      if (!image && !content.trim()) {
        return NextResponse.json({ error: "Conteúdo ou imagem é obrigatório" }, { status: 400 });
      }

      if (image) {
        if (!image.type.startsWith("image/")) {
          return NextResponse.json({ error: "Apenas arquivos de imagem são permitidos" }, { status: 400 });
        }

        if (image.size > 5 * 1024 * 1024) {
          return NextResponse.json({ error: "A imagem deve ter no máximo 5MB" }, { status: 400 });
        }

        // Converter a imagem para base64
        const bytes = await image.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const base64 = buffer.toString('base64');
        const dataURI = `data:${image.type};base64,${base64}`;

        // Upload para Cloudinary na pasta "posts"
        const uploadResult = await cloudinary.uploader.upload(dataURI, {
          folder: 'posts',
          use_filename: true,
          unique_filename: false,
        });

        imagePath = uploadResult.secure_url;
      }
    } else {
      // Post só texto (JSON)
      const body = await request.json();
      content = body.content;
      pageIdRaw = typeof body.pageId === "string" ? body.pageId : "";

      if (!content || typeof content !== "string" || !content.trim()) {
        return NextResponse.json({ error: "Conteúdo inválido" }, { status: 400 });
      }
    }

    // Moderação automática (texto + imagem) antes de guardar.
    // Falha/timeout da IA cai no fallback "approved" do serviço e nunca
    // trava a criação; "rejected" bloqueia; "flagged" fica oculto do feed.
    const moderation = await moderatePostContent({
      text: content,
      imageUrl: imagePath || undefined,
    });

    if (moderation.status === "rejected") {
      return NextResponse.json(
        {
          error:
            `O seu post não pôde ser publicado porque viola as diretrizes da comunidade` +
            (moderation.reason ? `: ${moderation.reason}` : ".") +
            ` Ajuste o conteúdo e tente novamente.`,
          moderation: {
            status: moderation.status,
            category: moderation.category,
            reason: moderation.reason,
          },
        },
        { status: 400 }
      );
    }

    // Conexão com MongoDB
    const client = await clientPromise;
    const db = client.db("socializenow");
    const posts = db.collection("posts");

    const newPost: any = {
      authorId: new ObjectId(user.userId),
      content: content.trim(),
      createdAt: new Date(),
      likes: 0,
      commentsCount: 0,
      moderationStatus: moderation.status,
      moderationReason: moderation.reason,
      moderationCategory: moderation.category,
      moderationRiskScore: moderation.riskScore,
      moderatedAt: new Date(),
    };

    if (imagePath) {
      newPost.image = imagePath;
    }

    // Publicar como Página: só o dono, página ativa e fora de revisão
    if (pageIdRaw) {
      if (!ObjectId.isValid(pageIdRaw)) {
        return NextResponse.json({ error: "Página inválida" }, { status: 400 });
      }
      const page = await db.collection("pages").findOne({ _id: new ObjectId(pageIdRaw) });
      if (!page || page.isDeleted) {
        return NextResponse.json({ error: "Página não encontrada" }, { status: 404 });
      }
      if (String(page.ownerId) !== String(user.userId)) {
        return NextResponse.json({ error: "Só o dono pode publicar como esta página" }, { status: 403 });
      }
      if (page.moderationStatus === "rejected") {
        return NextResponse.json(
          { error: "Esta página foi removida pela moderação e não pode publicar." },
          { status: 400 }
        );
      }
      newPost.pageId = new ObjectId(pageIdRaw);
    }

    // Link preview Open Graph: só depois de passar na moderação
    // (status !== 'rejected'). Falha/timeout devolve null e não bloqueia.
    const linkPreview = await extractLinkPreview(content);
    if (linkPreview) {
      newPost.linkPreview = linkPreview;
    }

    const result = await posts.insertOne(newPost);

    if (newPost.pageId) {
      await db.collection("pages").updateOne(
        { _id: newPost.pageId },
        { $inc: { postsCount: 1 } }
      );
    }

    if (moderation.status === "flagged") {
      return NextResponse.json({
        message:
          "Post recebido e em revisão pela moderação. Ele ficará visível no feed assim que for aprovado.",
        postId: result.insertedId,
        moderation: { status: moderation.status },
      });
    }

    return NextResponse.json({ message: "Post criado com sucesso", postId: result.insertedId });
  } catch (error) {
    console.error("Erro ao criar post:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
