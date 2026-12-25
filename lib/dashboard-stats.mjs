// lib/dashboard-stats.mjs - Regras puras de contagem do dashboard.
// Fonte da verdade: likes/comentários/follows vivem nas suas coleções;
// os contadores desnormalizados nos posts são só fallback de documentos antigos.

export function countLikes(post, likeDocsCount = 0) {
  const fromDocs = Number.isFinite(likeDocsCount) ? likeDocsCount : 0
  if (!post || typeof post !== "object") return fromDocs
  const field = post.likes
  const fromField =
    typeof field === "number" && Number.isFinite(field)
      ? field
      : Array.isArray(field)
        ? field.length
        : 0
  return Math.max(fromDocs, fromField)
}

export function countShares(post) {
  if (!post || typeof post !== "object") return 0
  if (typeof post.sharesCount === "number" && Number.isFinite(post.sharesCount)) {
    return post.sharesCount
  }
  if (typeof post.shares === "number" && Number.isFinite(post.shares)) {
    return post.shares
  }
  return 0
}

// Expressão Mongo para campos de data guardados como Date ou string ISO.
// Usa $convert (não $dateFromString): aceita Date/string/número e devolve
// null em valor inválido ou ausente, em vez de rebentar a agregação.
export function mongoDateExpr(field) {
  return { $convert: { input: field, to: "date", onError: null, onNull: null } }
}

export function deltaPct(current, previous) {
  const cur = Number(current) || 0
  const prev = Number(previous) || 0
  if (prev === 0) return cur === 0 ? 0 : null
  return Math.round(((cur - prev) / prev) * 1000) / 10
}

export function engagementPerPost(totalInteractions, totalPosts) {
  const posts = Number(totalPosts) || 0
  if (posts === 0) return 0
  return Math.round(((Number(totalInteractions) || 0) / posts) * 10) / 10
}

export function fillDailySeries(userRows = [], postRows = [], days = 30, end = new Date()) {
  const usersByDate = new Map(userRows.map((r) => [r.date, Number(r.count) || 0]))
  const postsByDate = new Map(postRows.map((r) => [r.date, Number(r.count) || 0]))
  const series = []
  const cursor = new Date(end)
  cursor.setUTCHours(0, 0, 0, 0)
  cursor.setUTCDate(cursor.getUTCDate() - (days - 1))
  for (let i = 0; i < days; i++) {
    const date = cursor.toISOString().slice(0, 10)
    series.push({ date, users: usersByDate.get(date) || 0, posts: postsByDate.get(date) || 0 })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return series
}
