import { createHmac, randomInt, timingSafeEqual } from "crypto"
import type { Db } from "mongodb"

// Verificação de e-mail por código (6 dígitos) para o registo pessoal.
// O código nunca é guardado em texto puro: apenas o HMAC-SHA256 com segredo
// do servidor. Coleções: register_verification_codes (1 doc por e-mail) e
// register_code_sends (log para limites por e-mail/IP).

export const CODE_TTL_MS = 10 * 60 * 1000 // 10 minutos
export const RESEND_COOLDOWN_MS = 60 * 1000 // reenviar só após 60s
export const MAX_ATTEMPTS = 5
export const MAX_SENDS_PER_EMAIL_PER_HOUR = 5
export const MAX_SENDS_PER_IP_PER_HOUR = 10
const HOUR_MS = 60 * 60 * 1000

function codeSecret(): string {
  return process.env.VERIFICATION_CODE_SECRET || process.env.JWT_SECRET || "dev-verification-secret"
}

export function hashVerificationCode(email: string, code: string): string {
  return createHmac("sha256", codeSecret()).update(`${email.toLowerCase().trim()}:${code}`).digest("hex")
}

export function verificationCodeMatches(email: string, code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashVerificationCode(email, code), "utf8")
  const expected = Buffer.from(String(expectedHash || ""), "utf8")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function generateVerificationCode(): string {
  return String(randomInt(100000, 1000000))
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return request.headers.get("x-real-ip") || "unknown"
}

export type IssueResult =
  | { ok: true }
  | { ok: false; status: number; error: string; retryAfterSeconds?: number }

// Emite (ou reemite) um código para o e-mail, aplicando cooldown e limites.
export async function issueVerificationCode(
  db: Db,
  email: string,
  ip: string,
): Promise<{ result: IssueResult; code: string | null }> {
  const cleanEmail = email.toLowerCase().trim()
  const now = new Date()
  const hourAgo = new Date(now.getTime() - HOUR_MS)
  const codes = db.collection("register_verification_codes")
  const sends = db.collection("register_code_sends")

  const existing = await codes.findOne({ email: cleanEmail })
  if (existing?.lastSentAt && now.getTime() - new Date(existing.lastSentAt).getTime() < RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil(
      (RESEND_COOLDOWN_MS - (now.getTime() - new Date(existing.lastSentAt).getTime())) / 1000,
    )
    return {
      result: {
        ok: false,
        status: 429,
        error: `Aguarde ${retryAfterSeconds}s para reenviar o código.`,
        retryAfterSeconds,
      },
      code: null,
    }
  }

  const [emailSends, ipSends] = await Promise.all([
    sends.countDocuments({ email: cleanEmail, createdAt: { $gt: hourAgo } }),
    ip !== "unknown" ? sends.countDocuments({ ip, createdAt: { $gt: hourAgo } }) : Promise.resolve(0),
  ])
  if (emailSends >= MAX_SENDS_PER_EMAIL_PER_HOUR) {
    return {
      result: { ok: false, status: 429, error: "Limite de envios atingido para este e-mail. Tente novamente dentro de uma hora." },
      code: null,
    }
  }
  if (ipSends >= MAX_SENDS_PER_IP_PER_HOUR) {
    return {
      result: { ok: false, status: 429, error: "Limite de envios atingido. Tente novamente mais tarde." },
      code: null,
    }
  }

  const code = generateVerificationCode()
  await codes.updateOne(
    { email: cleanEmail },
    {
      $set: {
        email: cleanEmail,
        codeHash: hashVerificationCode(cleanEmail, code),
        expiresAt: new Date(now.getTime() + CODE_TTL_MS),
        attempts: 0,
        lastSentAt: now,
        ip,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )
  await sends.insertOne({ email: cleanEmail, ip, createdAt: now })
  return { result: { ok: true }, code }
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; status: number; error: string }

// Valida o código submetido no registo. Em caso de sucesso consome o código
// (apaga o documento) para não poder ser reutilizado.
export async function verifyAndConsumeCode(db: Db, email: string, code: string): Promise<VerifyResult> {
  const cleanEmail = email.toLowerCase().trim()
  const codes = db.collection("register_verification_codes")
  const doc = await codes.findOne({ email: cleanEmail })

  if (!doc) {
    return { ok: false, status: 400, error: "Solicite o código de verificação enviado para o seu e-mail." }
  }
  if (new Date() > new Date(doc.expiresAt)) {
    await codes.deleteOne({ _id: doc._id })
    return { ok: false, status: 400, error: "Código expirado. Solicite um novo código." }
  }
  if ((doc.attempts ?? 0) >= MAX_ATTEMPTS) {
    return { ok: false, status: 429, error: "Demasiadas tentativas. Solicite um novo código." }
  }
  if (!verificationCodeMatches(cleanEmail, code.trim(), doc.codeHash)) {
    const attempts = (doc.attempts ?? 0) + 1
    await codes.updateOne({ _id: doc._id }, { $set: { attempts, updatedAt: new Date() } })
    const remaining = MAX_ATTEMPTS - attempts
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `Código de verificação inválido. Restam ${remaining} tentativa(s).`
          : "Código de verificação inválido. Demasiadas tentativas — solicite um novo código.",
    }
  }

  await codes.deleteOne({ _id: doc._id })
  return { ok: true }
}
