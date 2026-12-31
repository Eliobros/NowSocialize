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

// Partilha externa (copiar link, WhatsApp, X, Facebook, Web Share):
// incrementa sharesCount de forma atómica e devolve o total atualizado.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { postId } = await params
    if (!ObjectId.isValid(postId)) {
      return NextResponse.json({ error: "ID do post inválido" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    const updated = await db.collection("posts").findOneAndUpdate(
      { _id: new ObjectId(postId) },
      { $inc: { sharesCount: 1 } },
      { returnDocument: "after", projection: { sharesCount: 1 } }
    )

    if (!updated) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 })
    }

    return NextResponse.json({ sharesCount: updated.sharesCount || 0 })
  } catch (error) {
    console.error("Share count error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
