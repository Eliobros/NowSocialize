// lib/e2ee/fingerprint.ts - "Código de segurança" de um contacto
// Impressão digital das chaves públicas (RSA + ECDSA) do contacto.
// Cada aparelho fixa (pin) a primeira que vê (TOFU — trust on first
// use); se mudar, o chat avisa: "O código de segurança de X mudou".

export interface ContactFingerprint {
  hash: string // hex SHA-256
  code: string // grupos legíveis para comparação manual
}

export async function computeContactFingerprint(
  publicKey: string,
  signPublicKey: string
): Promise<ContactFingerprint> {
  const data = new TextEncoder().encode(`${publicKey}.${signPublicKey || ""}`)
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data)
  const bytes = new Uint8Array(digest)
  const hash = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  // Código numérico estilo WhatsApp: 12 grupos de 5 dígitos derivados do hash
  const groups: string[] = []
  for (let i = 0; i < 12; i++) {
    const chunk = (bytes[i * 2] << 8) | bytes[i * 2 + 1]
    groups.push(String(chunk % 100000).padStart(5, "0"))
  }
  return { hash, code: groups.join(" ") }
}

function storageKey(ownerId: string, contactId: string, suffix: string): string {
  return `e2ee-${suffix}-${ownerId}-${contactId}`
}

export function getPinnedFingerprint(ownerId: string, contactId: string): string | null {
  try {
    return localStorage.getItem(storageKey(ownerId, contactId, "fp"))
  } catch {
    return null
  }
}

export function pinFingerprint(ownerId: string, contactId: string, hash: string): void {
  try {
    localStorage.setItem(storageKey(ownerId, contactId, "fp"), hash)
  } catch {
    // armazenamento indisponível: sem pin, sem aviso (degrada em silêncio)
  }
}

export function hasSeenNotice(ownerId: string, contactId: string, hash: string): boolean {
  try {
    return localStorage.getItem(storageKey(ownerId, contactId, `seen-${hash}`)) === "1"
  } catch {
    return false
  }
}

export function markNoticeSeen(ownerId: string, contactId: string, hash: string): void {
  try {
    localStorage.setItem(storageKey(ownerId, contactId, `seen-${hash}`), "1")
  } catch {
    // ignora
  }
}
