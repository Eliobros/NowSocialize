// lib/e2ee/text.ts - Texto E2EE 1:1 (espelha o padrão do áudio em
// lib/audio-e2ee.ts): chave efémera AES-GCM por mensagem, embrulhada
// com a RSA pública do destinatário e do remetente. O payload cifrado
// é JSON { o: original, t: traduzido } — a tradução é feita no aparelho
// de quem envia ANTES de cifrar; o servidor nunca vê texto.

import { EndToEndEncryption, PrivateKeyStorage } from "@/lib/encryption"
import { getLocalBundle, currentUserId } from "@/lib/e2ee/setup"
import { reportContext, signText } from "@/lib/e2ee/core"

export interface E2EETextEnvelope {
  ciphertext: string
  keyForRecipient: string
  keyForSender: string
  recipientId: string
  signature: string
}

export interface TextPayload {
  o: string
  t: string
}

export function encodeTextPayload(original: string, translated: string): string {
  return JSON.stringify({ o: original, t: translated || original })
}

export function decodeTextPayload(raw: string): TextPayload {
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed?.o === "string") return { o: parsed.o, t: parsed.t || parsed.o }
  } catch {
    // payload antigo (texto simples cifrado)
  }
  return { o: raw, t: raw }
}

export async function encryptTextMessage(
  payloadJson: string,
  conversationId: string,
  recipientId: string,
  recipientPublicKey: string,
  senderPublicKey: string
): Promise<E2EETextEnvelope> {
  const bundle = await getLocalBundle()
  if (!bundle?.signPrivate) throw new Error("Chaves de assinatura ausentes neste aparelho")
  const senderId = currentUserId()
  if (!senderId) throw new Error("Sessão expirada")

  const ephemeralKey = await EndToEndEncryption.generateConversationKey()
  const ciphertext = await EndToEndEncryption.encryptMessage(payloadJson, ephemeralKey)
  const [keyForRecipient, keyForSender] = await Promise.all([
    EndToEndEncryption.encryptConversationKey(ephemeralKey, recipientPublicKey),
    EndToEndEncryption.encryptConversationKey(ephemeralKey, senderPublicKey),
  ])
  const signature = await signText(
    bundle.signPrivate,
    reportContext(conversationId, senderId, payloadJson)
  )

  return { ciphertext, keyForRecipient, keyForSender, recipientId, signature }
}

export async function decryptTextMessage(input: {
  ciphertext: string
  keyForRecipient: string
  keyForSender: string
  senderId: string
}): Promise<TextPayload> {
  const userId = currentUserId()
  if (!userId) throw new Error("Sessão expirada")
  const encPrivate = await PrivateKeyStorage.getPrivateKey(userId)
  if (!encPrivate) throw new Error("Chave privada ausente neste aparelho")

  const wrapped = input.senderId === userId ? input.keyForSender : input.keyForRecipient
  const ephemeralKey = await EndToEndEncryption.decryptConversationKey(wrapped, encPrivate)
  const raw = await EndToEndEncryption.decryptMessage(input.ciphertext, ephemeralKey)
  return decodeTextPayload(raw)
}

// Tradução no cliente (proxy sem estado /api/translate): devolve o
// original em qualquer falha — cifrar nunca pode bloquear por isto.
export async function translateOnClient(text: string, targetLang: string): Promise<string> {
  if (!text.trim() || !targetLang) return text
  try {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, target: targetLang }),
    })
    if (!res.ok) return text
    const data = await res.json().catch(() => null)
    return data?.translatedText || text
  } catch {
    return text
  }
}
