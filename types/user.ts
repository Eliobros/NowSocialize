export interface User {
  _id: string
  name: string
  username: string
  email: string
  password: string
  bio?: string
  avatar?: string
  isVerified?: boolean
  followers?: string[]
  following?: string[]
  postsCount?: number
  createdAt?: Date
  updatedAt?: Date
  // Edição escolar (Albazine) — opcional para não quebrar contas antigas
  schoolEdition?: boolean
  schoolProfile?: SchoolProfile
}

// Papéis escolares (paralelos à hierarquia super_admin/admin/member dos grupos)
export type SchoolRole = 'aluno' | 'escrivao' | 'coordenador' | 'professor'

export interface SchoolProfile {
  role: SchoolRole
  schoolId: string // ex: "albazine"
  turmas: string[] // ex: ["11A", "12B"]
  // aluno: disciplinas matriculadas; professor: disciplinas lecionadas
  disciplinas: string[]
}
