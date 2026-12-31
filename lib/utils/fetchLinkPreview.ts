// lib/utils/fetchLinkPreview.ts
// Extrai a preview Open Graph da primeira URL https:// de um texto.
// Silencioso por desenho: qualquer falha/timeout devolve null e o post
// é publicado na mesma sem card. URLs locais/privadas são bloqueadas
// (proteção SSRF) antes de qualquer fetch.

export interface LinkPreview {
  url: string
  hostname: string
  title: string
  description: string
  image: string | null
}

const BROWSER_UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36"

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === "localhost" || host.endsWith(".localhost")) return true
  if (host === "127.0.0.1" || host.startsWith("127.")) return true
  if (host === "0.0.0.0" || host === "::1") return true
  if (host.startsWith("192.168.")) return true
  if (host.startsWith("10.")) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true
  return false
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim()
}

function metaContent(html: string, wanted: string): string | null {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || []
  for (const tag of metaTags) {
    const keyMatch = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)
    if (!keyMatch || keyMatch[1].toLowerCase() !== wanted) continue
    const contentMatch = tag.match(/content\s*=\s*["']([^"']*)["']/i)
    if (contentMatch) return decodeEntities(contentMatch[1])
  }
  return null
}

export async function extractLinkPreview(text: string): Promise<LinkPreview | null> {
  const match = (text || "").match(/https:\/\/[^\s]+/)
  if (!match) return null

  let url: URL
  try {
    url = new URL(match[0].replace(/[).,!?;:'"]+$/, ""))
  } catch {
    return null
  }

  if (isPrivateOrLocalHost(url.hostname)) return null

  try {
    const res = await fetch(url.toString(), {
      headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(3000),
      redirect: "follow",
    })
    if (!res.ok) return null

    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("text/html")) return null

    const html = (await res.text()).slice(0, 200_000)

    const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)
    const title =
      metaContent(html, "og:title") ||
      (titleTag ? decodeEntities(titleTag[1]) : "") ||
      url.hostname
    const description = metaContent(html, "og:description") || metaContent(html, "description") || ""

    let image: string | null = metaContent(html, "og:image")
    if (image) {
      try {
        image = new URL(image, url).toString()
      } catch {
        image = null
      }
    }

    return {
      url: url.toString(),
      hostname: url.hostname.replace(/^www\./, ""),
      title: title.slice(0, 200),
      description: description.slice(0, 300),
      image,
    }
  } catch {
    return null
  }
}
