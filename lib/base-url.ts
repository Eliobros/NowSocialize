// lib/base-url.ts - URL base pública da app, dinâmica por pedido
// Preferência: header origin → x-forwarded-proto + host → env → produção.

const FALLBACK_BASE_URL = "https://socializenow-rho.vercel.app"

export function getBaseUrlFromHeaders(headers: Headers): string {
  const origin = headers.get("origin")
  if (origin && /^https?:\/\//.test(origin)) return origin.replace(/\/$/, "")

  const host = headers.get("x-forwarded-host") || headers.get("host")
  if (host) {
    const proto = headers.get("x-forwarded-proto") || "https"
    return `${proto}://${host}`
  }

  return (process.env.NEXT_PUBLIC_APP_URL || FALLBACK_BASE_URL).replace(/\/$/, "")
}
