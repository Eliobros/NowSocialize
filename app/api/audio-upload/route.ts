import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import clientPromise from "@/lib/mongodb"
import { ObjectId } from "mongodb"
import { emitNewMessage } from "@/lib/socket-relay"
import cloudinary from "@/lib/cloudinary"
import { canSendInSchoolGroup } from "@/utils/schoolPermissions"

// Pastas no Cloudinary (sem pausa por inatividade, ao contrário do Supabase free)
const CLOUDINARY_VOICE_FOLDER = "voice_notes"
const CLOUDINARY_VOICE_E2EE_FOLDER = "voice_e2ee"

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("Authorization")
  const token = authHeader?.split(" ")[1]

  if (!token) {
    return NextResponse.json({ error: "Não autorizado: Token não fornecido." }, { status: 401 })
  }

  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) {
    console.error("JWT_SECRET não configurado nas variáveis de ambiente.")
    return NextResponse.json({ error: "Erro de configuração do servidor." }, { status: 500 })
  }

  let userId: string
  try {
    const decoded = jwt.verify(token, jwtSecret) as { userId: string }
    userId = decoded.userId
  } catch (error) {
    console.error("Erro ao verificar token JWT:", error)
    return NextResponse.json({ error: "Não autorizado: Token inválido ou expirado." }, { status: 401 })
  }

  // Sem as envs do Cloudinary, devolve 500 em vez de quebrar o build.
  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    console.error("Cloudinary não configurado nas variáveis de ambiente.")
    return NextResponse.json({ error: "Erro de configuração do servidor." }, { status: 500 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file") as Blob | null
    const conversationId = formData.get("conversationId") as string | null
    const durationStr = formData.get("duration") as string | null
    const duration = durationStr ? parseInt(durationStr, 10) : 0
    const mime = ((formData.get("mime") as string) || "audio/webm").split(";")[0]

    // Envelope E2EE (chats 1-para-1): o binário é o áudio já cifrado
    const isE2EE = formData.get("e2ee") === "1"
    const iv = formData.get("iv") as string | null
    const keyForRecipient = formData.get("keyForRecipient") as string | null
    const keyForSender = formData.get("keyForSender") as string | null
    const recipientId = formData.get("recipientId") as string | null

    if (!conversationId) {
      return NextResponse.json({ error: "ID da conversa é obrigatório." }, { status: 400 })
    }

    if (!file) {
      return NextResponse.json({ error: "Arquivo de áudio não fornecido." }, { status: 400 })
    }

    if (isE2EE && (!iv || !keyForRecipient || !keyForSender || !recipientId)) {
      return NextResponse.json({ error: "Envelope E2EE incompleto." }, { status: 400 })
    }

    // Converter Blob para Buffer para processamento correto no backend
    const buffer = Buffer.from(await file.arrayBuffer())

    // Limites: cifrado E2EE máx. 2 MB; aberto máx. 10 MB
    const maxBytes = isE2EE ? 2 * 1024 * 1024 : 10 * 1024 * 1024
    if (buffer.length > maxBytes) {
      return NextResponse.json({ error: "Áudio demasiado grande." }, { status: 400 })
    }

    if (!isE2EE && !mime.startsWith("audio/")) {
      return NextResponse.json({ error: "Apenas arquivos de áudio são permitidos." }, { status: 400 })
    }

    // Conectar ao MongoDB
    const client = await clientPromise
    const db = client.db("socializenow")

    // A conversa precisa existir e o remetente participar dela
    const conversation = await db.collection("conversations").findOne({
      _id: new ObjectId(conversationId),
    })
    if (!conversation) {
      return NextResponse.json({ error: "Conversa não encontrada." }, { status: 404 })
    }
    if (conversation.type === "direct") {
      const isParticipant = (conversation.participants || []).some(
        (p: any) => String(p) === String(userId)
      )
      if (!isParticipant) {
        return NextResponse.json({ error: "Você não participa desta conversa." }, { status: 403 })
      }
    } else if (conversation.groupId) {
      const group = await db.collection("groups").findOne({
        _id: new ObjectId(conversation.groupId),
        "members.userId": new ObjectId(userId),
      })
      if (!group) {
        return NextResponse.json({ error: "Você não é membro deste grupo." }, { status: 403 })
      }
      // Grupo-escola: áudio também é "falar" — só coordenação/professores
      if (group.school?.kind === "escola") {
        const canSend = canSendInSchoolGroup(userId, group as any)
        if (!canSend.allowed) {
          return NextResponse.json({ error: canSend.reason }, { status: 403 })
        }
      }
    }

    // E2EE só em chat direto (troca de chaves é 1-para-1); grupos usam aberto
    const useE2EE = isE2EE && conversation.type === "direct"

    // Upload ao Cloudinary: binário cifrado como "raw", voz aberta como
    // "video" (tipo do Cloudinary para áudio). IDs únicos, sem colisão.
    const timestamp = Date.now()
    const publicId = `${userId}_${conversationId}_${timestamp}`

    let publicUrl: string
    try {
      const uploadResponse = (await new Promise((resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            {
              resource_type: useE2EE ? "raw" : "video",
              folder: useE2EE ? CLOUDINARY_VOICE_E2EE_FOLDER : CLOUDINARY_VOICE_FOLDER,
              public_id: publicId,
            },
            (error, result) => {
              if (error) reject(error)
              else resolve(result)
            }
          )
          .end(buffer)
      })) as any
      publicUrl = uploadResponse.secure_url
    } catch (error) {
      console.error("Erro no upload do Cloudinary:", error)
      return NextResponse.json({ error: "Falha ao salvar áudio no storage." }, { status: 500 })
    }

    if (!publicUrl) {
      return NextResponse.json({ error: "Falha ao salvar áudio no storage." }, { status: 500 })
    }

    const messagesCollection = db.collection("messages")

    const audioMessage: Record<string, any> = {
      conversationId: new ObjectId(conversationId),
      sender: new ObjectId(userId),
      type: "audio",
      audioUrl: publicUrl,
      duration: duration || 0,
      createdAt: new Date(),
      read: false,
    }
    if (useE2EE) {
      audioMessage.audioE2EE = {
        iv,
        keyForRecipient,
        keyForSender,
        recipientId,
        mime,
      }
    }

    const result = await messagesCollection.insertOne(audioMessage)

    // Buscar dados do remetente para o payload do WebSocket
    const senderData = await db.collection("users").findOne(
      { _id: new ObjectId(userId) },
      { projection: { name: 1, avatar: 1 } }
    )

    // Emitir o evento de mensagem em tempo real
    void emitNewMessage({
      conversationId,
      senderId: userId,
      message: {
        _id: result.insertedId.toString(),
        conversationId,
        type: "audio",
        audioUrl: audioMessage.audioUrl,
        duration: duration || 0,
        ...(useE2EE ? { audioE2EE: audioMessage.audioE2EE } : {}),
        content: "",
        sender: {
          _id: userId,
          name: senderData?.name,
          avatar: senderData?.avatar
        },
        createdAt: audioMessage.createdAt.toISOString(),
        read: false,
      },
    })

    // Atualizar os metadados da última mensagem da conversa
    await db.collection("conversations").updateOne(
      { _id: new ObjectId(conversationId) },
      {
        $set: {
          lastMessage: {
            content: "🎤 Mensagem de voz",
            sender: new ObjectId(userId),
            createdAt: new Date(),
          },
          updatedAt: new Date(),
        },
      }
    )

    return NextResponse.json({
      success: true,
      messageId: result.insertedId,
      audioUrl: publicUrl,
    })
  } catch (error) {
    console.error("Erro ao processar upload de áudio:", error)
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 })
  }
}
