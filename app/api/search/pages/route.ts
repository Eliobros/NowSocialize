import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"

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

// Páginas públicas na busca global (nome ou URL personalizada)
export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const query = (searchParams.get("q") || "").trim()
    if (query.length < 2) return NextResponse.json({ pages: [] })

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const regex = { $regex: escaped, $options: "i" }

    const client = await clientPromise
    const db = client.db("socializenow")

    const pages = await db
      .collection("pages")
      .find(
        {
          isDeleted: { $ne: true },
          isPublic: { $ne: false },
          // Páginas flagged são públicas de imediato; só rejected fica fora
          moderationStatus: { $nin: ["rejected"] },
          $or: [{ name: regex }, { customUrl: regex }],
        },
        {
          projection: {
            ownerId: 1,
            name: 1,
            description: 1,
            category: 1,
            customUrl: 1,
            avatar: 1,
            isVerified: 1,
            followers: 1,
          },
        }
      )
      .limit(10)
      .toArray()

    const viewerId = String(user.userId)
    return NextResponse.json({
      pages: pages.map((p: any) => ({
        _id: String(p._id),
        name: p.name || "",
        description: p.description || "",
        category: p.category || "",
        customUrl: p.customUrl || null,
        avatar: p.avatar || null,
        isVerified: Boolean(p.isVerified),
        followersCount: Array.isArray(p.followers) ? p.followers.length : 0,
        isFollowing: Array.isArray(p.followers)
          ? p.followers.some((f: any) => String(f) === viewerId)
          : false,
        isOwner: viewerId === String(p.ownerId || ""),
      })),
    })
  } catch (error) {
    console.error("Search pages error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
