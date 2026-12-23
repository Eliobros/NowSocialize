// api/groups/[groupId]/notes/[noteId]/validate/route.ts - Validação do professor
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { notifyUser } from "@/lib/push"
import { canValidateApontamento } from "@/utils/schoolPermissions"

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
// VALIDAR OU REJEITAR (professor da disciplina / coordenador)
// ==========================================
export async function POST(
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

    const { action, reason } = await request.json()
    if (!["validate", "reject"].includes(action)) {
      return NextResponse.json({ error: "action inválida (validate ou reject)" }, { status: 400 })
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

    // Disciplinas do professor NESTA turma (members[].disciplinas);
    // o perfil global acumula outras turmas e não autoriza nada aqui
    const member = group.members.find((m: any) => String(m.userId) === String(user.userId))
    const canValidate = canValidateApontamento(
      user.userId,
      group as any,
      note.disciplina,
      member?.disciplinas || []
    )
    if (!canValidate.allowed) {
      return NextResponse.json({ error: canValidate.reason }, { status: 403 })
    }

    const now = new Date()

    if (action === "validate") {
      await db.collection("school_notes").updateOne(
        { _id: new ObjectId(noteId) },
        {
          $set: {
            status: "validado",
            validatedBy: new ObjectId(user.userId),
            validatedAt: now,
            rejectionReason: null,
            updatedAt: now,
          },
        }
      )

      await db.collection("messages").insertOne({
        groupId: new ObjectId(groupId),
        sender: "system",
        content: "",
        type: "system",
        systemEvent: {
          type: "school_note_validated",
          actor: user.userId,
          target: note.autorEscrivaoId.toString(),
          metadata: { noteId },
        },
        readBy: [new ObjectId(user.userId)],
        createdAt: now,
      })

      // Avisar a turma do selo oficial
      const memberIds = group.members
        .map((m: any) => String(m.userId))
        .filter((id: string) => id !== String(user.userId))
      await Promise.all(
        memberIds.map((id: string) =>
          notifyUser(db, {
            userId: new ObjectId(id),
            fromUserId: new ObjectId(user.userId),
            type: "school_note_validated",
            message: `Apontamento de ${note.disciplina} validado pelo professor: ${note.titulo}`,
            targetUrl: `/messages?group=${groupId}&schoolTab=notes&item=${noteId}`,
          }).catch((err) => console.error("Notify validate error:", err))
        )
      )

      const io = (global as any).io
      if (io) {
        io.to(groupId).emit("school_note_validated", { groupId, noteId })
      }

      return NextResponse.json({ message: "Apontamento validado com selo oficial" })
    }

    await db.collection("school_notes").updateOne(
      { _id: new ObjectId(noteId) },
      {
        $set: {
          status: "rejeitado",
          rejectionReason: reason || "",
          updatedAt: now,
        },
      }
    )

    // Avisar o escrivão para corrigir
    await notifyUser(db, {
      userId: new ObjectId(note.autorEscrivaoId),
      fromUserId: new ObjectId(user.userId),
      type: "school_note_rejected",
      message: `O professor pediu correções no apontamento: ${note.titulo}`,
      targetUrl: `/messages?group=${groupId}&schoolTab=notes&item=${noteId}`,
    }).catch((err) => console.error("Notify reject error:", err))

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_note_updated", { groupId, noteId })
    }

    return NextResponse.json({ message: "Apontamento devolvido ao escrivão" })
  } catch (error) {
    console.error("Validate school note error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
