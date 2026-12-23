// api/groups/[groupId]/notes/route.ts - Apontamentos Oficiais da turma
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"
import {
  canPostApontamento,
  getSchoolRole,
  isSchoolGroupMember,
} from "@/utils/schoolPermissions"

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
// LISTAR APONTAMENTOS (membros da turma)
// Visíveis de imediato, mesmo pendentes. Rascunhos: só autor/professor/coordenador.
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
    const statusFilter = searchParams.get("status")
    const disciplinaFilter = searchParams.get("disciplina")

    const match: Record<string, any> = { groupId: new ObjectId(groupId) }
    if (statusFilter) match.status = statusFilter
    if (disciplinaFilter) match.disciplina = disciplinaFilter

    const notes = await db
      .collection("school_notes")
      .aggregate([
        { $match: match },
        { $sort: { createdAt: -1 } },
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

    // Rascunhos só para o autor, professor e coordenador
    const role = getSchoolRole(user.userId, group as any)
    const canSeeDrafts = role === "professor" || role === "coordenador"
    const visible = notes.filter(
      (n: any) =>
        n.status !== "rascunho" || canSeeDrafts || String(n.autorEscrivaoId) === String(user.userId)
    )

    return NextResponse.json({ notes: visible })
  } catch (error) {
    console.error("List school notes error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

// ==========================================
// PUBLICAR APONTAMENTO (só escrivão)
// Fica visível de imediato como pendente (draft=true guarda rascunho)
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
    const { disciplina, titulo, content, images, aulaRef, turma, draft } = body

    if (!disciplina || !titulo) {
      return NextResponse.json({ error: "Disciplina e título são obrigatórios" }, { status: 400 })
    }
    if (titulo.length > 200) {
      return NextResponse.json({ error: "Título demasiado longo (máximo 200 caracteres)" }, { status: 400 })
    }
    if (content && content.length > 20000) {
      return NextResponse.json({ error: "Conteúdo demasiado longo (máximo 20000 caracteres)" }, { status: 400 })
    }
    if (images && (!Array.isArray(images) || images.length > 10 || images.some((u: any) => typeof u !== "string"))) {
      return NextResponse.json({ error: "images deve ser um array com no máximo 10 URLs" }, { status: 400 })
    }
    if (!content && (!images || images.length === 0)) {
      return NextResponse.json({ error: "Envie o texto ou pelo menos uma foto do caderno" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const group = await db.collection("groups").findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    if (group.school?.kind === "escola") {
      return NextResponse.json(
        { error: "Grupos do tipo escola usam a aba Avisos, não Apontamentos" },
        { status: 400 }
      )
    }

    const canPost = canPostApontamento(user.userId, group as any)
    if (!canPost.allowed) {
      return NextResponse.json({ error: canPost.reason }, { status: 403 })
    }

    const now = new Date()
    const note = {
      groupId: new ObjectId(groupId),
      turma: group.school?.turma || turma || "",
      disciplina: String(disciplina).trim(),
      titulo: String(titulo).trim(),
      content: content || "",
      images: images || [],
      aulaRef: aulaRef
        ? {
            ...(aulaRef.data ? { data: new Date(aulaRef.data) } : {}),
            ...(aulaRef.tema ? { tema: String(aulaRef.tema) } : {}),
          }
        : undefined,
      autorEscrivaoId: new ObjectId(user.userId),
      status: draft ? "rascunho" : "pendente",
      createdAt: now,
      updatedAt: now,
    }

    const result = await db.collection("school_notes").insertOne(note)

    if (!draft) {
      await db.collection("messages").insertOne({
        groupId: new ObjectId(groupId),
        sender: "system",
        content: "",
        type: "system",
        systemEvent: {
          type: "school_note_created",
          actor: user.userId,
          metadata: { noteId: result.insertedId.toString() },
        },
        readBy: [new ObjectId(user.userId)],
        createdAt: now,
      })

      // Avisar a turma (quem faltou copia no mesmo dia)
      const memberIds = group.members
        .map((m: any) => String(m.userId))
        .filter((id: string) => id !== String(user.userId))
      await Promise.all(
        memberIds.map((id: string) =>
          notifyUser(db, {
            userId: new ObjectId(id),
            fromUserId: new ObjectId(user.userId),
            type: "school_note_pending",
            message: `Novo apontamento de ${note.disciplina} aguarda revisão: ${note.titulo}`,
            targetUrl: `/messages?group=${groupId}&schoolTab=notes&item=${result.insertedId.toString()}`,
          }).catch((err) => console.error("Notify note error:", err))
        )
      )

      const io = (global as any).io
      if (io) {
        io.to(groupId).emit("school_note_created", {
          groupId,
          noteId: result.insertedId.toString(),
        })
      }
    }

    return NextResponse.json({
      message: draft ? "Rascunho guardado" : "Apontamento publicado (aguarda revisão)",
      noteId: result.insertedId,
    })
  } catch (error) {
    console.error("Create school note error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
