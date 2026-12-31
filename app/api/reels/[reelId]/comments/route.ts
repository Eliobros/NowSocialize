import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  try {
    return jwt.verify(authHeader.substring(7), JWT_SECRET) as any
  } catch {
    return null
  }
}

async function serializeComments(db: any, reelObjectId: ObjectId) {
  const rows = await db
    .collection("comments")
    .aggregate([
      { $match: { reelId: reelObjectId } },
      { $sort: { createdAt: 1 } },
      {
        $lookup: {
          from: "users",
          localField: "authorId",
          foreignField: "_id",
          as: "author",
        },
      },
      { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          content: 1,
          parentCommentId: 1,
          createdAt: 1,
          "author._id": 1,
          "author.name": 1,
          "author.username": 1,
          "author.avatar": 1,
        },
      },
    ])
    .toArray()

  const map = new Map<string, any>()
  for (const c of rows) {
    map.set(String(c._id), {
      _id: String(c._id),
      content: c.content || "",
      createdAt: c.createdAt,
      parentCommentId: c.parentCommentId ? String(c.parentCommentId) : null,
      author: c.author?._id
        ? {
            _id: String(c.author._id),
            name: c.author.name || "Usuário",
            username: c.author.username || "",
            avatar: c.author.avatar || "",
          }
        : { _id: "", name: "Usuário", username: "", avatar: "" },
      replies: [],
    })
  }
  const roots: any[] = []
  for (const c of map.values()) {
    if (c.parentCommentId && map.has(c.parentCommentId)) {
      map.get(c.parentCommentId).replies.push(c)
    } else {
      roots.push(c)
    }
  }
  return roots.reverse()
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ reelId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { reelId } = await params
    if (!ObjectId.isValid(reelId)) {
      return NextResponse.json({ error: "ID do reel inválido" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const comments = await serializeComments(db, new ObjectId(reelId))
    return NextResponse.json({ comments })
  } catch (error) {
    console.error("Get reel comments error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ reelId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { reelId } = await params
    if (!ObjectId.isValid(reelId)) {
      return NextResponse.json({ error: "ID do reel inválido" }, { status: 400 })
    }

    const { content, parentCommentId } = await request.json()
    if (!content?.trim()) {
      return NextResponse.json({ error: "Conteúdo é obrigatório" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const reelObjectId = new ObjectId(reelId)

    const reel = await db.collection("reels").findOne({ _id: reelObjectId })
    if (!reel) {
      return NextResponse.json({ error: "Reel não encontrado" }, { status: 404 })
    }

    const me = await db.collection("users").findOne(
      { _id: new ObjectId(user.userId) },
      { projection: { name: 1 } }
    )

    const result = await db.collection("comments").insertOne({
      reelId: reelObjectId,
      authorId: new ObjectId(user.userId),
      content: content.trim(),
      parentCommentId:
        parentCommentId && ObjectId.isValid(parentCommentId) ? new ObjectId(parentCommentId) : null,
      createdAt: new Date(),
    })
    await db.collection("reels").updateOne({ _id: reelObjectId }, { $inc: { commentsCount: 1 } })

    if (String(reel.authorId) !== String(user.userId)) {
      await notifyUser(db, {
        userId: reel.authorId,
        fromUserId: new ObjectId(user.userId),
        type: "comment",
        message: `${me?.name || "Alguém"} comentou no seu reel`,
        targetUrl: "/reels",
      })
    }

    // Menções @username no comentário do reel
    const mentionRegex = /@(\w+)/g
    let match: RegExpExecArray | null
    while ((match = mentionRegex.exec(content)) !== null) {
      const mentioned = await db.collection("users").findOne({ username: match[1] })
      if (mentioned && String(mentioned._id) !== String(user.userId)) {
        await notifyUser(db, {
          userId: mentioned._id,
          fromUserId: new ObjectId(user.userId),
          type: "mention",
          message: `${me?.name || "Alguém"} mencionou você em um comentário`,
          targetUrl: "/reels",
        })
      }
    }

    return NextResponse.json({ message: "Comentário adicionado", commentId: result.insertedId })
  } catch (error) {
    console.error("Add reel comment error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
