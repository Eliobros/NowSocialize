import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import { webcrypto } from "node:crypto"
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

function base64ToBytes(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, "base64"))
}

// Verifica a assinatura ECDSA do autor sobre "conversa|autor|texto".
// Mensagem forjada/editada pelo denunciante não verifica.
async function verifySignature(
  publicKeyB64: string,
  context: string,
  signatureB64: string
): Promise<boolean> {
  try {
    const key = await webcrypto.subtle.importKey(
      "spki",
      base64ToBytes(publicKeyB64) as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    )
    return await webcrypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      base64ToBytes(signatureB64) as BufferSource,
      new TextEncoder().encode(context)
    )
  } catch {
    return false
  }
}

interface ReportedMessage {
  messageId: string
  senderId: string
  // Payload decifrado exato (JSON {o,t}) — é sobre ele que a assinatura
  // do autor foi feita; `content` é só fallback de apresentação.
  payload?: string
  content: string
  createdAt: string
  signature?: string
}

function displayText(payload: string | undefined, fallback: string): string {
  if (payload) {
    try {
      const parsed = JSON.parse(payload)
      if (typeof parsed?.o === "string") return parsed.o
    } catch {
      // payload em texto simples
    }
    return payload
  }
  return fallback
}

// Denúncia de conversa 1:1 cifrada: o aparelho de quem denuncia decifra
// localmente as últimas mensagens e envia-as voluntariamente. O servidor
// nunca consegue ir buscá-las sozinho. Cada mensagem é verificada contra
// a assinatura do autor; as que não verificarem ficam marcadas.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { conversationId } = await params
    if (!ObjectId.isValid(conversationId)) {
      return NextResponse.json({ error: "ID da conversa inválido" }, { status: 400 })
    }

    const { reason, messages } = (await request.json()) as {
      reason?: string
      messages?: ReportedMessage[]
    }
    if (!reason?.trim()) {
      return NextResponse.json({ error: "O motivo da denúncia é obrigatório" }, { status: 400 })
    }
    const snapshot = (Array.isArray(messages) ? messages : []).slice(-10)
    if (snapshot.length === 0) {
      return NextResponse.json({ error: "Sem mensagens para anexar à denúncia" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const conversationObjectId = new ObjectId(conversationId)

    const conversation = await db.collection("conversations").findOne({ _id: conversationObjectId })
    if (!conversation) {
      return NextResponse.json({ error: "Conversa não encontrada" }, { status: 404 })
    }
    const participantIds = (conversation.participants || []).map((p: any) => String(p))
    if (!participantIds.includes(String(user.userId))) {
      return NextResponse.json({ error: "Você não é participante desta conversa" }, { status: 403 })
    }
    const reportedUserId = participantIds.find((p) => p !== String(user.userId)) || null

    // Verificação das assinaturas contra as chaves guardadas
    const signKeys = await db
      .collection("encryption_keys")
      .find({ userId: { $in: participantIds.map((p) => new ObjectId(p)) } })
      .toArray()
    const signKeyByUser = new Map(signKeys.map((k: any) => [String(k.userId), k.signPublicKey]))

    const verifiedMessages = await Promise.all(
      snapshot.map(async (m) => {
        const signPublicKey = signKeyByUser.get(String(m.senderId))
        const payloadStr =
          typeof m.payload === "string" && m.payload
            ? m.payload
            : JSON.stringify({ o: m.content || "", t: m.content || "" })
        const verified = Boolean(
          signPublicKey &&
            m.signature &&
            (await verifySignature(
              signPublicKey,
              `${conversationId}|${m.senderId}|${payloadStr}`,
              m.signature
            ))
        )
        return {
          messageId: String(m.messageId || ""),
          senderId: String(m.senderId || ""),
          content: displayText(m.payload, String(m.content || "")).slice(0, 2000),
          createdAt: m.createdAt || null,
          verified,
        }
      })
    )

    await db.collection("reports").insertOne({
      type: "conversation",
      reporter: new ObjectId(user.userId),
      reportedUser: reportedUserId ? new ObjectId(reportedUserId) : null,
      conversationId: conversationObjectId,
      reason: reason.trim().slice(0, 200),
      messages: verifiedMessages,
      status: "pending",
      createdAt: new Date(),
    })

    return NextResponse.json({
      message: "Denúncia enviada. A nossa equipa vai analisar as mensagens partilhadas.",
      verifiedCount: verifiedMessages.filter((m) => m.verified).length,
    })
  } catch (error) {
    console.error("Report conversation error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
