// api/groups/[groupId]/notes/[noteId]/route.ts - Detalhe e edição de apontamento
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canEditApontamento, isSchoolGroupMember } from "@/utils/schoolPermissions"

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
// OBTER UM APONTAMENTO (membros da turma)
// ==========================================
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string; noteId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { groupId, noteId } = await params
    if (!ObjectId.isValid(groupId) || !ObjectId.isValid(noteId)) {
      return NextResponse.json({ error: "IDs inválidos" }, { status: 400 })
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

    const notes = await db
      .collection("school_notes")
      .aggregate([
        {
          $match: {
            _id: new ObjectId(noteId),
            groupId: new ObjectId(groupId),
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "autorEscrivaoId",
            foreignField: "_id",
            as: "autor",
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "validatedBy",
            foreignField: "_id",
            as: "validador",
          },
        },
        {
          $project: {
            "autor.password": 0,
            "autor.email": 0,
            "validador.password": 0,
            "validador.email": 0,
          },
        },
      ])
      .toArray()

    if (notes.length === 0) {
      return NextResponse.json({ error: "Apontamento não encontrado" }, { status: 404 })
    }

    return NextResponse.json({ note: notes[0] })
  } catch (error) {
    console.error("Get school note error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// ==========================================
// EDITAR APONTAMENTO (só o escrivão autor)
// Edição do escrivão num validado devolve a pendente (revisão de novo)
// ==========================================
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string; noteId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { groupId, noteId } = await params
    if (!ObjectId.isValid(groupId) || !ObjectId.isValid(noteId)) {
      return NextResponse.json({ error: "IDs inválidos" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    const note = await db.collection("school_notes").findOne({
      _id: new ObjectId(noteId),
      groupId: new ObjectId(groupId),
    })
    if (!note) {
      return NextResponse.json({ error: "Apontamento não encontrado" }, { status: 404 })
    }

    if (group.school?.kind === "escola") {
      return NextResponse.json(
        { error: "Grupos do tipo escola usam a aba Avisos, não Apontamentos" },
        { status: 400 }
      )
    }

    const canEdit = canEditApontamento(user.userId, group as any, note.autorEscrivaoId)
    if (!canEdit.allowed) {
      return NextResponse.json({ error: canEdit.reason }, { status: 403 })
    }

    const body = await request.json()
    const { titulo, content, images, aulaRef, disciplina } = body

    if (titulo !== undefined && (typeof titulo !== "string" || titulo.length > 200)) {
      return NextResponse.json({ error: "Título inválido (máximo 200 caracteres)" }, { status: 400 })
    }
    if (content !== undefined && (typeof content !== "string" || content.length > 20000)) {
      return NextResponse.json({ error: "Conteúdo inválido (máximo 20000 caracteres)" }, { status: 400 })
    }
    if (
      images !== undefined &&
      (!Array.isArray(images) || images.length > 10 || images.some((u: any) => typeof u !== "string"))
    ) {
      return NextResponse.json({ error: "images deve ser um array com no máximo 10 URLs" }, { status: 400 })
    }

    const update: Record<string, any> = { updatedAt: new Date() }
    if (titulo !== undefined) update.titulo = titulo.trim()
    if (content !== undefined) update.content = content
    if (images !== undefined) update.images = images
    if (disciplina !== undefined) update.disciplina = String(disciplina).trim()
    if (aulaRef !== undefined) {
      update.aulaRef = {
        ...(aulaRef.data ? { data: new Date(aulaRef.data) } : {}),
        ...(aulaRef.tema ? { tema: String(aulaRef.tema) } : {}),
      }
    }

    // Escrivão editou um validado → volta a pendente para nova revisão
    const member = group.members.find((m: any) => String(m.userId) === String(user.userId))
    const isAuthorEdit = String(note.autorEscrivaoId) === String(user.userId)
    if (note.status === "validado" && isAuthorEdit && member?.schoolRole === "escrivao") {
      update.status = "pendente"
      update.validatedBy = null
      update.validatedAt = null
    }

    await db
      .collection("school_notes")
      .updateOne({ _id: new ObjectId(noteId) }, { $set: update })

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_note_updated", { groupId, noteId })
    }

    return NextResponse.json({ message: "Apontamento atualizado com sucesso" })
  } catch (error) {
    console.error("Update school note error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
