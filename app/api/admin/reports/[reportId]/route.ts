import { type NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"
import { sendPushToUser } from "@/lib/push/sendPushNotification"

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ reportId: string }> }
) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const { reportId } = await params
    if (!ObjectId.isValid(reportId)) {
      return NextResponse.json({ error: "ID da denúncia inválido" }, { status: 400 })
    }

    const { action } = await request.json()
    if (!["remove_post", "reject"].includes(action)) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const reportObjectId = new ObjectId(reportId)

    const report = await db.collection("reports").findOne({ _id: reportObjectId })
    if (!report) {
      return NextResponse.json({ error: "Denúncia não encontrada" }, { status: 404 })
    }
    if (report.status && report.status !== "pending") {
      return NextResponse.json({ error: "Esta denúncia já foi processada" }, { status: 409 })
    }
    if (action === "remove_post" && report.type === "conversation") {
      return NextResponse.json(
        { error: "Denúncias de conversa não têm um post para remover; rejeite ou trate pelo perfil do utilizador." },
        { status: 400 }
      )
    }

    const moderationReason = [report.reason, report.subreason].filter(Boolean).join(" — ")

    if (action === "reject") {
      await db.collection("reports").updateOne(
        { _id: reportObjectId },
        { $set: { status: "rejected", processedAt: new Date() } }
      )
      if (report.reporter) {
        await db.collection("notifications").insertOne({
          userId: new ObjectId(report.reporter),
          type: "moderation",
          message: "Moderação SocializeNow: A sua denúncia foi analisada. Toque para ver a resposta.",
          fullText:
            "Atualização da Moderação: Analisámos cuidadosamente a publicação denunciada e verificámos que ela não viola as diretrizes atuais da SocializeNow. Continuamos atentos para manter a comunidade segura.",
          read: false,
          createdAt: new Date(),
        })
        await sendPushToUser(String(report.reporter), {
          title: "SocializeNow",
          body: "Moderação SocializeNow: A sua denúncia foi analisada. Toque para ver a resposta.",
          url: "/notifications",
        })
      }
      return NextResponse.json({ message: "Denúncia rejeitada e denunciante notificado." })
    }

    // Remover o post e os dados ligados a ele
    const postId = report.postId as ObjectId
    const post = await db.collection("posts").findOne({ _id: postId })
    if (post) {
      await db.collection("posts").deleteOne({ _id: postId })
      await db.collection("comments").deleteMany({ postId })
      await db.collection("likes").deleteMany({ postId })
    }

    // Outras denúncias pendentes do mesmo post ficam resolvidas
    await db.collection("reports").updateMany(
      { type: "post", postId, status: "pending" },
      { $set: { status: "post_removed", processedAt: new Date() } }
    )

    // Notificações de moderação: denunciante e autor do post removido
    const notifications = db.collection("notifications")
    if (report.reporter) {
      await notifications.insertOne({
        userId: new ObjectId(report.reporter),
        type: "moderation",
        message: "Moderação SocializeNow: A sua denúncia foi analisada e tomámos as medidas necessárias.",
        fullText:
          "Atualização da Moderação: Agradecemos a sua colaboração. Analisámos a publicação denunciada e removemos o conteúdo por violar as diretrizes da comunidade SocializeNow.",
        read: false,
        createdAt: new Date(),
      })
      await sendPushToUser(String(report.reporter), {
        title: "SocializeNow",
        body: "Moderação SocializeNow: A sua denúncia foi analisada e tomámos as medidas necessárias.",
        url: "/notifications",
      })
    }
    const authorId = report.reportedUser || post?.authorId
    if (authorId) {
      await notifications.insertOne({
        userId: new ObjectId(authorId),
        type: "moderation",
        message: "Aviso da Moderação: Uma publicação sua foi removida por violar as diretrizes.",
        fullText: `Aviso da Moderação: A sua publicação foi removida por não cumprir as diretrizes da comunidade (Motivo: ${moderationReason}). Pedimos que mantenha um ambiente seguro e respeitoso para todos.`,
        read: false,
        createdAt: new Date(),
      })
      await sendPushToUser(String(authorId), {
        title: "SocializeNow",
        body: "Aviso da Moderação: Uma publicação sua foi removida por violar as diretrizes.",
        url: "/notifications",
      })
    }

    return NextResponse.json({ message: "Post removido. Denunciante e autor notificados." })
  } catch (error) {
    console.error("Process report error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
