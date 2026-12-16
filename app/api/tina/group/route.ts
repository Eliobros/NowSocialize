import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { tinaGroupChat } from "@/lib/tina/tinaService"
import { friendlyTinaError } from "@/lib/tina/metaClient"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  const token = authHeader.substring(7)
  try { return jwt.verify(token, JWT_SECRET) as any } catch { return null }
}

export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { message, conversationId, senderName } = await request.json()
    if (!message || !conversationId) {
      return NextResponse.json({ error: "Mensagem e conversationId são obrigatórios" }, { status: 400 })
    }

    const result = await tinaGroupChat(String(conversationId), senderName || user.name, String(message))

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 503 })
    }

    return NextResponse.json({ response: result.response })
  } catch (error: any) {
    console.error("Tina group error:", error)
    return NextResponse.json({ error: friendlyTinaError(error) }, { status: 503 })
  }
}
