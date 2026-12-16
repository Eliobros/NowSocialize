// utils/schoolPermissions.ts - Permissões da edição escolar
//
// Segue o padrão de utils/groupHelpers.ts ({ allowed, reason }).
// O papel escolar (schoolRole) é paralelo à hierarquia super_admin/admin/member:
// a hierarquia original continua a mandar no chat; aqui manda o papel escolar.

import type { GroupDocument } from '@/models/Group'
import type { SchoolRole } from '@/types/user'
import { sameSubject } from '@/lib/schoolConstants'

type Check = { allowed: boolean; reason?: string }

// userId no Mongo está guardado como ObjectId; o JWT traz string
function sameId(a: unknown, b: unknown): boolean {
  return String(a) === String(b)
}

function findMember(group: GroupDocument, userId: string) {
  return group.members.find((m) => sameId(m.userId, userId))
}

export function getSchoolRole(userId: string, group: GroupDocument): SchoolRole | undefined {
  return findMember(group, userId)?.schoolRole as SchoolRole | undefined
}

export function isSchoolGroupMember(userId: string, group: GroupDocument): boolean {
  return !!findMember(group, userId)
}

// Só o escrivão publica apontamentos
export function canPostApontamento(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole !== 'escrivao') {
    return { allowed: false, reason: 'Apenas o escrivão da turma pode publicar apontamentos' }
  }
  return { allowed: true }
}

// Autor, professor ou coordenador podem editar; edição do escrivão
// num apontamento validado devolve-o a pendente (feito na rota)
export function canEditApontamento(
  userId: string,
  group: GroupDocument,
  autorEscrivaoId: unknown
): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (sameId(userId, autorEscrivaoId)) return { allowed: true }
  if (member.schoolRole === 'professor' || member.schoolRole === 'coordenador') {
    return { allowed: true }
  }
  return { allowed: false, reason: 'Apenas o autor, o professor ou o coordenador podem editar' }
}

// Professor da disciplina (ou coordenador, qualquer disciplina) valida
export function canValidateApontamento(
  userId: string,
  group: GroupDocument,
  disciplinaDoApontamento: string,
  disciplinasDoUtilizador: string[] = []
): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole === 'coordenador') return { allowed: true }
  if (member.schoolRole !== 'professor') {
    return { allowed: false, reason: 'Apenas o professor pode validar apontamentos' }
  }
  const leciona = disciplinasDoUtilizador.some((d) => sameSubject(d, disciplinaDoApontamento))
  if (!leciona) {
    return { allowed: false, reason: 'Só o professor da disciplina pode validar este apontamento' }
  }
  return { allowed: true }
}

// Só professor e coordenador publicam fichas (decisão V1)
export function canPublishFicha(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole !== 'professor' && member.schoolRole !== 'coordenador') {
    return { allowed: false, reason: 'Apenas professor e coordenador podem publicar fichas' }
  }
  return { allowed: true }
}

// Só professor e coordenador marcam/editam testes
export function canManageTeste(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole !== 'professor' && member.schoolRole !== 'coordenador') {
    return { allowed: false, reason: 'Apenas professor e coordenador podem gerir testes' }
  }
  return { allowed: true }
}

// Coordenador (ou criador do grupo, para arranque) atribui papéis escolares
export function canAssignSchoolRole(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.role === 'super_admin') return { allowed: true }
  if (member.schoolRole === 'coordenador') return { allowed: true }
  return { allowed: false, reason: 'Apenas o coordenador pode atribuir papéis escolares' }
}

const VALID_ROLES: SchoolRole[] = ['aluno', 'escrivao', 'coordenador', 'professor']

export function isValidSchoolRole(value: unknown): value is SchoolRole {
  return typeof value === 'string' && (VALID_ROLES as string[]).includes(value)
}
