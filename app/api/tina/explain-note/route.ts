import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { tinaExplainNote } from "@/lib/tina/tinaService"
import { friendlyTinaError } from "@/lib/tina/metaClient"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  const token = authHeader.substring(7)
  try {
    return jwt.verify(token, JWT_SECRET) as any
  } catch {
    return null
  }
}

// ==========================================
// TINA EXPLICA UM APONTAMENTO (membros da turma)
// POST { noteId, question? } — mantém o contexto exato da aula
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { noteId, question } = await request.json()
    if (!noteId) {
      return NextResponse.json({ error: "noteId é obrigatório" }, { status: 400 })
    }

    const q = (question || "Explica-me este apontamento da aula.").trim()
    if (q.length > 2000) {
      return NextResponse.json({ error: "Pergunta muito longa (máximo 2000 caracteres)" }, { status: 400 })
    }

    const result = await tinaExplainNote(user.userId, noteId, q, {
      userId: user.userId,
      username: user.username,
      email: user.email,
      name: user.name,
    })

    if (!result.success) {
      const status =
        result.error === "Apontamento não encontrado"
          ? 404
          : result.error === "Você não tem acesso a este apontamento" ||
              result.error === "Apontamento não disponível"
            ? 403
            : 503
      return NextResponse.json({ error: result.error }, { status })
    }

    return NextResponse.json({
      response: result.response,
      note: result.note,
    })
  } catch (error: any) {
    console.error("Tina explain-note error:", error)
    return NextResponse.json({ error: friendlyTinaError(error) }, { status: 503 })
  }
}
