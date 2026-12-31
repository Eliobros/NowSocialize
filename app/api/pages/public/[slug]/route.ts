import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function optionalUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader?.startsWith("Bearer ")) return null
  try {
    return jwt.verify(authHeader.substring(7), JWT_SECRET) as any
  } catch {
    return null
  }
}

function pageDTO(page: any, viewerId: string | null) {
  const followers: any[] = Array.isArray(page.followers) ? page.followers : []
  return {
    _id: String(page._id),
    name: page.name || "",
    description: page.description || "",
    category: page.category || "",
    customUrl: page.customUrl || null,
    avatar: page.avatar || null,
    coverImage: page.coverImage || null,
    isPublic: page.isPublic !== false,
    isVerified: Boolean(page.isVerified),
    badgeType: page.badgeType || null,
    followersCount: followers.length,
    postsCount: typeof page.postsCount === "number" ? page.postsCount : 0,
    isOwner: viewerId ? String(page.ownerId) === viewerId : false,
    isFollowing: viewerId
      ? followers.some((f: any) => String(f) === viewerId)
      : false,
    createdAt: page.createdAt,
  }
}

// Perfil público da página: aceita customUrl OU o ID da página.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    const viewer = optionalUser(request)
    const viewerId = viewer?.userId ? String(viewer.userId) : null

    const client = await clientPromise
    const db = client.db("socializenow")
    const pages = db.collection("pages")

    const page = ObjectId.isValid(slug)
      ? await pages.findOne({ _id: new ObjectId(slug), isDeleted: { $ne: true } })
      : await pages.findOne({ customUrl: slug, isDeleted: { $ne: true } })

    if (!page) {
      return NextResponse.json({ error: "Página não encontrada" }, { status: 404 })
    }

    // Página rejected pela moderação: invisível ao público (flagged é
    // pública e utilizável desde a criação, só fica registada p/ revisão)
    if (
      page.moderationStatus === "rejected" &&
      String(page.ownerId) !== (viewerId || "")
    ) {
      return NextResponse.json({ error: "Página não encontrada" }, { status: 404 })
    }

    const dto = pageDTO(page, viewerId)

    // Página privada: só dono e seguidores veem conteúdo e posts
    const canViewContent = dto.isPublic || dto.isOwner || dto.isFollowing
    if (!canViewContent) {
      return NextResponse.json({
        page: { ...dto, description: "", restricted: true },
        posts: [],
      })
    }

    // Feed de posts da página (publicados como página — campo pageId)
    const posts = await db
      .collection("posts")
      .aggregate([
        {
          $match: {
            pageId: page._id,
            moderationStatus: { $nin: ["flagged", "rejected"] },
          },
        },
        { $sort: { createdAt: -1 } },
        { $limit: 50 },
        {
          $lookup: {
            from: "comments",
            localField: "_id",
            foreignField: "postId",
            as: "comments",
          },
        },
        {
          $addFields: {
            commentsCount: { $size: "$comments" },
            likedByUser: false,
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
          },
        },
      ])
      .toArray()

    const pageAuthor = {
      _id: dto._id,
      name: dto.name,
      avatar: dto.avatar || "",
      isVerified: dto.isVerified,
      badgeType: dto.badgeType || "verificado",
      pageCustomUrl: dto.customUrl,
    }

    return NextResponse.json({
      page: dto,
      posts: posts.map((p: any) => ({
        ...p,
        _id: String(p._id),
        author: pageAuthor,
      })),
    })
  } catch (error) {
    console.error("Get public page error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
