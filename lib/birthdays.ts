import { type Db, ObjectId } from "mongodb"
import { notifyUser } from "@/lib/push"

// Aniversários: a verificação corre uma vez por dia, na primeira chamada do dia
// (notificações, contagem de notificações, etc.). O fuso usado é o de Maputo
// (UTC+2), para o "dia de hoje" bater com o dos utilizadores.
export const BIRTHDAY_TIMEZONE = "Africa/Maputo"

export interface TodayParts {
  year: number
  month: number
  day: number
  key: string // YYYY-MM-DD
}

export function todayParts(now: Date = new Date()): TodayParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BIRTHDAY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  const parts = formatter.formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || ""
  const year = get("year")
  const month = get("month")
  const day = get("day")
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    key: `${year}-${month}-${day}`,
  }
}

/** Valida e normaliza uma data de nascimento no formato YYYY-MM-DD. */
export function parseBirthDate(value: unknown): string | null {
  if (typeof value !== "string") return null
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1900 || year > 2100) return null
  const check = new Date(Date.UTC(year, month - 1, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return `${match[1]}-${match[2]}-${match[3]}`
}

/** True se a data (YYYY-MM-DD) fizer anos hoje (dia e mês iguais). */
export function isBirthdayToday(value: unknown, now: Date = new Date()): boolean {
  const birthDate = parseBirthDate(value)
  if (!birthDate) return false
  const [, month, day] = birthDate.split("-").map(Number)
  const today = todayParts(now)
  return month === today.month && day === today.day
}

/**
 * Corre a verificação diária de aniversários uma vez por dia.
 * - Notifica o aniversariante (notificação + push).
 * - Se a data estiver visível no perfil (showBirthDate), avisa os seguidores.
 * É seguro chamar várias vezes: um documento único em birthday_runs garante
 * que só a primeira chamada do dia faz o trabalho.
 */
export async function runDailyBirthdayCheck(db: Db, now: Date = new Date()): Promise<void> {
  const today = todayParts(now)
  const runs = db.collection("birthday_runs")

  try {
    await runs.insertOne({ _id: today.key as any, createdAt: now })
  } catch (error: any) {
    if (error?.code === 11000) return // já tratado hoje
    throw error
  }

  const users = db.collection("users")
  const candidates = await users
    .find(
      {
        birthDate: { $type: "string" },
        isDeactivated: { $ne: true },
        markedForDeletion: { $ne: true },
      },
      { projection: { name: 1, username: 1, birthDate: 1, showBirthDate: 1 } },
    )
    .toArray()

  const follows = db.collection("follows")

  for (const candidate of candidates) {
    if (!isBirthdayToday(candidate.birthDate, now)) continue

    const userId = candidate._id as ObjectId
    const displayName = candidate.name || candidate.username || "Utilizador"

    try {
      await notifyUser(db, {
        userId,
        type: "birthday",
        message: `SocializeNow deseja-te um feliz aniversário, ${displayName}! 🎉`,
        targetUrl: "/profile",
      })
    } catch (error) {
      console.error("Erro ao notificar aniversariante:", error)
    }

    // Só avisa os seguidores se a pessoa escolheu mostrar a data no perfil.
    if (!candidate.showBirthDate) continue

    try {
      const followers = await follows
        .find({ followingId: userId }, { projection: { followerId: 1 } })
        .toArray()

      for (const follow of followers) {
        if (!follow.followerId || follow.followerId.equals(userId)) continue
        try {
          await notifyUser(db, {
            userId: follow.followerId,
            fromUserId: userId,
            type: "birthday",
            message: `${displayName} faz anos hoje! Deseja-lhe um feliz aniversário.`,
            targetUrl: `/profile/${userId.toString()}`,
          })
        } catch (error) {
          console.error("Erro ao avisar seguidor do aniversário:", error)
        }
      }
    } catch (error) {
      console.error("Erro ao buscar seguidores para aniversário:", error)
    }
  }
}
