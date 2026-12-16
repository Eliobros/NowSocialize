// lib/session-client.ts - Restauração de sessão no cliente (PWA)

// Tenta recuperar o token via cookie persistente quando o localStorage
// foi limpo (reabertura do PWA empacotado). Devolve o token ou null.
export async function restoreSession(): Promise<string | null> {
  if (typeof window === "undefined") return null
  try {
    const res = await fetch("/api/auth/session", { credentials: "same-origin" })
    if (!res.ok) return null
    const data = await res.json()
    if (data?.authenticated && data?.token) {
      try {
        localStorage.setItem("token", data.token)
      } catch {}
      return data.token as string
    }
    return null
  } catch {
    return null
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null
  try {
    return localStorage.getItem("token")
  } catch {
    return null
  }
}
