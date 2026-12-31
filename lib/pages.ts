// lib/pages.ts - Garantias de base de dados das Páginas
// Índice único PARCIAL para customUrl: só documentos com URL definida e
// não apagados entram no índice — fecha a condição de corrida entre o
// findOne de verificação e o insertOne na criação/edição de páginas.

import type { Db } from "mongodb"

let ensured: Promise<void> | null = null

export function ensurePagesIndexes(db: Db): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      try {
        await db.collection("pages").createIndex(
          { customUrl: 1 },
          {
            unique: true,
            name: "pages_customUrl_unique_alive",
            partialFilterExpression: {
              customUrl: { $exists: true, $type: "string" },
              isDeleted: { $ne: true },
            },
          }
        )
      } catch (error) {
        // Se já existirem URLs duplicadas antigas, o índice falha: regista
        // e continua (a verificação aplicacional mantém-se como rede).
        console.error("ensurePagesIndexes: não foi possível criar o índice único de customUrl:", error)
        ensured = null
      }
    })()
  }
  return ensured
}

export function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as any).code === 11000)
}

export const MAX_PAGES_PER_USER = 3
export const PAGE_LIMIT_EXEMPT_BADGES = ["dono", "dev_sn"]
