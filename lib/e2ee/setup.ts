// lib/e2ee/setup.ts - Ativação/restauração das conversas privadas (cliente)
// Bundle guardado local e no backup cifrado do servidor:
//   { encPrivate, signPrivate } (chaves privadas RSA + ECDSA em base64)

import { EndToEndEncryption, PrivateKeyStorage } from "@/lib/encryption"
import {
  generateSigningKeyPair,
  generateRecoveryPhrase,
  normalizePhrase,
  unwrapWithSecret,
  wrapWithSecret,
  type WrappedBlob,
} from "@/lib/e2ee/core"

export interface KeyBundle {
  encPrivate: string
  signPrivate: string
}

const SIGN_KEY_SUFFIX = ":sign"

function token(): string | null {
  try {
    return localStorage.getItem("token")
  } catch {
    return null
  }
}

export function currentUserId(): string | null {
  const t = token()
  if (!t) return null
  try {
    return JSON.parse(atob(t.split(".")[1])).userId ?? null
  } catch {
    return null
  }
}

async function apiPost(body: Record<string, unknown>) {
  const t = token()
  const res = await fetch("/api/encryption-keys", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
    body: JSON.stringify(body),
  })
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) }
}

export interface E2EEState {
  ready: boolean // chaves locais presentes neste aparelho
  hasServerKeys: boolean
  hasBackup: boolean
}

export async function getE2EEState(): Promise<E2EEState> {
  const userId = currentUserId()
  if (!userId) return { ready: false, hasServerKeys: false, hasBackup: false }
  const local = await PrivateKeyStorage.hasPrivateKey(userId).catch(() => false)
  try {
    const t = token()
    const res = await fetch("/api/encryption-keys", { headers: { Authorization: `Bearer ${t}` } })
    if (!res.ok) return { ready: local, hasServerKeys: false, hasBackup: false }
    const data = await res.json()
    return { ready: local, hasServerKeys: Boolean(data.hasKeys), hasBackup: Boolean(data.hasBackup) }
  } catch {
    return { ready: local, hasServerKeys: false, hasBackup: false }
  }
}

async function saveBundleLocally(userId: string, bundle: KeyBundle) {
  await PrivateKeyStorage.savePrivateKey(userId, bundle.encPrivate)
  await PrivateKeyStorage.savePrivateKey(userId + SIGN_KEY_SUFFIX, bundle.signPrivate)
}

export async function getOwnPublicKey(): Promise<string | null> {
  try {
    const t = token()
    const res = await fetch("/api/encryption-keys", { headers: { Authorization: `Bearer ${t}` } })
    if (!res.ok) return null
    const data = await res.json()
    return data?.publicKey ?? null
  } catch {
    return null
  }
}

export async function getContactKeys(
  recipientId: string
): Promise<{ publicKey: string; signPublicKey: string | null } | null> {
  const res = await apiPost({ action: "get_public_key", recipientId })
  if (!res.ok || !res.data?.publicKey) return null
  return { publicKey: res.data.publicKey, signPublicKey: res.data.signPublicKey ?? null }
}

export async function getLocalBundle(): Promise<KeyBundle | null> {
  const userId = currentUserId()
  if (!userId) return null
  const encPrivate = await PrivateKeyStorage.getPrivateKey(userId).catch(() => null)
  if (!encPrivate) return null
  const signPrivate = await PrivateKeyStorage.getPrivateKey(userId + SIGN_KEY_SUFFIX).catch(() => null)
  return { encPrivate, signPrivate: signPrivate || "" }
}

/**
 * Ativa as conversas privadas neste aparelho:
 * gera (ou reutiliza) os pares de chaves, publica as públicas, e guarda
 * o backup cifrado com o PIN escolhido + uma frase nova de 12 palavras.
 * Devolve a frase UMA vez para o utilizador guardar.
 */
export async function createE2EEWithPin(pin: string): Promise<{ phrase: string }> {
  const userId = currentUserId()
  if (!userId) throw new Error("Sessão expirada")

  let bundle = await getLocalBundle()
  let encPublic: string | null = null
  let signPublic: string | null = null

  if (!bundle?.encPrivate || !bundle?.signPrivate) {
    const rsa = await EndToEndEncryption.generateKeyPair()
    const ecdsa = await generateSigningKeyPair()
    bundle = { encPrivate: rsa.privateKey, signPrivate: ecdsa.privateKey }
    encPublic = rsa.publicKey
    signPublic = ecdsa.publicKey
    await saveBundleLocally(userId, bundle)
  }

  if (encPublic && signPublic) {
    const res = await apiPost({ action: "store_keys", publicKey: encPublic, signPublicKey: signPublic })
    if (!res.ok) throw new Error("Falha ao publicar as chaves")
  }

  const payload = JSON.stringify(bundle)
  const phrase = generateRecoveryPhrase()
  const [pinBackup, phraseBackup] = await Promise.all([
    wrapWithSecret(payload, pin),
    wrapWithSecret(payload, normalizePhrase(phrase)),
  ])
  const backup = await apiPost({ action: "store_backup", pinBackup, phraseBackup })
  if (!backup.ok) throw new Error("Falha ao guardar o backup cifrado")

  return { phrase }
}

async function restoreFromBlob(blob: WrappedBlob, secret: string): Promise<void> {
  const userId = currentUserId()
  if (!userId) throw new Error("Sessão expirada")
  const payload = await unwrapWithSecret(blob, secret) // lança se errado
  const bundle = JSON.parse(payload) as KeyBundle
  if (!bundle.encPrivate) throw new Error("Backup inválido")
  await saveBundleLocally(userId, bundle)
}

export async function restoreWithPin(pin: string): Promise<void> {
  const res = await apiPost({ action: "get_backup" })
  if (!res.ok || !res.data?.pinBackup) throw new Error("Sem backup com PIN nesta conta")
  await restoreFromBlob(res.data.pinBackup as WrappedBlob, pin)
}

export async function restoreWithPhrase(phrase: string): Promise<void> {
  const res = await apiPost({ action: "get_backup" })
  if (!res.ok || !res.data?.phraseBackup) throw new Error("Sem backup com frase nesta conta")
  await restoreFromBlob(res.data.phraseBackup as WrappedBlob, normalizePhrase(phrase))
}
