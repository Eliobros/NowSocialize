import { type NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const client = await clientPromise
    const db = client.db("socializenow")
    const announcements = await db
      .collection("announcements")
      .find({})
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()

    return NextResponse.json({
      announcements: announcements.map((a: any) => ({
        _id: String(a._id),
        title: a.title,
        content: a.content,
        recipientsCount: a.recipientsCount || 0,
        createdAt: a.createdAt,
      })),
    })
  } catch (error) {
    console.error("Get announcements error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const { title, content } = await request.json()
    if (!title?.trim() || !content?.trim()) {
      return NextResponse.json({ error: "Título e mensagem são obrigatórios" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    const users = await db.collection("users").find({}, { projection: { _id: 1 } }).toArray()
    const now = new Date()
    const message = `${title.trim()}\n\n${content.trim()}`

    // Distribui na caixa do contato SocializeNow (systemMessages), em lotes
    const BATCH = 500
    for (let i = 0; i < users.length; i += BATCH) {
      const batch = users.slice(i, i + BATCH).map((u: any) => ({
        userId: u._id,
        content: message,
        createdAt: now,
        read: false,
      }))
      if (batch.length) await db.collection("systemMessages").insertMany(batch)
    }

    const result = await db.collection("announcements").insertOne({
      title: title.trim(),
      content: content.trim(),
      recipientsCount: users.length,
      createdAt: now,
    })

    return NextResponse.json({
      message: `Aviso enviado para ${users.length} usuários.`,
      announcementId: String(result.insertedId),
      recipientsCount: users.length,
    })
  } catch (error) {
    console.error("Create announcement error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
