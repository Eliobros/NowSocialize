// api/groups/[groupId]/school-role/route.ts - Atribuir papel escolar a um membro
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canAssignSchoolRole, isValidSchoolRole } from "@/utils/schoolPermissions"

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
// ATRIBUIR/ALTERAR PAPEL ESCOLAR DO MEMBRO
// ==========================================
export async function PATCH(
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

    const { userId, schoolRole, disciplinas } = await request.json()

    if (!userId || !ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "ID do usuário inválido" }, { status: 400 })
    }
    if (!isValidSchoolRole(schoolRole)) {
      return NextResponse.json(
        { error: "Papel escolar inválido (aluno, escrivao, coordenador, professor)" },
        { status: 400 }
      )
    }

    // Disciplinas do professor (opcional): lista de textos curtos
    let cleanDisciplinas: string[] | undefined
    if (disciplinas !== undefined) {
      if (!Array.isArray(disciplinas) || disciplinas.length > 20) {
        return NextResponse.json({ error: "disciplinas inválidas" }, { status: 400 })
      }
      cleanDisciplinas = [...new Set(
        disciplinas
          .filter((d: any) => typeof d === "string" && d.trim())
          .map((d: string) => d.trim().slice(0, 60))
      )]
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const groups = db.collection("groups")
    const messages = db.collection("messages")

    const group = await groups.findOne({ _id: new ObjectId(groupId) })
    if (!group) {
      return NextResponse.json({ error: "Grupo não encontrado" }, { status: 404 })
    }

    const canAssign = canAssignSchoolRole(user.userId, group as any, String(userId))
    if (!canAssign.allowed) {
      return NextResponse.json({ error: canAssign.reason }, { status: 403 })
    }

    const isMember = group.members.some((m: any) => String(m.userId) === String(userId))
    if (!isMember) {
      return NextResponse.json({ error: "Usuário não é membro do grupo" }, { status: 400 })
    }

    const now = new Date()

    // Papel + disciplinas no membro da turma (fora do professor, limpa)
    const memberSet: Record<string, any> = {
      "members.$.schoolRole": schoolRole,
      updatedAt: now,
    }
    const memberUnset: Record<string, any> = {}
    if (schoolRole === "professor") {
      if (cleanDisciplinas !== undefined) {
        memberSet["members.$.disciplinas"] = cleanDisciplinas
      }
    } else {
      memberUnset["members.$.disciplinas"] = ""
    }
    await groups.updateOne(
      {
        _id: new ObjectId(groupId),
        "members.userId": new ObjectId(userId),
      },
      {
        $set: memberSet,
        ...(Object.keys(memberUnset).length > 0 ? { $unset: memberUnset } : {}),
      }
    )

    // Espelhar no perfil do usuário (para a Tina e validações por disciplina)
    const schoolUpdate: Record<string, any> = {
      "schoolProfile.role": schoolRole,
      schoolEdition: true,
    }
    if (group.school?.schoolId) schoolUpdate["schoolProfile.schoolId"] = group.school.schoolId
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $set: schoolUpdate }
    )
    // Merge no perfil: soma as novas sem apagar as de outras turmas
    if (schoolRole === "professor" && cleanDisciplinas && cleanDisciplinas.length > 0) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(userId) },
        { $addToSet: { "schoolProfile.disciplinas": { $each: cleanDisciplinas } } as any }
      )
    }
    if (group.school?.turma) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(userId) },
        { $addToSet: { "schoolProfile.turmas": group.school.turma } as any }
      )
    }

    await messages.insertOne({
      groupId: new ObjectId(groupId),
      sender: "system",
      content: "",
      type: "system",
      systemEvent: {
        type: "school_role_changed",
        actor: user.userId,
        target: userId,
        newValue: schoolRole,
      },
      readBy: [new ObjectId(user.userId)],
      createdAt: now,
    })

    const io = (global as any).io
    if (io) {
      io.to(groupId).emit("school_role_changed", { groupId, userId, schoolRole })
    }

    return NextResponse.json({ message: "Papel escolar atribuído com sucesso" })
  } catch (error) {
    console.error("Assign school role error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
