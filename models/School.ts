// models/School.ts - Edição escolar (Escola Secundária do Albazine)
//
// Conteúdo pedagógico em coleções próprias (legível server-side para
// validação, notificações e Tina). O chat do grupo/E2EE não é usado aqui.

export type SchoolNoteStatus = 'rascunho' | 'pendente' | 'validado' | 'rejeitado'

// ==========================================
// ABA 1: APONTAMENTOS OFICIAIS (school_notes)
// ==========================================
export interface SchoolNoteDocument {
  _id?: string
  groupId: string // grupo-turma onde foi publicado
  turma: string // ex: "11A"
  disciplina: string // ex: "Matemática"
  titulo: string
  content: string // texto do apontamento
  images?: string[] // fotos do caderno (URLs Cloudinary, opcional)
  aulaRef?: {
    data?: Date // data da aula
    tema?: string // tema da aula
  }
  autorEscrivaoId: string // userId do escrivão
  status: SchoolNoteStatus // pendente = visível à turma, aguarda revisão
  validatedBy?: string // userId do professor que validou
  validatedAt?: Date
  rejectionReason?: string // motivo (quando rejeitado)
  createdAt: Date
  updatedAt: Date
}

// ==========================================
// ABA 2: BANCO DE FICHAS MULTI-TURMA (school_worksheets)
// ==========================================
export interface SchoolWorksheetDocument {
  _id?: string
  groupId: string // grupo de origem (publicação)
  disciplina: string
  turmasAlvo: string[] // turmas que podem ver (ex: ["11A", "11B", "12A"])
  titulo: string
  descricao?: string
  fileUrl: string // PDF/imagem no Cloudinary
  fileName?: string
  publicadoPor: string // userId (professor/coordenador)
  createdAt: Date
  updatedAt: Date
}

// ==========================================
// ABA AVISOS: COMUNICADOS DA COORDENAÇÃO (school_notices)
// Só em grupos kind === 'escola' (substituem os apontamentos)
// ==========================================
export interface SchoolNoticeDocument {
  _id?: string
  groupId: string // grupo-escola onde foi publicado
  titulo: string
  content: string
  autorId: string // coordenador/admin que publicou
  createdAt: Date
  updatedAt: Date
}

// ==========================================
// ABA 3: CALENDÁRIO DE TESTES (school_tests)
// ==========================================
export interface SchoolTestDocument {
  _id?: string
  groupId: string // grupo onde foi marcado
  disciplina: string
  turmas: string[] // turmas abrangidas
  // Materiais de estudo vinculados (só IDs; títulos resolvem-se na leitura)
  linkedNoteIds?: string[] // apontamentos desta disciplina neste grupo
  linkedWorksheetIds?: string[] // fichas desta disciplina para esta turma
  titulo: string
  data: Date // data do teste
  roteiro: {
    temaDe: string // "de tema X..."
    temaAte: string // "...até Y"
  }
  descricao?: string
  criadoPor: string // userId (professor/coordenador)
  createdAt: Date
  updatedAt: Date
}
