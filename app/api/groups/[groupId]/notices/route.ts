// api/groups/[groupId]/notices/route.ts - Avisos da coordenação (grupo-escola)
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"
import { canPublishNotice, isSchoolGroupMember } from "@/utils/schoolPermissions"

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

async function loadEscolaGroup(db: any, groupId: string) {
  const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
  if (!group) return { group: null, error: "Grupo não encontrado", status: 404 }
  if (group.school?.kind !== "escola") {
    return { group: null, error: "Avisos só existem em grupos do tipo escola", status: 400 }
  }
  return { group, error: null, status: 200 }
}

// ==========================================
// LISTAR AVISOS (membros do grupo-escola)
// ==========================================
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }
    const { groupId } = await params
    if (!ObjectId.isValid(groupId)) {
      return NextResponse.json({ error: "ID do grupo inválido" }, { status: 400 })
    }
    const client = await clientPromise
    const db = client.db("socializenow")
    const { group, error, status } = await loadEscolaGroup(db, groupId)
    if (!group) {
      return NextResponse.json({ error }, { status })
    }
    if (!isSchoolGroupMember(user.userId, group as any)) {
      return NextResponse.json({ error: "Você não é membro deste grupo" }, { status: 403 })
    }
    const notices = await db
      .collection("school_notices")
      .aggregate([
        { $match: { groupId: new ObjectId(groupId) } },
        { $sort: { createdAt: -1 } },
        {
          $lookup: {
            from: "users",
            localField: "autorId",
            foreignField: "_id",
            as: "autor",
          },
        },
        { $project: { "autor.password": 0, "autor.email": 0 } },
      ])
      .toArray()
    return NextResponse.json({ notices })
  } catch (error) {
    console.error("List school notices error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// ==========================================
// PUBLICAR AVISO (coordenação ou gestão do grupo)
// ==========================================
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }
    const { groupId } = await params
    if (!ObjectId.isValid(groupId)) {
      return NextResponse.json({ error: "ID do grupo inválido" }, { status: 400 })
    }
    const body = await request.json()
    const { titulo, content } = body
    if (!titulo || !String(titulo).trim()) {
      return NextResponse.json({ error: "Título é obrigatório" }, { status: 400 })
    }
    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: "Conteúdo é obrigatório" }, { status: 400 })
    }
    if (String(titulo).length > 200) {
      return NextResponse.json({ error: "Título demasiado longo (máximo 200 caracteres)" }, { status: 400 })
    }
    if (String(content).length > 10000) {
      return NextResponse.json({ error: "Conteúdo demasiado longo (máximo 10000 caracteres)" }, { status: 400 })
    }
    const client = await clientPromise
    const db = client.db("socializenow")
    const loaded = await loadEscolaGroup(db, groupId)
    if (!loaded.group) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status })
    }
    const group = loaded.group
    const canPublish = canPublishNotice(user.userId, group as any)
    if (!canPublish.allowed) {
      return NextResponse.json({ error: canPublish.reason }, { status: 403 })
    }
    const now = new Date()
    const notice = {
      groupId: new ObjectId(groupId),
      titulo: String(titulo).trim(),
      content: String(content).trim(),
      autorId: new ObjectId(user.userId),
      createdAt: now,
      updatedAt: now,
    }
    const result = await db.collection("school_notices").insertOne(notice)
    await db.collection("messages").insertOne({
      groupId: new ObjectId(groupId),
      sender: "system",
      content: "",
      type: "system",
      systemEvent: {
        type: "school_notice_created",
        actor: user.userId,
        metadata: { noticeId: result.insertedId.toString() },
      },
      readBy: [new ObjectId(user.userId)],
      createdAt: now,
    })
    const memberIds = group.members
      .map((m: any) => String(m.userId))
      .filter((id: string) => id !== String(user.userId))
    await Promise.all(
      memberIds.map((id: string) =>
        notifyUser(db, {
          userId: new ObjectId(id),
          fromUserId: new ObjectId(user.userId),
          type: "school_notice_created",
          message: `Aviso da coordenação: ${notice.titulo}`,
          targetUrl: `/messages?group=${groupId}&schoolTab=notices`,
        }).catch((err) => console.error("Notify notice error:", err))
      )
    )
    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_notice_created", {
        groupId,
        noticeId: result.insertedId.toString(),
      })
    }
    return NextResponse.json({
      message: "Aviso publicado",
      noticeId: result.insertedId,
    })
  } catch (error) {
    console.error("Create school notice error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
