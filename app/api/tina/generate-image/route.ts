import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { friendlyTinaError, imageGenerations } from "@/lib/tina/metaClient"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null
  const token = authHeader.substring(7)
  try {
    return jwt.verify(token, JWT_SECRET) as any
  } catch {
    return null
  }
}

// ==========================================
// GERAR IMAGEM (diagramas educativos, posts)
// POST { prompt | descricao, estilo? }
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const body = await request.json()
    const raw = body.prompt || body.descricao || ""
    const descricao = String(raw).trim()
    if (!descricao) {
      return NextResponse.json({ error: "Descreva a imagem a gerar" }, { status: 400 })
    }
    if (descricao.length > 1000) {
      return NextResponse.json({ error: "Descrição muito longa (máximo 1000 caracteres)" }, { status: 400 })
    }

    const estilo = body.estilo ? String(body.estilo).trim() : ""
    const prompt = estilo ? `${descricao} (estilo: ${estilo})` : descricao

    const img = await imageGenerations({ prompt })

    return NextResponse.json({ imageUrl: img.url })
  } catch (error: any) {
    console.error("Tina generate-image error:", error)
    return NextResponse.json({ error: friendlyTinaError(error) }, { status: 503 })
  }
}
