import { type NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { ensurePagesIndexes, isDuplicateKeyError, MAX_PAGES_PER_USER, PAGE_LIMIT_EXEMPT_BADGES } from "@/lib/pages";
import { moderatePostContent } from "@/lib/moderation/moderatePost";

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

// GET - Listar páginas do usuário
export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request);
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 });
    }

    const client = await clientPromise;
    const db = client.db("socializenow");
    const pages = db.collection("pages");

    const userId = new ObjectId(user.userId);

    // Descobrir: páginas públicas ativas da plataforma (sem as próprias),
    // ordenadas por seguidores e depois pelas mais recentes
    if (request.nextUrl.searchParams.get("discover") === "1") {
      const viewerId = String(user.userId)
      const discovered = await pages
        .aggregate([
          {
            $match: {
              isDeleted: { $ne: true },
              isPublic: { $ne: false },
              moderationStatus: { $nin: ["rejected"] },
              ownerId: { $ne: userId },
            },
          },
          { $addFields: { followersCountReal: { $size: { $ifNull: ["$followers", []] } } } },
          { $sort: { followersCountReal: -1, createdAt: -1 } },
          { $limit: 30 },
          {
            $project: {
              name: 1,
              description: 1,
              category: 1,
              customUrl: 1,
              avatar: 1,
              coverImage: 1,
              isVerified: 1,
              followers: 1,
              followersCount: "$followersCountReal",
              createdAt: 1,
            },
          },
        ])
        .toArray()

      return NextResponse.json({
        pages: discovered.map((p: any) => ({
          ...p,
          _id: String(p._id),
          followersCount: Array.isArray(p.followers) ? p.followers.length : 0,
          isFollowing: Array.isArray(p.followers)
            ? p.followers.some((f: any) => String(f) === viewerId)
            : false,
        })),
      })
    }

    const userPages = await pages.find({
      ownerId: userId,
      isDeleted: { $ne: true }
    }).sort({ createdAt: -1 }).toArray();

    // Converter ObjectIds para strings
    const formattedPages = userPages.map(page => ({
      ...page,
      _id: page._id.toString(),
      ownerId: page.ownerId.toString()
    }));

    return NextResponse.json({ pages: formattedPages });
  } catch (error) {
    console.error("Get pages error:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

// POST - Criar nova página
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request);
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 });
    }

    const { 
      name, 
      description, 
      category, 
      isPublic, 
      customUrl,
      avatar,
      coverImage 
    } = await request.json();

    // Validações
    if (!name || !description || !category) {
      return NextResponse.json({ 
        error: "Nome, descrição e categoria são obrigatórios" 
      }, { status: 400 });
    }

    if (name.length < 3 || name.length > 50) {
      return NextResponse.json({ 
        error: "Nome deve ter entre 3 e 50 caracteres" 
      }, { status: 400 });
    }

    if (description.length > 500) {
      return NextResponse.json({ 
        error: "Descrição deve ter no máximo 500 caracteres" 
      }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db("socializenow");
    const pages = db.collection("pages");
    await ensurePagesIndexes(db);

    const userId = new ObjectId(user.userId);

    // Limite de páginas por utilizador comum (staff isento)
    const owner = await db.collection("users").findOne(
      { _id: userId },
      { projection: { badgeType: 1 } }
    );
    const exempt = PAGE_LIMIT_EXEMPT_BADGES.includes(owner?.badgeType || "");
    if (!exempt) {
      const ownedCount = await pages.countDocuments({ ownerId: userId, isDeleted: { $ne: true } });
      if (ownedCount >= MAX_PAGES_PER_USER) {
        return NextResponse.json({
          error: `Atingiste o limite de ${MAX_PAGES_PER_USER} páginas por conta. Apaga uma página antiga para criares outra.`
        }, { status: 403 });
      }
    }

    // Moderação automática do nome + descrição (mesma IA dos posts)
    const moderation = await moderatePostContent({ text: `${name}\n${description}` });
    if (moderation.status === "rejected") {
      return NextResponse.json({
        error: `O nome/descrição da página viola as diretrizes da comunidade${moderation.reason ? `: ${moderation.reason}` : "."} Ajusta e tenta novamente.`,
        moderation: { status: moderation.status, category: moderation.category, reason: moderation.reason },
      }, { status: 400 });
    }

    // Verificar se já existe uma página com o mesmo nome para o usuário
    const existingPage = await pages.findOne({
      ownerId: userId,
      name: name,
      isDeleted: { $ne: true }
    });

    if (existingPage) {
      return NextResponse.json({ 
        error: "Você já possui uma página com esse nome" 
      }, { status: 400 });
    }

    // Verificar URL customizada se fornecida
    if (customUrl) {
      const urlPattern = /^[a-zA-Z0-9-_]+$/;
      if (!urlPattern.test(customUrl)) {
        return NextResponse.json({ 
          error: "URL customizada deve conter apenas letras, números, hífens e underscores" 
        }, { status: 400 });
      }

      const existingUrl = await pages.findOne({ 
        customUrl: customUrl,
        isDeleted: { $ne: true }
      });

      if (existingUrl) {
        return NextResponse.json({ 
          error: "Esta URL customizada já está em uso" 
        }, { status: 400 });
      }
    }

    // Criar a página
    const newPage = {
      name,
      description,
      category,
      isPublic: isPublic || false,
      customUrl: customUrl || null,
      avatar: avatar || null,
      coverImage: coverImage || null,
      ownerId: userId,
      followers: [],
      followersCount: 0,
      postsCount: 0,
      isVerified: false,
      moderationStatus: moderation.status,
      moderationReason: moderation.reason,
      moderatedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      isDeleted: false
    };

    let result;
    try {
      result = await pages.insertOne(newPage);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        return NextResponse.json({
          error: "Esta URL customizada já está em uso"
        }, { status: 400 });
      }
      throw error;
    }

    const createdPage = {
      ...newPage,
      _id: result.insertedId.toString(),
      ownerId: userId.toString()
    };

    return NextResponse.json({ 
      message: "Página criada com sucesso", 
      page: createdPage 
    });
  } catch (error) {
    console.error("Create page error:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}