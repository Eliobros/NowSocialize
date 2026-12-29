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
        { $match: { type: "post" } },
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
          $project: {
            reason: 1,
            subreason: 1,
            details: 1,
            status: 1,
            createdAt: 1,
            "post._id": 1,
            "post.content": 1,
            "post.image": 1,
            "post.createdAt": 1,
            "author._id": 1,
            "author.name": 1,
            "author.username": 1,
            "author.avatar": 1,
            "reporterUser._id": 1,
            "reporterUser.name": 1,
            "reporterUser.username": 1,
          },
        },
      ])
      .toArray()

    return NextResponse.json({
      reports: reports.map((r: any) => ({
        _id: String(r._id),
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
        reporter: r.reporterUser?._id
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
