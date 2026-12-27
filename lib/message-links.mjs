// lib/message-links.mjs - Deteção pura de URLs em mensagens de chat.
// Segmentos: { type: "text", value } | { type: "link", value, href } |
//             { type: "post", value, href, postId }

const AUTO_SHARE_RE = /Confira este post no SocializeNow:?\s*/gi
const URL_RE = /https?:\/\/[^\s<>"']+|\/post\/[A-Za-z0-9_-]+/g
const TRAILING_PUNCT_RE = /[).,;:!?]+$/

function postIdFromPath(path) {
  const match = path.match(/\/post\/([A-Za-z0-9_-]+)/)
  return match ? match[1] : null
}

export function parseMessageSegments(input) {
  const cleaned = String(input || "").replace(AUTO_SHARE_RE, "")
  if (!cleaned) return []

  const segments = []
  let lastIndex = 0

  for (const match of cleaned.matchAll(URL_RE)) {
    const raw = match[0]
    const value = raw.replace(TRAILING_PUNCT_RE, "")
    const trailing = raw.slice(value.length)
    const start = match.index

    if (start > lastIndex) {
      segments.push({ type: "text", value: cleaned.slice(lastIndex, start) })
    }

    let postId = null
    if (value.startsWith("/post/")) {
      postId = postIdFromPath(value)
    } else {
      try {
        postId = postIdFromPath(new URL(value).pathname)
      } catch {
        postId = null
      }
    }

    if (postId) {
      segments.push({ type: "post", value, href: `/post/${postId}`, postId })
    } else {
      segments.push({ type: "link", value, href: value })
    }

    if (trailing) segments.push({ type: "text", value: trailing })
    lastIndex = start + raw.length
  }

  if (lastIndex < cleaned.length) {
    segments.push({ type: "text", value: cleaned.slice(lastIndex) })
  }

  // Remove segmentos de texto vazios ou só com espaços quando acompanham um card,
  // para a mensagem partilhada não mostrar restos do texto automático.
  const hasPost = segments.some((s) => s.type === "post")
  return segments.filter((s) => {
    if (s.type !== "text") return true
    if (!hasPost) return s.value.length > 0
    return s.value.trim().length > 0
  })
}
