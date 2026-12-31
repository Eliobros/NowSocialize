import { type NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"
import { sendPushToUser } from "@/lib/push/sendPushNotification"

// Revisão manual de um post flagged pela IA:
// - "approve" → moderationStatus "approved" (volta ao feed público)
// - "reject"  → moderationStatus "rejected" (fica oculto) + notificação
//   de moderação ao autor explicando o motivo.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const { postId } = await params
    if (!ObjectId.isValid(postId)) {
      return NextResponse.json({ error: "ID do post inválido" }, { status: 400 })
    }

    const { action } = await request.json()
    if (!["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const postObjectId = new ObjectId(postId)

    const post = await db.collection("posts").findOne({ _id: postObjectId })
    if (!post) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 })
    }

    if (action === "approve") {
      await db.collection("posts").updateOne(
        { _id: postObjectId },
        {
          $set: {
            moderationStatus: "approved",
            moderationReason: post.moderationReason || "",
            moderatedAt: new Date(),
            reviewedByAdminAt: new Date(),
          },
        }
      )
      return NextResponse.json({ message: "Post aprovado e de volta ao feed." })
    }

    const reason = post.moderationReason || "Conteúdo sinalizado pela moderação automática."
    await db.collection("posts").updateOne(
      { _id: postObjectId },
      {
        $set: {
          moderationStatus: "rejected",
          moderatedAt: new Date(),
          reviewedByAdminAt: new Date(),
        },
      }
    )

    if (post.authorId) {
      await db.collection("notifications").insertOne({
        userId: new ObjectId(post.authorId),
        type: "moderation",
        message: "Aviso da Moderação: Uma publicação sua foi removida por violar as diretrizes.",
        fullText: `Aviso da Moderação: A sua publicação foi removida após revisão da nossa equipa, por não cumprir as diretrizes da comunidade (Motivo: ${reason}). Pedimos que mantenha um ambiente seguro e respeitoso para todos.`,
        read: false,
        createdAt: new Date(),
      })
      await sendPushToUser(String(post.authorId), {
        title: "SocializeNow",
        body: "Aviso da Moderação: Uma publicação sua foi removida por violar as diretrizes.",
        url: "/notifications",
      })
    }

    return NextResponse.json({ message: "Post removido e autor notificado." })
  } catch (error) {
    console.error("Review flagged post error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
