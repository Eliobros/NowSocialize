// app/api/dashboard/route.ts
// Dashboard interno (mesma proteção de /api/admin). Todas as métricas são
// contadas das coleções reais — nenhum valor é estimado no cliente.
import { NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"
// @ts-ignore - módulo JS partilhado com o teste em tests/dashboard-stats.test.mjs
import { countLikes, countShares, deltaPct, engagementPerPost, fillDailySeries } from "@/lib/dashboard-stats.mjs"

const RANGES: Record<string, number | null> = {
  today: 1,
  "7d": 7,
  "30d": 30,
  all: null,
}

const DAY_MS = 24 * 60 * 60 * 1000

function toIso(value: unknown): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function userDto(user: any) {
  if (!user) return null
  return {
    _id: String(user._id),
    name: user.name || "Usuário",
    username: user.username || "",
    avatar: user.avatar || "",
    isVerified: Boolean(user.isVerified),
  }
}

// Converte campos de data guardados como Date ou string ISO para Date.
const asDateExpr = (field: string) => ({
  $cond: [
    { $eq: [{ $type: field }, "string"] },
    { $dateFromString: { date: field } },
    field,
  ],
})

async function countSince(collection: any, field: string, start: Date, end?: Date) {
  const match: Record<string, unknown> = { parsed: { $gte: start } }
  if (end) match.parsed = { $gte: start, $lt: end }
  const rows = await collection
    .aggregate([
      { $addFields: { parsed: asDateExpr(`$${field}`) } },
      { $match: match },
      { $count: "total" },
    ])
    .toArray()
  return rows[0]?.total || 0
}

async function dailyCounts(collection: any, start: Date) {
  const rows = await collection
    .aggregate([
      { $addFields: { parsed: asDateExpr("$createdAt") } },
      { $match: { parsed: { $gte: start } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$parsed" } },
          count: { $sum: 1 },
        },
      },
    ])
    .toArray()
  return rows.map((r: any) => ({ date: r._id, count: r.count }))
}

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  }

  try {
    const rangeKey = req.nextUrl.searchParams.get("range") || "30d"
    const rangeDays = rangeKey in RANGES ? RANGES[rangeKey] : 30
    const now = new Date()

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")
    const posts = db.collection("posts")
    const comments = db.collection("comments")
    const likes = db.collection("likes")

    const periodStart = rangeDays ? new Date(now.getTime() - rangeDays * DAY_MS) : null
    const prevStart = rangeDays ? new Date(now.getTime() - 2 * rangeDays * DAY_MS) : null
    const activeStart = new Date(now.getTime() - 7 * DAY_MS)
    const seriesStart = new Date(now)
    seriesStart.setUTCHours(0, 0, 0, 0)
    seriesStart.setUTCDate(seriesStart.getUTCDate() - 29)

    const [
      totalUsers,
      totalPosts,
      totalComments,
      totalLikes,
      totalMessages,
      totalConversations,
      totalGroups,
      totalReels,
      totalStories,
      onlineNow,
      openTickets,
      pendingVerifications,
      sharesAgg,
      activeRows,
      newUsers,
      newPosts,
      prevUsers,
      prevPosts,
      userSeriesRows,
      postSeriesRows,
      topAuthorsRaw,
      mostFollowedRaw,
      enrichedPosts,
    ] = await Promise.all([
      users.countDocuments(),
      posts.countDocuments(),
      comments.countDocuments(),
      likes.countDocuments(),
      db.collection("messages").countDocuments(),
      db.collection("conversations").countDocuments(),
      db.collection("groups").countDocuments(),
      db.collection("reels").countDocuments(),
      db.collection("stories").countDocuments(),
      users.countDocuments({ isOnline: true }),
      db.collection("supportTickets").countDocuments({ status: "open" }),
      db.collection("verifyRequests").countDocuments({ verificationStatus: "awaiting_team_review" }),
      posts
        .aggregate([
          {
            $group: {
              _id: null,
              total: {
                $sum: { $ifNull: ["$sharesCount", { $ifNull: ["$shares", 0] }] },
              },
            },
          },
        ])
        .toArray(),
      users
        .aggregate([
          { $addFields: { parsedSeen: asDateExpr("$lastSeen") } },
          { $match: { parsedSeen: { $gte: activeStart } } },
          { $count: "total" },
        ])
        .toArray(),
      periodStart ? countSince(users, "createdAt", periodStart) : users.countDocuments(),
      periodStart ? countSince(posts, "createdAt", periodStart) : posts.countDocuments(),
      periodStart && prevStart ? countSince(users, "createdAt", prevStart, periodStart) : 0,
      periodStart && prevStart ? countSince(posts, "createdAt", prevStart, periodStart) : 0,
      dailyCounts(users, seriesStart),
      dailyCounts(posts, seriesStart),
      posts
        .aggregate([
          { $match: { authorId: { $exists: true, $ne: null } } },
          { $group: { _id: "$authorId", postsCount: { $sum: 1 } } },
          { $sort: { postsCount: -1, _id: 1 } },
          { $limit: 5 },
          { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
          { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
          { $lookup: { from: "follows", localField: "_id", foreignField: "followingId", as: "_followers" } },
          {
            $project: {
              postsCount: 1,
              followersCount: { $size: "$_followers" },
              "user._id": 1,
              "user.name": 1,
              "user.username": 1,
              "user.avatar": 1,
              "user.isVerified": 1,
            },
          },
        ])
        .toArray(),
      db
        .collection("follows")
        .aggregate([
          { $group: { _id: "$followingId", followersCount: { $sum: 1 } } },
          { $sort: { followersCount: -1, _id: 1 } },
          { $limit: 5 },
          { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
          { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
          { $lookup: { from: "posts", localField: "_id", foreignField: "authorId", as: "_posts" } },
          {
            $project: {
              followersCount: 1,
              postsCount: { $size: "$_posts" },
              "user._id": 1,
              "user.name": 1,
              "user.username": 1,
              "user.avatar": 1,
              "user.isVerified": 1,
            },
          },
        ])
        .toArray(),
      posts
        .aggregate([
          { $lookup: { from: "likes", localField: "_id", foreignField: "postId", as: "_likeDocs" } },
          { $lookup: { from: "comments", localField: "_id", foreignField: "postId", as: "_commentDocs" } },
          { $lookup: { from: "users", localField: "authorId", foreignField: "_id", as: "_author" } },
          { $unwind: { path: "$_author", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              content: 1,
              image: 1,
              createdAt: 1,
              likes: 1,
              sharesCount: 1,
              shares: 1,
              likeDocsCount: { $size: "$_likeDocs" },
              commentsCount: { $size: "$_commentDocs" },
              "author._id": "$_author._id",
              "author.name": "$_author.name",
              "author.username": "$_author.username",
              "author.avatar": "$_author.avatar",
              "author.isVerified": "$_author.isVerified",
            },
          },
        ])
        .toArray(),
    ])

    const totalShares = sharesAgg[0]?.total || 0
    const interactions = totalLikes + totalComments + totalShares

    const postDtos = enrichedPosts.map((post: any) => {
      const likesCount = countLikes(post, post.likeDocsCount || 0)
      const sharesCount = countShares(post)
      const commentsCount = post.commentsCount || 0
      return {
        _id: String(post._id),
        content: (post.content || "").slice(0, 180),
        image: post.image || null,
        createdAt: toIso(post.createdAt),
        author: userDto(post.author),
        likesCount,
        commentsCount,
        sharesCount,
        engagement: likesCount + commentsCount + sharesCount,
      }
    })

    const byMetric = (key: "likesCount" | "commentsCount" | "sharesCount") =>
      [...postDtos]
        .sort((a, b) => b[key] - a[key] || b.engagement - a.engagement)
        .slice(0, 5)

    return NextResponse.json(
      {
        generatedAt: now.toISOString(),
        range: rangeKey in RANGES ? rangeKey : "30d",
        totals: {
          users: totalUsers,
          posts: totalPosts,
          comments: totalComments,
          likes: totalLikes,
          shares: totalShares,
          messages: totalMessages,
          conversations: totalConversations,
          groups: totalGroups,
          reels: totalReels,
          stories: totalStories,
          onlineNow,
          active7d: activeRows[0]?.total || 0,
          openTickets,
          pendingVerifications,
        },
        period: {
          newUsers,
          newPosts,
          prevNewUsers: prevUsers,
          prevNewPosts: prevPosts,
          usersDeltaPct: rangeDays ? deltaPct(newUsers, prevUsers) : null,
          postsDeltaPct: rangeDays ? deltaPct(newPosts, prevPosts) : null,
        },
        engagement: {
          interactions,
          perPost: engagementPerPost(interactions, totalPosts),
        },
        series: fillDailySeries(userSeriesRows, postSeriesRows, 30, now),
        rankings: {
          topAuthors: topAuthorsRaw.map((row: any) => ({
            user: userDto(row.user),
            postsCount: row.postsCount || 0,
            followersCount: row.followersCount || 0,
          })),
          mostFollowed: mostFollowedRaw.map((row: any) => ({
            user: userDto(row.user),
            followersCount: row.followersCount || 0,
            postsCount: row.postsCount || 0,
          })),
          mostLiked: byMetric("likesCount"),
          mostCommented: byMetric("commentsCount"),
          mostShared: byMetric("sharesCount"),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (err) {
    console.error("Erro no dashboard:", err)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
