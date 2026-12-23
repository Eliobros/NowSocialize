// api/school/upload/route.ts - Upload de ficheiros escolares (fotos do caderno, fichas)
import { NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import cloudinary from "@/lib/cloudinary"
import { getSchoolRole, isSchoolGroupMember } from "@/utils/schoolPermissions"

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
// UPLOAD (multipart: file + groupId + kind)
// kind: "note" (foto do caderno) ou "worksheet" (ficha)
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const groupId = formData.get("groupId") as string | null
    const kind = (formData.get("kind") as string) || "note"

    if (!file) {
      return NextResponse.json({ error: "Ficheiro é obrigatório" }, { status: 400 })
    }
    if (!groupId || !ObjectId.isValid(groupId)) {
      return NextResponse.json({ error: "ID do grupo inválido" }, { status: 400 })
    }
    if (!["note", "worksheet"].includes(kind)) {
      return NextResponse.json({ error: "kind inválido (note ou worksheet)" }, { status: 400 })
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "Ficheiro demasiado grande (máximo 15MB)" }, { status: 400 })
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
    // Upload serve a publicação: sem o papel certo só criava ficheiros órfãos
    const role = getSchoolRole(user.userId, group as any)
    if (kind === "note" && role !== "escrivao") {
      return NextResponse.json(
        { error: "Apenas o escrivão da turma pode enviar fotos de apontamentos" },
        { status: 403 }
      )
    }
    if (kind === "worksheet" && role !== "professor") {
      return NextResponse.json(
        { error: "Apenas o professor pode enviar ficheiros de fichas" },
        { status: 403 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const uploadResponse = (await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            resource_type: "auto",
            folder: kind === "note" ? "school_notes" : "school_fichas",
            transformation: [{ quality: "auto" }, { fetch_format: "auto" }],
          },
          (error, result) => {
            if (error) reject(error)
            else resolve(result)
          }
        )
        .end(buffer)
    })) as any

    return NextResponse.json({
      url: uploadResponse.secure_url,
      fileName: file.name,
    })
  } catch (error) {
    console.error("School upload error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
