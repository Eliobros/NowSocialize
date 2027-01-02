import { type Db, ObjectId } from "mongodb"
import {
  CODE_TTL_MS,
  MAX_ATTEMPTS,
  RESEND_COOLDOWN_MS,
  generateVerificationCode,
  hashVerificationCode,
  verificationCodeMatches,
  type IssueResult,
  type VerifyResult,
} from "@/lib/email-verification"

// Códigos para alterar o e-mail da conta. Coleções próprias (separadas do
// registo): profile_email_codes (1 doc por utilizador) e profile_email_sends
// (log para limites por utilizador/IP).

const MAX_SENDS_PER_USER_PER_HOUR = 5
const MAX_SENDS_PER_IP_PER_HOUR = 10
const HOUR_MS = 60 * 60 * 1000

export async function issueEmailChangeCode(
  db: Db,
  userId: ObjectId,
  newEmail: string,
  ip: string,
): Promise<{ result: IssueResult; code: string | null }> {
  const cleanEmail = newEmail.toLowerCase().trim()
  const now = new Date()
  const hourAgo = new Date(now.getTime() - HOUR_MS)
  const codes = db.collection("profile_email_codes")
  const sends = db.collection("profile_email_sends")

  const existing = await codes.findOne({ _id: userId as any })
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

  const [userSends, ipSends] = await Promise.all([
    sends.countDocuments({ userId, createdAt: { $gt: hourAgo } }),
    ip !== "unknown" ? sends.countDocuments({ ip, createdAt: { $gt: hourAgo } }) : Promise.resolve(0),
  ])
  if (userSends >= MAX_SENDS_PER_USER_PER_HOUR) {
    return {
      result: { ok: false, status: 429, error: "Limite de envios atingido. Tente novamente dentro de uma hora." },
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
    { _id: userId as any },
    {
      $set: {
        userId,
        newEmail: cleanEmail,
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
  await sends.insertOne({ userId, newEmail: cleanEmail, ip, createdAt: now })
  return { result: { ok: true }, code }
}

/** Valida o código para o novo e-mail. Em caso de sucesso apaga o código. */
export async function verifyAndConsumeEmailChangeCode(
  db: Db,
  userId: ObjectId,
  newEmail: string,
  code: string,
): Promise<VerifyResult> {
  const cleanEmail = newEmail.toLowerCase().trim()
  const codes = db.collection("profile_email_codes")
  const doc = await codes.findOne({ _id: userId as any })

  if (!doc || doc.newEmail !== cleanEmail) {
    return { ok: false, status: 400, error: "Solicite um código de verificação para este novo e-mail." }
  }
  if (new Date() > new Date(doc.expiresAt)) {
    await codes.deleteOne({ _id: doc._id })
    return { ok: false, status: 400, error: "Código expirado. Solicite um novo código." }
  }
  if ((doc.attempts ?? 0) >= MAX_ATTEMPTS) {
    return { ok: false, status: 429, error: "Demasiadas tentativas. Solicite um novo código." }
  }
  if (!verificationCodeMatches(cleanEmail, String(code).trim(), doc.codeHash)) {
    const attempts = (doc.attempts ?? 0) + 1
    await codes.updateOne({ _id: doc._id }, { $set: { attempts, updatedAt: new Date() } })
    const remaining = MAX_ATTEMPTS - attempts
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `Código inválido. Restam ${remaining} tentativa(s).`
          : "Código inválido. Demasiadas tentativas — solicite um novo código.",
    }
  }

  await codes.deleteOne({ _id: doc._id })
  return { ok: true }
}
