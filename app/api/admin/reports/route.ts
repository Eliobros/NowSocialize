import { NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const client = await clientPromise
    const db = client.db("socializenow")

    const reports = await db
      .collection("reports")
      .aggregate([
        { $match: { type: { $in: ["post", "conversation", "page"] } } },
        { $sort: { createdAt: -1 } },
        { $limit: 100 },
        {
          $lookup: {
            from: "posts",
            localField: "postId",
            foreignField: "_id",
            as: "post",
          },
        },
        { $unwind: { path: "$post", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "users",
            localField: "reportedUser",
            foreignField: "_id",
            as: "author",
          },
        },
        { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "users",
            localField: "reporter",
            foreignField: "_id",
            as: "reporterUser",
          },
        },
        { $unwind: { path: "$reporterUser", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "pages",
            localField: "pageId",
            foreignField: "_id",
            as: "page",
          },
        },
        { $unwind: { path: "$page", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            reason: 1,
            subreason: 1,
            details: 1,
            status: 1,
            createdAt: 1,
            type: 1,
            messages: 1,
            "post._id": 1,
            "post.content": 1,
            "post.image": 1,
            "post.createdAt": 1,
            "post.moderationStatus": 1,
            "post.moderationReason": 1,
            "post.moderationCategory": 1,
            "post.moderationRiskScore": 1,
            "author._id": 1,
            "author.name": 1,
            "author.username": 1,
            "author.avatar": 1,
            "page._id": 1,
            "page.name": 1,
            "page.customUrl": 1,
            "page.avatar": 1,
            "page.category": 1,
            "reporterUser._id": 1,
            "reporterUser.name": 1,
            "reporterUser.username": 1,
          },
        },
      ])
      .toArray()

    // Contador real de pendentes (não limitado à página de 100 itens)
    const pendingCount = await db.collection("reports").countDocuments({
      type: { $in: ["post", "conversation", "page"] },
      $or: [{ status: "pending" }, { status: { $exists: false } }],
    })

    return NextResponse.json({
      pendingCount,
      reports: reports.map((r: any) => ({
        _id: String(r._id),
        type: r.type || "post",
        conversationMessages: Array.isArray(r.messages) ? r.messages : null,
        reason: r.reason,
        subreason: r.subreason || "",
        details: r.details || "",
        status: r.status || "pending",
        createdAt: r.createdAt,
        post: r.post?._id
          ? {
              _id: String(r.post._id),
              content: r.post.content || "",
              image: r.post.image || null,
              createdAt: r.post.createdAt,
              // Parecer da moderação automática sobre este post, quando existir
              moderation:
                r.post.moderationStatus || r.post.moderationReason
                  ? {
                      status: r.post.moderationStatus || "approved",
                      reason: r.post.moderationReason || "",
                      category: r.post.moderationCategory || "other",
                      riskScore:
                        typeof r.post.moderationRiskScore === "number"
                          ? r.post.moderationRiskScore
                          : 0,
                    }
                  : null,
            }
          : null,
        author: r.author?._id
          ? {
              _id: String(r.author._id),
              name: r.author.name || "Usuário",
              username: r.author.username || "",
              avatar: r.author.avatar || "",
            }
          : null,
        page: r.page?._id
          ? {
              _id: String(r.page._id),
              name: r.page.name || "",
              customUrl: r.page.customUrl || null,
              avatar: r.page.avatar || null,
              category: r.page.category || "",
            }
          : null,
        // Denúncias de página: identidade do denunciante estritamente
        // confidencial — nunca sai nesta resposta
        reporter: r.type === "page"
          ? null
          : r.reporterUser?._id
          ? {
              _id: String(r.reporterUser._id),
              name: r.reporterUser.name || "Usuário",
              username: r.reporterUser.username || "",
            }
          : null,
      })),
    })
  } catch (error) {
    console.error("Get reports error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
