import { type NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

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

    if (action === "reject") {
      await db.collection("reports").updateOne(
        { _id: reportObjectId },
        { $set: { status: "rejected", processedAt: new Date() } }
      )
      return NextResponse.json({ message: "Denúncia rejeitada. O post segue os padrões da comunidade." })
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

    // Avisar o autor na caixa do contato SocializeNow (systemMessages)
    const authorId = report.reportedUser || post?.authorId
    if (authorId) {
      const excerpt = String(post?.content || "").slice(0, 140)
      await db.collection("systemMessages").insertOne({
        userId: new ObjectId(authorId),
        content:
          `Um dos seus posts foi removido pela equipa da SocializeNow.\n\n` +
          (excerpt ? `Post: "${excerpt}"\n\n` : "") +
          `Motivo da denúncia analisada: ${report.reason}\n\n` +
          `Após análise, concluímos que o conteúdo não segue os padrões da nossa comunidade. ` +
          `Pedimos que reveja o seu comportamento e evite publicar conteúdo semelhante, para mantermos a SocializeNow segura e respeitosa para todos. ` +
          `Se achar que houve um engano, responda a esta conversa.`,
        createdAt: new Date(),
        read: false,
      })
      await db.collection("notifications").insertOne({
        userId: new ObjectId(authorId),
        type: "system",
        message: "Um dos seus posts foi removido por não seguir os padrões da comunidade.",
        read: false,
        createdAt: new Date(),
      })
    }

    return NextResponse.json({ message: "Post removido e autor notificado." })
  } catch (error) {
    console.error("Process report error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
