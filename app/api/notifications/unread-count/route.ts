import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { runDailyBirthdayCheck } from "@/lib/birthdays"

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

export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const notifications = db.collection("notifications")

    // Verificação diária de aniversários (uma vez por dia, na primeira abertura).
    try {
      await runDailyBirthdayCheck(db)
    } catch (error) {
      console.error("Birthday check error:", error)
    }

    const count = await notifications.countDocuments({
      userId: new ObjectId(user.userId),
      read: false,
    })

    return NextResponse.json({ count })
  } catch (error) {
    console.error("Get unread notifications count error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
