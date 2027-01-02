import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { isBirthdayToday } from "@/lib/birthdays"
import { notifyUser } from "@/lib/push"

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

// Envia uma mensagem de parabéns ao aniversariante (notificação + push).
export async function POST(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { userId } = await params
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "ID do usuário inválido" }, { status: 400 })
    }

    const currentUserId = new ObjectId(user.userId)
    const targetUserId = new ObjectId(userId)
    if (currentUserId.equals(targetUserId)) {
      return NextResponse.json({ error: "Não pode desejar parabéns a si mesmo." }, { status: 400 })
    }

    const { message } = await request.json()
    const text = String(message || "").trim()
    if (!text) {
      return NextResponse.json({ error: "Escreva uma mensagem de parabéns." }, { status: 400 })
    }
    if (text.length > 300) {
      return NextResponse.json({ error: "A mensagem deve ter no máximo 300 caracteres." }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")

    const [sender, target] = await Promise.all([
      users.findOne({ _id: currentUserId }, { projection: { name: 1 } }),
      users.findOne({ _id: targetUserId }, { projection: { birthDate: 1 } }),
    ])
    if (!sender || !target) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 })
    }
    if (!isBirthdayToday(target.birthDate)) {
      return NextResponse.json({ error: "Hoje não é o aniversário desta pessoa." }, { status: 400 })
    }

    const senderName = sender.name || "Alguém"
    await notifyUser(db, {
      userId: targetUserId,
      fromUserId: currentUserId,
      type: "birthday_wish",
      message: `${senderName} desejou-te um feliz aniversário: "${text}"`,
      targetUrl: `/profile/${currentUserId.toString()}`,
    })

    return NextResponse.json({ message: "Parabéns enviados com sucesso! 🎉" })
  } catch (error) {
    console.error("Birthday wish error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
