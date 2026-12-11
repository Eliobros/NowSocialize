import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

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

/** Salva (ou atualiza) a inscrição push do dispositivo logado. */
export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { endpoint, keys } = await request.json()
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return NextResponse.json({ error: "Inscrição inválida" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    await db.collection("pushSubscriptions").updateOne(
      { endpoint },
      {
        $set: {
          userId: new ObjectId(user.userId),
          keys: { p256dh: keys.p256dh, auth: keys.auth },
          userAgent: request.headers.get("user-agent") || "",
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true }
    )

    return NextResponse.json({ message: "Inscrição salva" })
  } catch (error) {
    console.error("Push subscribe error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

/** Remove a inscrição push do dispositivo. */
export async function DELETE(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { endpoint } = await request.json()
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint é obrigatório" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    await db.collection("pushSubscriptions").deleteOne({
      userId: new ObjectId(user.userId),
      endpoint,
    })

    return NextResponse.json({ message: "Inscrição removida" })
  } catch (error) {
    console.error("Push unsubscribe error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
