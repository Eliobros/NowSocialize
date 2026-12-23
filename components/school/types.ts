// components/school/types.ts - Tipos do front-end escolar (IDs/datas já serializados)

export type SchoolRole = 'aluno' | 'escrivao' | 'coordenador' | 'professor'
export type SchoolNoteStatus = 'rascunho' | 'pendente' | 'validado' | 'rejeitado'
export type SchoolTab = 'chat' | 'notes' | 'notices' | 'worksheets' | 'tests'

export interface SchoolGroupMember {
  userId: string
  role: string
  schoolRole?: SchoolRole
  disciplinas?: string[]
  name?: string
  username?: string
  avatar?: string
}

export interface SchoolGroup {
  _id: string
  name: string
  avatar?: string
  createdBy: string
  school?: {
    kind: 'turma' | 'disciplina' | 'escola'
    schoolId: string
    ano?: '11' | '12'
    turma?: string
    disciplina?: string
  }
  members: SchoolGroupMember[]
}

export interface NoteAuthor {
  name?: string
  username?: string
  avatar?: string
}

export interface SchoolNote {
  _id: string
  groupId: string
  turma: string
  disciplina: string
  titulo: string
  content: string
  images: string[]
  aulaRef?: { data?: string; tema?: string }
  autorEscrivaoId: string
  status: SchoolNoteStatus
  validatedBy?: string | null
  validatedAt?: string | null
  rejectionReason?: string
  createdAt: string
  updatedAt: string
  autor?: NoteAuthor[]
  validador?: NoteAuthor[]
}

export interface SchoolNotice {
  _id: string
  groupId: string
  titulo: string
  content: string
  autorId: string
  createdAt: string
  updatedAt: string
  autor?: NoteAuthor[]
}

export interface SchoolWorksheet {
  _id: string
  groupId: string
  disciplina: string
  turmasAlvo: string[]
  titulo: string
  descricao: string
  fileUrl: string
  fileName: string
  publicadoPor: string
  createdAt: string
  autor?: NoteAuthor[]
}

export interface LinkedNoteRef {
  id: string
  titulo: string
  disciplina: string
  status: SchoolNoteStatus
}

export interface LinkedWorksheetRef {
  id: string
  titulo: string
  disciplina: string
  fileUrl: string
}

export interface SchoolTest {
  _id: string
  groupId: string
  disciplina: string
  turmas: string[]
  linkedNoteIds?: string[]
  linkedWorksheetIds?: string[]
  // Resolvidos pelo GET (itens apagados ou invisíveis são omitidos)
  notasVinculadas?: LinkedNoteRef[]
  fichasVinculadas?: LinkedWorksheetRef[]
  titulo: string
  data: string
  roteiro: { temaDe: string; temaAte: string }
  descricao: string
  criadoPor: string
  createdAt: string
}
