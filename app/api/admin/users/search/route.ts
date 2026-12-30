import { type NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

// Autocomplete de utilizadores para o painel admin (aba Selos):
// procura por nome, @username ou e-mail.
export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get("q") || "").trim()
    if (q.length < 2) {
      return NextResponse.json({ users: [] })
    }

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const regex = { $regex: escaped, $options: "i" }

    const client = await clientPromise
    const db = client.db("socializenow")

    const users = await db
      .collection("users")
      .find(
        { $or: [{ name: regex }, { username: regex }, { email: regex }] },
        {
          projection: {
            name: 1,
            username: 1,
            email: 1,
            avatar: 1,
            isVerified: 1,
            badgeType: 1,
          },
        }
      )
      .limit(10)
      .toArray()

    return NextResponse.json({
      users: users.map((u: any) => ({
        _id: String(u._id),
        name: u.name || "Usuário",
        username: u.username || "",
        email: u.email || "",
        avatar: u.avatar || "",
        isVerified: Boolean(u.isVerified),
        badgeType: u.badgeType || null,
      })),
    })
  } catch (error) {
    console.error("Admin user search error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
