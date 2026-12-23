import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { emitNewMessage } from "@/lib/socket-relay"
import { tinaGroupChat } from "@/lib/tina/tinaService"
import { friendlyTinaError } from "@/lib/tina/metaClient"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

const TINA_SENDER = { _id: "tina-ia", name: "Tina IA", avatar: "/tina.png" }

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  const token = authHeader.substring(7)
  try { return jwt.verify(token, JWT_SECRET) as any } catch { return null }
}

// Guarda a resposta já como mensagem da Tina no grupo, para todos os membros
// a verem com avatar/nome/bolha da Tina (e não como texto de quem mencionou).
// O `sender` guardado continua a ser quem mencionou (histórico/recibos
// válidos); `isTina` é o que manda na apresentação. Devolve a mensagem
// pronta a inserir no cliente, ou null se não der para guardar.
async function saveTinaGroupMessage(conversationId: string, userId: string, response: string) {
  if (!ObjectId.isValid(conversationId)) return null

  const client = await clientPromise
  const db = client.db("socializenow")

  const conversation = await db.collection("conversations").findOne({
    _id: new ObjectId(conversationId),
  })
  if (!conversation || conversation.type !== "group") return null

  if (conversation.groupId) {
    const group = await db.collection("groups").findOne({
      _id: new ObjectId(conversation.groupId),
    })
    if (group) {
      const member = (group.members || []).find(
        (m: any) => String(m.userId) === String(userId)
      )
      if (!member) return null
    }
  } else if (Array.isArray(conversation.participants)) {
    const isParticipant = conversation.participants.some(
      (p: any) => String(p) === String(userId)
    )
    if (!isParticipant) return null
  }

  const createdAt = new Date()
  const messageData: any = {
    conversationId: new ObjectId(conversationId),
    sender: new ObjectId(userId),
    isTina: true,
    content: response,
    originalContent: response,
    image: null,
    read: false,
    createdAt,
  }

  const result = await db.collection("messages").insertOne(messageData)

  await db.collection("conversations").updateOne(
    { _id: new ObjectId(conversationId) },
    {
      $set: {
        lastMessage: {
          content: response,
          sender: new ObjectId(userId),
          isTina: true,
          createdAt,
        },
        updatedAt: createdAt,
      },
    }
  )

  const tinaMessage = {
    _id: result.insertedId.toString(),
    conversationId,
    sender: TINA_SENDER,
    isTina: true,
    content: response,
    originalContent: response,
    image: null,
    createdAt: createdAt.toISOString(),
    read: false,
  }

  await emitNewMessage({
    conversationId,
    senderId: String(userId),
    message: tinaMessage,
    senderMessage: tinaMessage,
  })

  return tinaMessage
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

    // Só o servidor cria a mensagem como Tina — o cliente já não a reenvia
    // como se fosse sua. Se a gravação falhar, o cliente mostra na mesma a
    // resposta (só localmente) a partir de `response`.
    let savedMessage = null
    try {
      savedMessage = await saveTinaGroupMessage(String(conversationId), String(user.userId), result.response)
    } catch (err) {
      console.error("Erro ao guardar mensagem da Tina no grupo:", err)
    }

    return NextResponse.json({ response: result.response, message: savedMessage })
  } catch (error: any) {
    console.error("Tina group error:", error)
    return NextResponse.json({ error: friendlyTinaError(error) }, { status: 503 })
  }
}
