import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

const PUBLIC_CATEGORIES = ["pessoal_criador", "professor", "escola", "empresa_parceiro"]

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  try {
    return jwt.verify(authHeader.substring(7), JWT_SECRET) as any
  } catch {
    return null
  }
}

// Solicitação gratuita de selo, com análise manual no painel admin.
// O admin define o badgeType final ao aprovar.
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { category, fullName, reason, socialLinks } = await request.json()

    if (!PUBLIC_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: "Categoria inválida" }, { status: 400 })
    }
    if (!fullName?.trim() || !reason?.trim()) {
      return NextResponse.json(
        { error: "Nome completo e justificativa/vínculo são obrigatórios" },
        { status: 400 }
      )
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const verifyRequests = db.collection("verifyRequests")
    const userId = new ObjectId(user.userId)

    const existing = await verifyRequests.findOne({
      userId,
      verificationStatus: "awaiting_team_review",
    })
    if (existing) {
      return NextResponse.json(
        { error: "Você já possui uma solicitação pendente de análise" },
        { status: 400 }
      )
    }

    const links = Array.isArray(socialLinks)
      ? socialLinks.map((l: string) => String(l).trim()).filter(Boolean)
      : String(socialLinks || "")
          .split(",")
          .map((l: string) => l.trim())
          .filter(Boolean)

    await verifyRequests.insertOne({
      userId,
      category,
      fullName: fullName.trim(),
      reason: reason.trim(),
      socialLinks: links,
      verificationStatus: "awaiting_team_review",
      identityStatus: "manual_review",
      submittedAt: new Date(),
      updatedAt: new Date(),
    })

    return NextResponse.json({
      message: "Solicitação enviada. A nossa equipa vai analisar manualmente.",
    })
  } catch (error) {
    console.error("Manual verify request error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
