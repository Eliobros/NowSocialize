import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null
  }

  const token = authHeader.substring(7)
  try {
    return jwt.verify(token, JWT_SECRET) as any
  } catch (error) {
    return null
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { userId } = await params
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "ID do usuário inválido" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const posts = db.collection("posts")

    const targetUserId = new ObjectId(userId)
    // O próprio autor continua a ver os posts flagged no perfil dele;
    // para qualquer outra pessoa, flagged/rejected ficam ocultos.
    const isOwnProfile = String(user.userId) === String(targetUserId)

    // Get posts with author information including badges and verification
    const postsList = await posts
      .aggregate([
        {
          $match: {
            authorId: targetUserId,
            // Perfil pessoal: sem posts originais de página (pageId),
            // mantendo pessoais e recompartilhamentos do perfil
            $or: [{ pageId: { $exists: false } }, { pageId: null }],
            ...(isOwnProfile
              ? {}
              : { moderationStatus: { $nin: ["flagged", "rejected"] } }),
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
          $lookup: {
            from: "profiles",
            localField: "authorId",
            foreignField: "userId",
            as: "profile",
          },
        },
        {
          $unwind: "$author",
        },
        {
          $project: {
            content: 1,
            image: 1, // Adicionado para carregar as fotos dos posts no perfil
            createdAt: 1,
            likes: 1,
            "author._id": 1,
            "author.name": 1,
            "author.email": 1,
            "author.isVerified": 1, // <--- CRUCIAL: Agora o frontend sabe que é verificado
            "author.badgeType": 1,  // <--- CRUCIAL: Agora o frontend sabe que é dono/dev
            // Avatar atual vive em users.avatar (upload); profiles.avatar é só fallback legado
            "author.avatar": {
              $let: {
                vars: { profileAvatar: { $arrayElemAt: ["$profile.avatar", 0] } },
                in: {
                  $cond: [
                    { $gt: [{ $strLenCP: { $ifNull: ["$author.avatar", ""] } }, 0] },
                    "$author.avatar",
                    "$$profileAvatar",
                  ],
                },
              },
            },
          },
        },
        {
          $sort: { createdAt: -1 },
        },
      ])
      .toArray()

    return NextResponse.json({ posts: postsList })
  } catch (error) {
    console.error("Get user posts error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
