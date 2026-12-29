import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { postId } = await params
    if (!ObjectId.isValid(postId)) {
      return NextResponse.json({ error: "ID do post inválido" }, { status: 400 })
    }

    const { reason, subreason, details } = await request.json()
    if (!reason || typeof reason !== "string" || !reason.trim()) {
      return NextResponse.json({ error: "O motivo da denúncia é obrigatório" }, { status: 400 })
    }
    if (reason.trim() !== "Outro motivo" && (!subreason || typeof subreason !== "string" || !subreason.trim())) {
      return NextResponse.json({ error: "Selecione um submotivo" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const postObjectId = new ObjectId(postId)
    const reporterId = new ObjectId(user.userId)

    const post = await db.collection("posts").findOne({ _id: postObjectId })
    if (!post) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 })
    }

    if (String(post.authorId) === String(user.userId)) {
      return NextResponse.json({ error: "Você não pode denunciar o seu próprio post" }, { status: 400 })
    }

    const existing = await db.collection("reports").findOne({
      type: "post",
      postId: postObjectId,
      reporter: reporterId,
      status: "pending",
    })
    if (existing) {
      return NextResponse.json({ error: "Você já denunciou este post" }, { status: 409 })
    }

    await db.collection("reports").insertOne({
      type: "post",
      reporter: reporterId,
      reportedUser: post.authorId,
      postId: postObjectId,
      reason: reason.trim(),
      subreason: typeof subreason === "string" ? subreason.trim() : "",
      details: typeof details === "string" ? details.trim() : "",
      status: "pending",
      createdAt: new Date(),
    })

    return NextResponse.json({ message: "Denúncia enviada. A nossa equipa vai analisar o post." })
  } catch (error) {
    console.error("Report post error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
