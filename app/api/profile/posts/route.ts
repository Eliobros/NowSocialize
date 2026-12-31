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

export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const posts = db.collection("posts")

    // Get user's posts with author information
    const userPosts = await posts
      .aggregate([
        {
          // Perfil pessoal: sem posts originais de página (pageId),
          // mantendo pessoais e recompartilhamentos do perfil
          $match: {
            authorId: new ObjectId(user.userId),
            $or: [{ pageId: { $exists: false } }, { pageId: null }],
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
          $project: {
            content: 1,
            createdAt: 1,
            likes: 1,
            image: 1,
            // O autor vê o estado de moderação dos próprios posts
            moderationStatus: 1,
            moderationReason: 1,
            "author._id": 1,
            "author.name": 1,
            "author.email": 1,
            "author.avatar": 1,
            "author.isVerified": 1,
	    "author.badgeType": 1
          },
        },
        {
          $sort: { createdAt: -1 },
        },
      ])
      .toArray()

    return NextResponse.json({ posts: userPosts })
  } catch (error) {
    console.error("Get user posts error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
