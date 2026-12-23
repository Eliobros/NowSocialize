// api/groups/[groupId]/tests/route.ts - Calendário de Testes
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"
import { canManageTeste, getSchoolRole, isSchoolGroupMember } from "@/utils/schoolPermissions"
import { resolveTestLinks, validateTestLinks } from "@/utils/testLinks"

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

// Membros de todas as turmas abrangidas (para notificar)
async function collectTurmaMemberIds(
  db: any,
  currentGroup: any,
  turmas: string[]
): Promise<string[]> {
  const ids = new Set<string>()
  currentGroup.members.forEach((m: any) => ids.add(String(m.userId)))

  if (currentGroup.school?.schoolId) {
    const siblingGroups = await db
      .collection("groups")
      .find({
        "school.schoolId": currentGroup.school.schoolId,
        "school.turma": { $in: turmas },
      })
      .project({ members: 1 })
      .toArray()
    siblingGroups.forEach((g: any) =>
      g.members.forEach((m: any) => ids.add(String(m.userId)))
    )
  }

  return [...ids]
}

// ==========================================
// LISTAR TESTES (membros; ?upcoming=1 só futuros)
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
    const match: Record<string, any> = { groupId: new ObjectId(groupId) }
    if (searchParams.get("upcoming") === "1") {
      match.data = { $gte: new Date() }
    }
    const disciplinaFilter = searchParams.get("disciplina")
    if (disciplinaFilter) match.disciplina = disciplinaFilter

    const rawTests = await db
      .collection("school_tests")
      .find(match)
      .sort({ data: 1 })
      .toArray()

    // Materiais vinculados já resolvidos (apagados/invisíveis são omitidos)
    const role = getSchoolRole(user.userId, group as any)
    const tests = await resolveTestLinks(db, rawTests, {
      userId: String(user.userId),
      canSeeDrafts: role === "professor" || role === "coordenador",
    })

    return NextResponse.json({ tests })
  } catch (error) {
    console.error("List school tests error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// ==========================================
// MARCAR TESTE (professor desta disciplina nesta turma) + notifica as turmas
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
    const { disciplina, turmas, titulo, data, roteiro, descricao, linkedNoteIds, linkedWorksheetIds } = body

    if (!disciplina || !titulo || !data) {
      return NextResponse.json(
        { error: "Disciplina, título e data são obrigatórios" },
        { status: 400 }
      )
    }
    const testDate = new Date(data)
    if (isNaN(testDate.getTime())) {
      return NextResponse.json({ error: "Data do teste inválida" }, { status: 400 })
    }
    if (!roteiro?.temaDe || !roteiro?.temaAte) {
      return NextResponse.json(
        { error: "Roteiro de estudo é obrigatório (de tema X até Y)" },
        { status: 400 }
      )
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    const canManage = canManageTeste(user.userId, group as any, String(disciplina).trim())
    if (!canManage.allowed) {
      return NextResponse.json({ error: canManage.reason }, { status: 403 })
    }

    const links = await validateTestLinks(
      db,
      group,
      String(disciplina).trim(),
      linkedNoteIds,
      linkedWorksheetIds
    )
    if (!links.ok) {
      return NextResponse.json({ error: links.reason }, { status: 400 })
    }

    const targetTurmas: string[] =
      Array.isArray(turmas) && turmas.length > 0
        ? turmas
        : group.school?.turma
          ? [group.school.turma]
          : []

    const now = new Date()
    const test = {
      groupId: new ObjectId(groupId),
      disciplina: String(disciplina).trim(),
      turmas: targetTurmas,
      titulo: String(titulo).trim(),
      data: testDate,
      roteiro: {
        temaDe: String(roteiro.temaDe),
        temaAte: String(roteiro.temaAte),
      },
      descricao: descricao ? String(descricao) : "",
      linkedNoteIds: links.noteIds.map((id) => id.toString()),
      linkedWorksheetIds: links.worksheetIds.map((id) => id.toString()),
      criadoPor: new ObjectId(user.userId),
      createdAt: now,
      updatedAt: now,
    }

    const result = await db.collection("school_tests").insertOne(test)

    await db.collection("messages").insertOne({
      groupId: new ObjectId(groupId),
      sender: "system",
      content: "",
      type: "system",
      systemEvent: {
        type: "school_test_created",
        actor: user.userId,
        metadata: { testId: result.insertedId.toString() },
      },
      readBy: [new ObjectId(user.userId)],
      createdAt: now,
    })

    // Notificar (sininho + push) todos os abrangidos — V1 sem cron
    const memberIds = (await collectTurmaMemberIds(db, group, targetTurmas)).filter(
      (id) => id !== String(user.userId)
    )
    const dateLabel = testDate.toLocaleDateString("pt-MZ", {
      day: "2-digit",
      month: "2-digit",
    })
    await Promise.all(
      memberIds.map((id) =>
        notifyUser(db, {
          userId: new ObjectId(id),
          fromUserId: new ObjectId(user.userId),
          type: "school_test_created",
          message: `Teste de ${test.disciplina} marcado para ${dateLabel}: ${test.titulo}. Estudar de "${test.roteiro.temaDe}" até "${test.roteiro.temaAte}".`,
          targetUrl: `/messages?group=${groupId}&schoolTab=tests&item=${result.insertedId.toString()}`,
        }).catch((err) => console.error("Notify test error:", err))
      )
    )

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_test_created", {
        groupId,
        testId: result.insertedId.toString(),
      })
    }

    return NextResponse.json({
      message: "Teste marcado e turmas notificadas",
      testId: result.insertedId,
    })
  } catch (error) {
    console.error("Create school test error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
