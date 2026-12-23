// api/school/tests/[id]/route.ts - Apagar teste (professor da disciplina)
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canManageTeste } from "@/utils/schoolPermissions"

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
// APAGAR TESTE (professor da disciplina, no grupo de origem)
// ==========================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "ID inválido" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    const test = await db.collection("school_tests").findOne({ _id: new ObjectId(id) })
    if (!test) {
      return NextResponse.json({ error: "Teste não encontrado" }, { status: 404 })
    }

    const group = await db.collection("groups").findOne({ _id: test.groupId })
    if (!group) {
      return NextResponse.json({ error: "Grupo de origem não encontrado" }, { status: 404 })
    }

    const canDelete = canManageTeste(user.userId, group as any, test.disciplina)
    if (!canDelete.allowed) {
      return NextResponse.json({ error: canDelete.reason }, { status: 403 })
    }

    await db.collection("school_tests").deleteOne({ _id: new ObjectId(id) })

    const io = (global as any).io
    if (io) {
      io.to(test.groupId.toString()).emit("school_test_deleted", {
        groupId: test.groupId.toString(),
        testId: id,
      })
    }

    return NextResponse.json({ message: "Teste apagado com sucesso" })
  } catch (error) {
    console.error("Delete school test error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
