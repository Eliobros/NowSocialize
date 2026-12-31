import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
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

// Upload de avatar/capa de página — mesmo fluxo Cloudinary das fotos
// de perfil: valida tipo/tamanho, sobe, devolve a URL para o formulário.
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const kind = String(formData.get("kind") || "avatar")

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado" }, { status: 400 })
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Apenas arquivos de imagem são permitidos" }, { status: 400 })
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "A imagem deve ter no máximo 5MB" }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const base64 = Buffer.from(bytes).toString("base64")
    const dataURI = `data:${file.type};base64,${base64}`

    const uploadResult = await cloudinary.uploader.upload(dataURI, {
      folder: kind === "cover" ? "pages/covers" : "pages/avatars",
      use_filename: true,
      unique_filename: true,
    })

    return NextResponse.json({ url: uploadResult.secure_url })
  } catch (error) {
    console.error("Page image upload error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
