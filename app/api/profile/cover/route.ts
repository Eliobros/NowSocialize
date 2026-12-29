import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import cloudinary from "@/lib/cloudinary"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  try {
    return jwt.verify(authHeader.substring(7), JWT_SECRET) as any
  } catch {
    return null
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get("cover") as File
    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado" }, { status: 400 })
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Apenas arquivos de imagem são permitidos" }, { status: 400 })
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "A imagem deve ter no máximo 5MB" }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const dataURI = `data:${file.type};base64,${buffer.toString("base64")}`

    const uploadResult = await cloudinary.uploader.upload(dataURI, {
      folder: "covers",
      use_filename: true,
      unique_filename: false,
      overwrite: true,
      public_id: `${user.userId}`,
    })

    const coverUrl = uploadResult.secure_url

    const client = await clientPromise
    const db = client.db("socializenow")
    await db
      .collection("users")
      .updateOne({ _id: new ObjectId(user.userId) }, { $set: { cover: coverUrl, updatedAt: new Date() } })

    return NextResponse.json({ message: "Capa atualizada com sucesso", coverUrl })
  } catch (error) {
    console.error("Upload cover error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
