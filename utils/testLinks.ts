// utils/testLinks.ts - Vínculos de materiais (apontamentos/fichas) nos testes
//
// O teste guarda só IDs. Aqui valida-se na escrita (mesma disciplina,
// mesma turma, itens vinculáveis) e resolve-se na leitura (títulos
// frescos; o que foi apagado ou ficou invisível é omitido).

import { ObjectId } from "mongodb"
import { sameSubject } from "@/lib/schoolConstants"

export const MAX_LINKS_PER_KIND = 50

// Apontamento rejeitado volta ao escrivão e rascunho é privado:
// nenhum dos dois se vincula a um teste para a turma estudar.
export const LINKABLE_NOTE_STATUSES = ["pendente", "validado"]

type LinkCheck =
  | { ok: true; noteIds: ObjectId[]; worksheetIds: ObjectId[] }
  | { ok: false; reason: string }

function parseIdList(value: unknown, field: string): { ids: ObjectId[] } | { reason: string } {
  if (value === undefined) return { ids: [] }
  if (!Array.isArray(value)) return { reason: `${field} deve ser uma lista de IDs` }
  if (value.length > MAX_LINKS_PER_KIND) {
    return { reason: `${field}: demasiados itens (máximo ${MAX_LINKS_PER_KIND})` }
  }
  const seen = new Set<string>()
  const ids: ObjectId[] = []
  for (const raw of value) {
    if (typeof raw !== "string" || !ObjectId.isValid(raw)) {
      return { reason: `${field} contém um ID inválido` }
    }
    if (!seen.has(raw)) {
      seen.add(raw)
      ids.push(new ObjectId(raw))
    }
  }
  return { ids }
}

export async function validateTestLinks(
  db: any,
  group: any,
  disciplina: string,
  linkedNoteIds: unknown,
  linkedWorksheetIds: unknown
): Promise<LinkCheck> {
  const notesParsed = parseIdList(linkedNoteIds, "linkedNoteIds")
  if ("reason" in notesParsed) return { ok: false, reason: notesParsed.reason }
  const sheetsParsed = parseIdList(linkedWorksheetIds, "linkedWorksheetIds")
  if ("reason" in sheetsParsed) return { ok: false, reason: sheetsParsed.reason }

  const groupIdStr = String(group._id)

  if (notesParsed.ids.length > 0) {
    const notes = await db
      .collection("school_notes")
      .find({ _id: { $in: notesParsed.ids } })
      .project({ groupId: 1, disciplina: 1, status: 1 })
      .toArray()
    if (notes.length !== notesParsed.ids.length) {
      return { ok: false, reason: "Um dos apontamentos vinculados não existe" }
    }
    for (const n of notes) {
      if (String(n.groupId) !== groupIdStr) {
        return { ok: false, reason: "Apontamento vinculado não pertence a esta turma" }
      }
      if (!sameSubject(n.disciplina || "", disciplina)) {
        return { ok: false, reason: "Apontamento vinculado não é desta disciplina" }
      }
      if (!LINKABLE_NOTE_STATUSES.includes(n.status)) {
        return { ok: false, reason: "Só apontamentos pendentes ou validados podem ser vinculados" }
      }
    }
  }

  if (sheetsParsed.ids.length > 0) {
    const sheets = await db
      .collection("school_worksheets")
      .find({ _id: { $in: sheetsParsed.ids } })
      .project({ groupId: 1, disciplina: 1, turmasAlvo: 1 })
      .toArray()
    if (sheets.length !== sheetsParsed.ids.length) {
      return { ok: false, reason: "Uma das fichas vinculadas não existe" }
    }
    for (const w of sheets) {
      if (!sameSubject(w.disciplina || "", disciplina)) {
        return { ok: false, reason: "Ficha vinculada não é desta disciplina" }
      }
      const daTurma =
        String(w.groupId) === groupIdStr ||
        (group.school?.turma && (w.turmasAlvo || []).includes(group.school.turma))
      if (!daTurma) {
        return { ok: false, reason: "Ficha vinculada não é dirigida a esta turma" }
      }
    }
  }

  return { ok: true, noteIds: notesParsed.ids, worksheetIds: sheetsParsed.ids }
}

// Resolve os IDs guardados em itens legíveis, na ordem guardada.
// Rascunhos seguem a regra da lista de apontamentos: só autor,
// professor e coordenador os veem (canSeeDrafts vem da rota).
export async function resolveTestLinks(
  db: any,
  tests: any[],
  viewer: { userId: string; canSeeDrafts: boolean }
): Promise<any[]> {
  const noteIds = new Map<string, ObjectId>()
  const sheetIds = new Map<string, ObjectId>()
  for (const t of tests) {
    for (const id of t.linkedNoteIds || []) {
      if (ObjectId.isValid(String(id))) noteIds.set(String(id), new ObjectId(String(id)))
    }
    for (const id of t.linkedWorksheetIds || []) {
      if (ObjectId.isValid(String(id))) sheetIds.set(String(id), new ObjectId(String(id)))
    }
  }

  const notesById = new Map<string, any>()
  if (noteIds.size > 0) {
    const notes = await db
      .collection("school_notes")
      .find({ _id: { $in: [...noteIds.values()] } })
      .project({ titulo: 1, disciplina: 1, status: 1, autorEscrivaoId: 1 })
      .toArray()
    notes.forEach((n: any) => notesById.set(String(n._id), n))
  }

  const sheetsById = new Map<string, any>()
  if (sheetIds.size > 0) {
    const sheets = await db
      .collection("school_worksheets")
      .find({ _id: { $in: [...sheetIds.values()] } })
      .project({ titulo: 1, disciplina: 1, fileUrl: 1 })
      .toArray()
    sheets.forEach((w: any) => sheetsById.set(String(w._id), w))
  }

  return tests.map((t) => ({
    ...t,
    notasVinculadas: (t.linkedNoteIds || [])
      .map((id: any) => notesById.get(String(id)))
      .filter(Boolean)
      .filter(
        (n: any) =>
          n.status !== "rascunho" || viewer.canSeeDrafts || String(n.autorEscrivaoId) === viewer.userId
      )
      .map((n: any) => ({
        id: String(n._id),
        titulo: n.titulo,
        disciplina: n.disciplina,
        status: n.status,
      })),
    fichasVinculadas: (t.linkedWorksheetIds || [])
      .map((id: any) => sheetsById.get(String(id)))
      .filter(Boolean)
      .map((w: any) => ({
        id: String(w._id),
        titulo: w.titulo,
        disciplina: w.disciplina,
        fileUrl: w.fileUrl,
      })),
  }))
}
