// lib/e2ee/core.ts - Núcleo cripto das conversas privadas 1:1 (WebCrypto)
// Funciona no browser e em Node (testes): usa globalThis.crypto.
//
// Modelo:
// - Cada utilizador tem RSA-OAEP (cifrar chaves) + ECDSA P-256 (assinar).
// - A chave privada NUNCA vai ao servidor em claro: vai cifrada com uma
//   chave derivada do PIN (PBKDF2) e outra cópia derivada da frase de
//   recuperação de 12 palavras. O servidor guarda só esses blobs.
// - PIN errado ou frase errada = AES-GCM falha a autenticidade → erro.

const PBKDF2_ITERATIONS = 310_000

function subtle(): SubtleCrypto {
  const c = globalThis.crypto
  if (!c?.subtle) throw new Error("WebCrypto indisponível neste ambiente")
  return c.subtle
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// ============================================
// Frase de recuperação: 12 palavras = 12 bytes (96 bits)
// ============================================

export const RECOVERY_WORDS: string[] = (
  "sol lua mar rio luz paz flor casa livro porta janela mesa cadeira escola rua praca ponte campo verde azul branco preto vermelho amarelo " +
  "amigo familia mae pai irmao filho tempo dia noite manha tarde agua fogo terra vento chuva neve verao inverno folha pedra areia praia ilha " +
  "vale monte lago fonte estrela nuvem ceu horizonte barco trem carro bicicleta trilha mapa chave carta caneta papel tinta letra palavra frase " +
  "numero musica danca festa jogo bola time gol vitoria sonho ideia plano trabalho estudo aula professor aluno turma prova nota pergunta resposta " +
  "verdade mentira silencio voz olhar sorriso abraço beijo coracao alma corpo mente força coragem medo alegria tristeza esperança fe amor vida " +
  "morte nascimento ceia comida pao arroz feijao peixe carne fruta leite cafe cha doce sal fome sede sono descanso cama roupa sapato chapeu " +
  "bolso dinheiro loja mercado feira preco compra venda ouro prata ferro madeira vidro plastico linho tecido corda rede " +
  "gato cao passaro peixe-gato cavalo vaca porco galinha pato ovelha cabra leao tigre elefante macaco raposa lobo urso veado coelho rato cobra " +
  "abelha formiga borboleta mosca aranha minhoca caracol sapo tartaruga tubarao baleia golfinho polvo camarao siri lagosta atum sardinha bacalhau salmao " +
  "arroz-doce milho trigo aveia cevada soja amendoim castanha noz avelã coco banana maca pera uva laranja limao manga ananas morango cereja pessego " +
  "melancia melao kiwi papaia goiaba maracuja tamara figos ameixa damasco batata cebola alho tomate cenoura abobora beringela couve alface pepino pimento " +
  "gengibre canela cravo louro salsa coentro manjericao hortela alecrim tomilho oregano pimenta-do-reino chocolate mel acucar oleo vinagre"
).split(/\s+/).filter(Boolean)

export function generateRecoveryPhrase(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => RECOVERY_WORDS[b]).join(" ")
}

export function normalizePhrase(phrase: string): string {
  return phrase.trim().toLowerCase().split(/\s+/).join(" ")
}

export function isValidRecoveryPhrase(phrase: string): boolean {
  const words = normalizePhrase(phrase).split(" ").filter(Boolean)
  return words.length === 12 && words.every((w) => RECOVERY_WORDS.includes(w))
}

// ============================================
// Wrap/unwrap da chave privada (PIN ou frase)
// ============================================

export interface WrappedBlob {
  salt: string // base64
  data: string // base64: IV(12) + ciphertext AES-GCM
}

async function deriveWrapKey(secret: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, [
    "deriveKey",
  ])
  return subtle().deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

export async function wrapWithSecret(payload: string, secret: string): Promise<WrappedBlob> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const key = await deriveWrapKey(secret, salt)
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const cipher = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(payload)
  )
  const combined = new Uint8Array(iv.length + cipher.byteLength)
  combined.set(iv)
  combined.set(new Uint8Array(cipher), iv.length)
  return { salt: bytesToBase64(salt), data: bytesToBase64(combined) }
}

export async function unwrapWithSecret(blob: WrappedBlob, secret: string): Promise<string> {
  const salt = base64ToBytes(blob.salt)
  const key = await deriveWrapKey(secret, salt)
  const combined = base64ToBytes(blob.data)
  const iv = combined.slice(0, 12)
  const cipher = combined.slice(12)
  const plain = await subtle().decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    cipher as BufferSource
  )
  return new TextDecoder().decode(plain)
}

// ============================================
// Assinaturas (ECDSA P-256) para denúncias verificáveis
// ============================================

export async function generateSigningKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await subtle().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])
  const pub = await subtle().exportKey("spki", pair.publicKey)
  const priv = await subtle().exportKey("pkcs8", pair.privateKey)
  return {
    publicKey: bytesToBase64(new Uint8Array(pub)),
    privateKey: bytesToBase64(new Uint8Array(priv)),
  }
}

export function reportContext(conversationId: string, senderId: string, plaintext: string): string {
  return `${conversationId}|${senderId}|${plaintext}`
}

export async function signText(privateKeyB64: string, text: string): Promise<string> {
  const key = await subtle().importKey(
    "pkcs8",
    base64ToBytes(privateKeyB64) as BufferSource,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  )
  const sig = await subtle().sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(text)
  )
  return bytesToBase64(new Uint8Array(sig))
}

export async function verifyText(
  publicKeyB64: string,
  text: string,
  signatureB64: string
): Promise<boolean> {
  try {
    const key = await subtle().importKey(
      "spki",
      base64ToBytes(publicKeyB64) as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    )
    return await subtle().verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      base64ToBytes(signatureB64) as BufferSource,
      new TextEncoder().encode(text)
    )
  } catch {
    return false
  }
}
