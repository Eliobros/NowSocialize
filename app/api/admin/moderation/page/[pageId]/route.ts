import { type NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"
import { sendPushToUser } from "@/lib/push/sendPushNotification"

// Revisão manual de uma página flagged pela IA:
// - "approve" → moderationStatus "approved" (volta a ser pública)
// - "reject"  → moderationStatus "rejected" (continua oculta) + aviso ao dono
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ pageId: string }> }
) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const { pageId } = await params
    if (!ObjectId.isValid(pageId)) {
      return NextResponse.json({ error: "ID da página inválido" }, { status: 400 })
    }

    const { action } = await request.json()
    if (!["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const pageObjectId = new ObjectId(pageId)

    const page = await db.collection("pages").findOne({ _id: pageObjectId })
    if (!page) {
      return NextResponse.json({ error: "Página não encontrada" }, { status: 404 })
    }

    if (action === "approve") {
      await db.collection("pages").updateOne(
        { _id: pageObjectId },
        { $set: { moderationStatus: "approved", moderatedAt: new Date(), reviewedByAdminAt: new Date() } }
      )
      return NextResponse.json({ message: "Página aprovada e pública novamente." })
    }

    const reason = page.moderationReason || "Nome ou descrição sinalizados pela moderação automática."
    await db.collection("pages").updateOne(
      { _id: pageObjectId },
      { $set: { moderationStatus: "rejected", moderatedAt: new Date(), reviewedByAdminAt: new Date() } }
    )

    if (page.ownerId) {
      await db.collection("notifications").insertOne({
        userId: new ObjectId(page.ownerId),
        type: "moderation",
        message: `Aviso da Moderação: A tua página "${page.name}" foi ocultada por violar as diretrizes.`,
        fullText: `Aviso da Moderação: A página "${page.name}" foi ocultada após revisão da nossa equipa (Motivo: ${reason}). Edita o nome e a descrição da página para voltares a submetê-la à revisão.`,
        read: false,
        createdAt: new Date(),
      })
      await sendPushToUser(String(page.ownerId), {
        title: "SocializeNow",
        body: `Aviso da Moderação: A tua página "${page.name}" foi ocultada por violar as diretrizes.`,
        url: "/pages",
      })
    }

    return NextResponse.json({ message: "Página ocultada e dono notificado." })
  } catch (error) {
    console.error("Review flagged page error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
