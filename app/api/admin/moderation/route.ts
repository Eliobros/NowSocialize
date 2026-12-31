import { NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

// Lista os posts sinalizados pela moderação automática (flagged),
// ocultos do feed público até revisão manual neste painel.
export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const client = await clientPromise
    const db = client.db("socializenow")

    const posts = await db
      .collection("posts")
      .aggregate([
        { $match: { moderationStatus: "flagged" } },
        { $sort: { createdAt: -1 } },
        { $limit: 100 },
        {
          $lookup: {
            from: "users",
            localField: "authorId",
            foreignField: "_id",
            as: "author",
          },
        },
        { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            content: 1,
            image: 1,
            createdAt: 1,
            moderationStatus: 1,
            moderationReason: 1,
            moderationCategory: 1,
            moderationRiskScore: 1,
            moderatedAt: 1,
            "author._id": 1,
            "author.name": 1,
            "author.username": 1,
            "author.avatar": 1,
          },
        },
      ])
      .toArray()

    // Páginas sinalizadas pela IA (nome/descrição) aguardando revisão
    const flaggedPages = await db
      .collection("pages")
      .find({ moderationStatus: "flagged", isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()

    return NextResponse.json({
      pages: flaggedPages.map((p: any) => ({
        _id: String(p._id),
        name: p.name || "",
        description: p.description || "",
        category: p.category || "",
        customUrl: p.customUrl || null,
        avatar: p.avatar || null,
        coverImage: p.coverImage || null,
        moderationReason: p.moderationReason || "",
        createdAt: p.createdAt,
        ownerId: String(p.ownerId),
      })),
      posts: posts.map((p: any) => ({
        _id: String(p._id),
        content: p.content || "",
        image: p.image || null,
        createdAt: p.createdAt,
        moderationReason: p.moderationReason || "",
        moderationCategory: p.moderationCategory || "other",
        moderationRiskScore: typeof p.moderationRiskScore === "number" ? p.moderationRiskScore : 0,
        moderatedAt: p.moderatedAt || null,
        author: p.author?._id
          ? {
              _id: String(p.author._id),
              name: p.author.name || "Usuário",
              username: p.author.username || "",
              avatar: p.author.avatar || "",
            }
          : null,
      })),
    })
  } catch (error) {
    console.error("Get flagged posts error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
