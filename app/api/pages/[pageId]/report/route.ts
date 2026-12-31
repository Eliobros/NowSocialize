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

// Denunciar uma página (motivos estruturados, como nos posts).
// CONFIDENCIAL: o reporterId fica guardado e nunca é devolvido a
// utilizadores, ao dono da página nem nas notificações de punição.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ pageId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { pageId } = await params
    if (!ObjectId.isValid(pageId)) {
      return NextResponse.json({ error: "ID da página inválido" }, { status: 400 })
    }

    const { reason, subreason, details } = await request.json()
    if (!reason?.trim()) {
      return NextResponse.json({ error: "O motivo da denúncia é obrigatório" }, { status: 400 })
    }
    if (reason !== "Outro motivo" && !subreason?.trim()) {
      return NextResponse.json({ error: "Selecione um submotivo" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const pageObjectId = new ObjectId(pageId)
    const reporterId = new ObjectId(user.userId)

    const page = await db.collection("pages").findOne({ _id: pageObjectId })
    if (!page || page.isDeleted) {
      return NextResponse.json({ error: "Página não encontrada" }, { status: 404 })
    }
    if (String(page.ownerId) === String(user.userId)) {
      return NextResponse.json({ error: "Não podes denunciar a tua própria página" }, { status: 400 })
    }

    const existing = await db.collection("reports").findOne({
      type: "page",
      pageId: pageObjectId,
      reporter: reporterId,
      status: "pending",
    })
    if (existing) {
      return NextResponse.json({ error: "Já denunciaste esta página" }, { status: 409 })
    }

    await db.collection("reports").insertOne({
      type: "page",
      reporter: reporterId,
      reportedUser: page.ownerId,
      pageId: pageObjectId,
      reason: reason.trim(),
      subreason: typeof subreason === "string" ? subreason.trim() : "",
      details: typeof details === "string" ? details.trim().slice(0, 1000) : "",
      status: "pending",
      createdAt: new Date(),
    })

    return NextResponse.json({ message: "Denúncia enviada. A nossa equipa vai analisar a página." })
  } catch (error) {
    console.error("Report page error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
