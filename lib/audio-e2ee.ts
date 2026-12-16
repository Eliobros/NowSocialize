// lib/audio-e2ee.ts - Voz E2EE em chats 1-para-1 (cliente apenas)
//
// Envio: chave efêmera AES-GCM-256 por áudio → cifra o Blob → o binário
// cifrado sobe ao storage; a chave vai embrulhada com a RSA pública do
// destinatário E com a do remetente (para o próprio ouvir depois).
// A chave privada nunca sai do IndexedDB deste aparelho.

import { EndToEndEncryption, PrivateKeyStorage } from "@/lib/encryption"

export interface AudioE2EEEnvelope {
  iv: string
  keyForRecipient: string
  keyForSender: string
  recipientId: string
  mime: string
}

export interface EncryptedAudio {
  cipherBlob: Blob
  envelope: AudioE2EEEnvelope
}

function getToken(): string | null {
  if (typeof window === "undefined") return null
  try {
    return localStorage.getItem("token")
  } catch {
    return null
  }
}

export function getUserIdFromToken(): string | null {
  try {
    const token = getToken()
    if (!token) return null
    const payload = JSON.parse(atob(token.split(".")[1]))
    return payload.userId ?? null
  } catch {
    return null
  }
}

async function getOwnPublicKey(): Promise<string | null> {
  const token = getToken()
  if (!token) return null
  try {
    const res = await fetch("/api/encryption-keys", {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    const data = await res.json()
    return data?.publicKey ?? null
  } catch {
    return null
  }
}

async function provisionOwnKeys(userId: string): Promise<string | null> {
  const token = getToken()
  if (!token) return null
  try {
    const keyPair = await EndToEndEncryption.generateKeyPair()
    await PrivateKeyStorage.savePrivateKey(userId, keyPair.privateKey)
    const res = await fetch("/api/encryption-keys", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: "store_keys", publicKey: keyPair.publicKey }),
    })
    if (!res.ok) return null
    return keyPair.publicKey
  } catch (err) {
    console.error("Audio E2EE: falha ao gerar chaves", err)
    return null
  }
}

// Garante chaves do remetente (gera automaticamente se for o 1º uso)
export async function ensureOwnKeys(): Promise<{ userId: string; publicKey: string } | null> {
  const userId = getUserIdFromToken()
  if (!userId) return null
  let publicKey = await getOwnPublicKey()
  if (!publicKey) {
    publicKey = await provisionOwnKeys(userId)
  }
  if (!publicKey) return null
  const hasPrivate = await PrivateKeyStorage.hasPrivateKey(userId).catch(() => false)
  if (!hasPrivate) {
    // Chave pública no servidor mas privada perdida (outro aparelho) → regenera o par
    publicKey = await provisionOwnKeys(userId)
  }
  if (!publicKey) return null
  return { userId, publicKey }
}

export async function getRecipientPublicKey(recipientId: string): Promise<string | null> {
  const token = getToken()
  if (!token) return null
  try {
    const res = await fetch("/api/encryption-keys", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: "get_public_key", recipientId }),
    })
    if (!res.ok) return null
    const data = await res.json()
    return data?.publicKey ?? null
  } catch {
    return null
  }
}

// Cifra o áudio com chave efêmera AES-GCM-256
export async function encryptAudio(
  audio: Blob,
  recipientPublicKey: string,
  senderPublicKey: string,
  recipientId: string
): Promise<EncryptedAudio> {
  const ephemeralKey = await EndToEndEncryption.generateConversationKey()
  const data = await audio.arrayBuffer()
  const { iv, ciphertext } = await EndToEndEncryption.encryptBinary(data, ephemeralKey)

  const [keyForRecipient, keyForSender] = await Promise.all([
    EndToEndEncryption.encryptConversationKey(ephemeralKey, recipientPublicKey),
    EndToEndEncryption.encryptConversationKey(ephemeralKey, senderPublicKey),
  ])

  return {
    cipherBlob: new Blob([ciphertext], { type: "application/octet-stream" }),
    envelope: {
      iv,
      keyForRecipient,
      keyForSender,
      recipientId,
      mime: (audio.type || "audio/webm").split(";")[0],
    },
  }
}

// Cache de URLs descriptografadas (memória): evita baixar/decifrar de novo
const decryptedUrlCache = new Map<string, string>()

export function getCachedAudioUrl(messageId: string): string | undefined {
  return decryptedUrlCache.get(messageId)
}

// Baixa o binário cifrado, descriptografa em memória e devolve Blob URL local
export async function decryptAudioMessage(
  messageId: string,
  audioUrl: string,
  envelope: AudioE2EEEnvelope,
  senderId: string
): Promise<string> {
  const cached = decryptedUrlCache.get(messageId)
  if (cached) return cached

  const userId = getUserIdFromToken()
  if (!userId) throw new Error("Sessão expirada")

  const privateKey = await PrivateKeyStorage.getPrivateKey(userId)
  if (!privateKey) {
    throw new Error("Chave privada ausente neste aparelho")
  }

  // Remetente usa a própria cópia; destinatário usa a dele
  const wrappedKey = senderId === userId ? envelope.keyForSender : envelope.keyForRecipient
  const ephemeralKey = await EndToEndEncryption.decryptConversationKey(wrappedKey, privateKey)

  const res = await fetch(audioUrl)
  if (!res.ok) throw new Error("Falha ao baixar o áudio")
  const ciphertext = await res.arrayBuffer()

  const plain = await EndToEndEncryption.decryptBinary(ciphertext, ephemeralKey, envelope.iv)
  const url = URL.createObjectURL(new Blob([plain], { type: envelope.mime || "audio/webm" }))
  decryptedUrlCache.set(messageId, url)
  return url
}
