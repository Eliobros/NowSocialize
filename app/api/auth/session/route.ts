// api/auth/session/route.ts - Restaura a sessão a partir do cookie persistente (PWA)
import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { SESSION_COOKIE_NAME } from "@/lib/auth"

const JWT_SECRET = process.env.JWT_SECRET

// GET: valida o cookie de sessão e devolve o token para o cliente
// guardar no localStorage (o app autentica via header Authorization)
export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
    if (!token) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }
    if (!JWT_SECRET) {
      return NextResponse.json({ authenticated: false }, { status: 500 })
    }

    let decoded: any
    try {
      decoded = jwt.verify(token, JWT_SECRET)
    } catch {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const client = await clientPromise
    const user = await client
      .db("socializenow")
      .collection("users")
      .findOne(
        { _id: new ObjectId(decoded.userId) },
        { projection: { password: 0 } }
      )
    if (!user) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    return NextResponse.json({
      authenticated: true,
      token,
      user: {
        _id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: (user as any).avatar || "",
      },
    })
  } catch (error) {
    console.error("Session restore error:", error)
    return NextResponse.json({ authenticated: false }, { status: 500 })
  }
}

// DELETE: encerra a sessão (apaga o cookie; o cliente apaga o localStorage)
export async function DELETE() {
  const res = NextResponse.json({ message: "Sessão encerrada" })
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
  return res
}
