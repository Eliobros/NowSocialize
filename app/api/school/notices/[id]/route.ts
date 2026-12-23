// api/school/notices/[id]/route.ts - Apagar aviso (autor ou coordenação/gestão)
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { canPublishNotice } from "@/utils/schoolPermissions"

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
    const notice = await db.collection("school_notices").findOne({ _id: new ObjectId(id) })
    if (!notice) {
      return NextResponse.json({ error: "Aviso não encontrado" }, { status: 404 })
    }
    const group = await db.collection("groups").findOne({ _id: notice.groupId })
    if (!group) {
      return NextResponse.json({ error: "Grupo de origem não encontrado" }, { status: 404 })
    }
    const isAuthor = String(notice.autorId) === String(user.userId)
    if (!isAuthor && !canPublishNotice(user.userId, group as any).allowed) {
      return NextResponse.json(
        { error: "Apenas o autor ou a coordenação pode apagar este aviso" },
        { status: 403 }
      )
    }
    await db.collection("school_notices").deleteOne({ _id: new ObjectId(id) })
    const io = (global as any).io
    if (io) {
      io.to(notice.groupId.toString()).emit("school_notice_deleted", {
        groupId: notice.groupId.toString(),
        noticeId: id,
      })
    }
    return NextResponse.json({ message: "Aviso apagado com sucesso" })
  } catch (error) {
    console.error("Delete school notice error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
