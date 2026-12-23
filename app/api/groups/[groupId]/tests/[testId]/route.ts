// api/groups/[groupId]/tests/[testId]/route.ts - Editar teste + notificar alteração
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"
import { canManageTeste } from "@/utils/schoolPermissions"
import { validateTestLinks } from "@/utils/testLinks"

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
// ATUALIZAR TESTE (professor da disciplina) + notifica a alteração
// ==========================================
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string; testId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { groupId, testId } = await params
    if (!ObjectId.isValid(groupId) || !ObjectId.isValid(testId)) {
      return NextResponse.json({ error: "IDs inválidos" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    const test = await db.collection("school_tests").findOne({
      _id: new ObjectId(testId),
      groupId: new ObjectId(groupId),
    })
    if (!test) {
      return NextResponse.json({ error: "Teste não encontrado" }, { status: 404 })
    }

    const body = await request.json()
    const { disciplina, turmas, titulo, data, roteiro, descricao, linkedNoteIds, linkedWorksheetIds } = body

    // Autoriza contra a disciplina final (a nova, se estiver a mudar)
    const finalDisciplina =
      disciplina !== undefined ? String(disciplina).trim() : test.disciplina
    const canManage = canManageTeste(user.userId, group as any, finalDisciplina)
    if (!canManage.allowed) {
      return NextResponse.json({ error: canManage.reason }, { status: 403 })
    }
    // Quem muda a disciplina também tem de lecionar a anterior
    if (disciplina !== undefined && String(disciplina).trim() !== test.disciplina) {
      const canOld = canManageTeste(user.userId, group as any, test.disciplina)
      if (!canOld.allowed) {
        return NextResponse.json({ error: canOld.reason }, { status: 403 })
      }
    }

    const update: Record<string, any> = { updatedAt: new Date() }
    if (disciplina !== undefined) update.disciplina = String(disciplina).trim()
    if (titulo !== undefined) update.titulo = String(titulo).trim()
    if (turmas !== undefined) {
      if (!Array.isArray(turmas) || turmas.some((t: any) => typeof t !== "string")) {
        return NextResponse.json({ error: "turmas inválidas" }, { status: 400 })
      }
      update.turmas = turmas
    }
    if (data !== undefined) {
      const testDate = new Date(data)
      if (isNaN(testDate.getTime())) {
        return NextResponse.json({ error: "Data do teste inválida" }, { status: 400 })
      }
      update.data = testDate
    }
    if (roteiro !== undefined) {
      if (!roteiro?.temaDe || !roteiro?.temaAte) {
        return NextResponse.json({ error: "Roteiro inválido (temaDe e temaAte)" }, { status: 400 })
      }
      update.roteiro = { temaDe: String(roteiro.temaDe), temaAte: String(roteiro.temaAte) }
    }
    if (descricao !== undefined) update.descricao = String(descricao)

    // Vínculos: o conjunto efetivo (novo ou guardado) tem de pertencer
    // à disciplina final — mudar a disciplina sem limpar vínculos falha
    const disciplinaMudou =
      disciplina !== undefined && String(disciplina).trim() !== test.disciplina
    if (linkedNoteIds !== undefined || linkedWorksheetIds !== undefined || disciplinaMudou) {
      const links = await validateTestLinks(
        db,
        group,
        finalDisciplina,
        linkedNoteIds !== undefined ? linkedNoteIds : test.linkedNoteIds,
        linkedWorksheetIds !== undefined ? linkedWorksheetIds : test.linkedWorksheetIds
      )
      if (!links.ok) {
        return NextResponse.json({ error: links.reason }, { status: 400 })
      }
      update.linkedNoteIds = links.noteIds.map((id) => id.toString())
      update.linkedWorksheetIds = links.worksheetIds.map((id) => id.toString())
    }

    await db.collection("school_tests").updateOne({ _id: new ObjectId(testId) }, { $set: update })

    const finalTurmas: string[] = update.turmas || test.turmas || []
    const memberIds = new Set<string>()
    group.members.forEach((m: any) => memberIds.add(String(m.userId)))
    if (group.school?.schoolId && finalTurmas.length > 0) {
      const siblings = await db
        .collection("groups")
        .find({
          "school.schoolId": group.school.schoolId,
          "school.turma": { $in: finalTurmas },
        })
        .project({ members: 1 })
        .toArray()
      siblings.forEach((g: any) => g.members.forEach((m: any) => memberIds.add(String(m.userId))))
    }

    await Promise.all(
      [...memberIds]
        .filter((id) => id !== String(user.userId))
        .map((id) =>
          notifyUser(db, {
            userId: new ObjectId(id),
            fromUserId: new ObjectId(user.userId),
            type: "school_test_updated",
            message: `Teste de ${update.disciplina || test.disciplina} foi atualizado: ${update.titulo || test.titulo}.`,
            targetUrl: `/messages?group=${groupId}&schoolTab=tests&item=${testId}`,
          }).catch((err) => console.error("Notify test update error:", err))
        )
    )

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_test_updated", { groupId, testId })
    }

    return NextResponse.json({ message: "Teste atualizado e turmas notificadas" })
  } catch (error) {
    console.error("Update school test error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
