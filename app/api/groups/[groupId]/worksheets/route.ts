// api/groups/[groupId]/worksheets/route.ts - Banco de Fichas Multi-turma
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canPublishFicha, isSchoolGroupMember } from "@/utils/schoolPermissions"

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

// ==========================================
// LISTAR FICHAS (membros; inclui fichas de outras turmas dirigidas a esta)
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
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }
    if (!isSchoolGroupMember(user.userId, group as any)) {
      return NextResponse.json({ error: "Você não é membro deste grupo" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const disciplinaFilter = searchParams.get("disciplina")

    // Multi-turma: publicadas neste grupo OU dirigidas a esta turma
    const or: Record<string, any>[] = [{ groupId: new ObjectId(groupId) }]
    if (group.school?.turma) {
      or.push({ turmasAlvo: group.school.turma })
    }
    const match: Record<string, any> = { $or: or }
    if (disciplinaFilter) match.disciplina = disciplinaFilter

    const worksheets = await db
      .collection("school_worksheets")
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
        {
          $lookup: {
            from: "users",
            localField: "publicadoPor",
            foreignField: "_id",
            as: "autor",
          },
        },
        { $project: { "autor.password": 0, "autor.email": 0 } },
      ])
      .toArray()

    return NextResponse.json({ worksheets })
  } catch (error) {
    console.error("List worksheets error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// ==========================================
// PUBLICAR FICHA (só professor desta disciplina nesta turma)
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
    const { disciplina, turmasAlvo, titulo, descricao, fileUrl, fileName } = body

    if (!disciplina || !titulo || !fileUrl) {
      return NextResponse.json(
        { error: "Disciplina, título e ficheiro são obrigatórios" },
        { status: 400 }
      )
    }
    if (
      !Array.isArray(turmasAlvo) ||
      turmasAlvo.length === 0 ||
      turmasAlvo.some((t: any) => typeof t !== "string")
    ) {
      return NextResponse.json(
        { error: "Indique pelo menos uma turma-alvo" },
        { status: 400 }
      )
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    const canPublish = canPublishFicha(user.userId, group as any, String(disciplina).trim())
    if (!canPublish.allowed) {
      return NextResponse.json({ error: canPublish.reason }, { status: 403 })
    }

    const now = new Date()
    const worksheet = {
      groupId: new ObjectId(groupId),
      disciplina: String(disciplina).trim(),
      turmasAlvo,
      titulo: String(titulo).trim(),
      descricao: descricao ? String(descricao) : "",
      fileUrl: String(fileUrl),
      fileName: fileName ? String(fileName) : "",
      publicadoPor: new ObjectId(user.userId),
      createdAt: now,
      updatedAt: now,
    }

    const result = await db.collection("school_worksheets").insertOne(worksheet)

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_worksheet_created", {
        groupId,
        worksheetId: result.insertedId.toString(),
      })
    }

    return NextResponse.json({
      message: "Ficha publicada com sucesso",
      worksheetId: result.insertedId,
    })
  } catch (error) {
    console.error("Create worksheet error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
