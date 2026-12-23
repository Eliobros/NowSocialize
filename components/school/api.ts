// components/school/api.ts - Cliente das rotas escolares
import type { SchoolNote, SchoolNotice, SchoolTest, SchoolWorksheet } from "./types"

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null
  return { ...(extra || {}), Authorization: `Bearer ${token}` }
}

async function handle<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error || "Erro na requisição")
  }
  return data as T
}

// ---------- Apontamentos ----------

export async function fetchNotes(groupId: string, params?: { status?: string; disciplina?: string }) {
  const q = new URLSearchParams()
  if (params?.status) q.set("status", params.status)
  if (params?.disciplina) q.set("disciplina", params.disciplina)
  const res = await fetch(`/api/groups/${groupId}/notes?${q.toString()}`, {
    headers: authHeaders(),
  })
  const data = await handle<{ notes: SchoolNote[] }>(res)
  return data.notes
}

export async function fetchNote(groupId: string, noteId: string) {
  const res = await fetch(`/api/groups/${groupId}/notes/${noteId}`, {
    headers: authHeaders(),
  })
  const data = await handle<{ note: SchoolNote }>(res)
  return data.note
}

export interface NotePayload {
  disciplina: string
  titulo: string
  content: string
  images?: string[]
  aulaRef?: { data?: string; tema?: string }
  turma?: string
  draft?: boolean
}

export async function createNote(groupId: string, payload: NotePayload) {
  const res = await fetch(`/api/groups/${groupId}/notes`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string; noteId: string }>(res)
}

export async function updateNote(groupId: string, noteId: string, payload: Partial<NotePayload>) {
  const res = await fetch(`/api/groups/${groupId}/notes/${noteId}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string }>(res)
}

export async function validateNote(
  groupId: string,
  noteId: string,
  action: "validate" | "reject",
  reason?: string
) {
  const res = await fetch(`/api/groups/${groupId}/notes/${noteId}/validate`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ action, reason }),
  })
  return handle<{ message: string }>(res)
}

// ---------- Fichas ----------

export async function fetchWorksheets(groupId: string, disciplina?: string) {
  const q = disciplina ? `?disciplina=${encodeURIComponent(disciplina)}` : ""
  const res = await fetch(`/api/groups/${groupId}/worksheets${q}`, {
    headers: authHeaders(),
  })
  const data = await handle<{ worksheets: SchoolWorksheet[] }>(res)
  return data.worksheets
}

export async function createWorksheet(
  groupId: string,
  payload: { disciplina: string; turmasAlvo: string[]; titulo: string; descricao?: string; fileUrl: string; fileName?: string }
) {
  const res = await fetch(`/api/groups/${groupId}/worksheets`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string; worksheetId: string }>(res)
}

export async function deleteWorksheet(id: string) {
  const res = await fetch(`/api/school/worksheets/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  return handle<{ message: string }>(res)
}

// ---------- Testes ----------

export async function fetchTests(groupId: string, upcomingOnly?: boolean) {
  const q = upcomingOnly ? "?upcoming=1" : ""
  const res = await fetch(`/api/groups/${groupId}/tests${q}`, {
    headers: authHeaders(),
  })
  const data = await handle<{ tests: SchoolTest[] }>(res)
  return data.tests
}

export interface TestPayload {
  disciplina: string
  turmas?: string[]
  titulo: string
  data: string
  roteiro: { temaDe: string; temaAte: string }
  descricao?: string
  linkedNoteIds?: string[]
  linkedWorksheetIds?: string[]
}

export async function createTest(groupId: string, payload: TestPayload) {
  const res = await fetch(`/api/groups/${groupId}/tests`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string; testId: string }>(res)
}

export async function updateTest(groupId: string, testId: string, payload: Partial<TestPayload>) {
  const res = await fetch(`/api/groups/${groupId}/tests/${testId}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string }>(res)
}

export async function deleteTest(id: string) {
  const res = await fetch(`/api/school/tests/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  return handle<{ message: string }>(res)
}

// ---------- Papéis ----------

export async function assignSchoolRole(
  groupId: string,
  userId: string,
  schoolRole: string,
  disciplinas?: string[]
) {
  const res = await fetch(`/api/groups/${groupId}/school-role`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      userId,
      schoolRole,
      ...(disciplinas !== undefined ? { disciplinas } : {}),
    }),
  })
  return handle<{ message: string }>(res)
}

// ---------- Upload ----------

export async function uploadSchoolFile(groupId: string, file: File | Blob, kind: "note" | "worksheet", fileName?: string) {
  const formData = new FormData()
  formData.append("file", file, fileName || (file instanceof File ? file.name : "ficheiro"))
  formData.append("groupId", groupId)
  formData.append("kind", kind)
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null
  const res = await fetch("/api/school/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })
  return handle<{ url: string; fileName: string }>(res)
}

// ---------- Avisos (grupo-escola) ----------

export async function fetchNotices(groupId: string) {
  const res = await fetch(`/api/groups/${groupId}/notices`, {
    headers: authHeaders(),
  })
  const data = await handle<{ notices: SchoolNotice[] }>(res)
  return data.notices
}

export async function createNotice(groupId: string, payload: { titulo: string; content: string }) {
  const res = await fetch(`/api/groups/${groupId}/notices`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  })
  return handle<{ message: string; noticeId: string }>(res)
}

export async function deleteNotice(id: string) {
  const res = await fetch(`/api/school/notices/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  })
  return handle<{ message: string }>(res)
}

// ---------- Tina ----------

export async function explainNote(noteId: string, question?: string) {
  const res = await fetch("/api/tina/explain-note", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ noteId, question }),
  })
  return handle<{
    response: string
    note: { id: string; titulo: string; disciplina: string; turma: string; status: string }
  }>(res)
}
