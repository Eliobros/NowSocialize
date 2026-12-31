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

// Seguir / deixar de seguir uma página (toggle atômico):
// $addToSet/$pull na mesma operação e followersCount recalculado
// a partir do tamanho real do array.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ pageId: string }> }
) {
  try {
    const user = verifyToken(request)
    if (!user) return NextResponse.json({ error: "Token inválido" }, { status: 401 })

    const { pageId } = await params
    if (!ObjectId.isValid(pageId)) {
      return NextResponse.json({ error: "ID da página inválido" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const pages = db.collection("pages")
    const pageObjectId = new ObjectId(pageId)
    const userId = new ObjectId(user.userId)

    const page = await pages.findOne({ _id: pageObjectId, isDeleted: { $ne: true } })
    if (!page) {
      return NextResponse.json({ error: "Página não encontrada" }, { status: 404 })
    }
    if (String(page.ownerId) === String(user.userId)) {
      return NextResponse.json({ error: "Não podes seguir a tua própria página" }, { status: 400 })
    }

    const alreadyFollowing = (page.followers || []).some(
      (f: any) => String(f) === String(user.userId)
    )

    await pages.updateOne(
      { _id: pageObjectId },
      (alreadyFollowing
        ? { $pull: { followers: userId } }
        : { $addToSet: { followers: userId } }) as any
    )
    // Recalcular o contador a partir do array (fonte de verdade)
    await pages.updateOne({ _id: pageObjectId }, [
      { $set: { followersCount: { $size: { $ifNull: ["$followers", []] } } } },
    ])

    const updated = await pages.findOne(
      { _id: pageObjectId },
      { projection: { followers: 1, followersCount: 1 } }
    )
    const followersCount = Array.isArray(updated?.followers)
      ? updated.followers.length
      : updated?.followersCount || 0

    return NextResponse.json({
      following: !alreadyFollowing,
      followersCount,
    })
  } catch (error) {
    console.error("Follow page error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
