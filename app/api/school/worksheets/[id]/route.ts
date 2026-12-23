// api/school/worksheets/[id]/route.ts - Apagar ficha (professor da disciplina)
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canPublishFicha } from "@/utils/schoolPermissions"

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
// APAGAR FICHA (professor da disciplina, no grupo de origem)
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

    const worksheet = await db.collection("school_worksheets").findOne({ _id: new ObjectId(id) })
    if (!worksheet) {
      return NextResponse.json({ error: "Ficha não encontrada" }, { status: 404 })
    }

    const group = await db.collection("groups").findOne({ _id: worksheet.groupId })
    if (!group) {
      return NextResponse.json({ error: "Grupo de origem não encontrado" }, { status: 404 })
    }

    const canDelete = canPublishFicha(user.userId, group as any, worksheet.disciplina)
    if (!canDelete.allowed) {
      return NextResponse.json({ error: canDelete.reason }, { status: 403 })
    }

    await db.collection("school_worksheets").deleteOne({ _id: new ObjectId(id) })

    const io = (global as any).io
    if (io) {
      io.to(worksheet.groupId.toString()).emit("school_worksheet_deleted", {
        groupId: worksheet.groupId.toString(),
        worksheetId: id,
      })
    }

    return NextResponse.json({ message: "Ficha apagada com sucesso" })
  } catch (error) {
    console.error("Delete worksheet error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
