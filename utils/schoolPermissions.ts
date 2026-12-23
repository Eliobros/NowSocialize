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

// Só o escrivão-autor edita o próprio apontamento (a edição de um
// validado devolve-o a pendente, feito na rota). Professor/coordenador
// corrigem devolvendo com motivo, não editando por cima.
export function canEditApontamento(
  userId: string,
  group: GroupDocument,
  autorEscrivaoId: unknown
): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole !== 'escrivao') {
    return { allowed: false, reason: 'Apenas o escrivão da turma pode editar apontamentos' }
  }
  if (!sameId(userId, autorEscrivaoId)) {
    return { allowed: false, reason: 'Apenas o escrivão autor pode editar este apontamento' }
  }
  return { allowed: true }
}

// O professor leciona esta disciplina NESTA turma? (members[].disciplinas
// é a fonte; o perfil global acumula turmas e não serve para autorizar)
export function memberTeaches(
  member: { disciplinas?: string[] } | undefined | null,
  disciplina: string
): boolean {
  if (!member || !disciplina) return false
  return (member.disciplinas || []).some((d) => sameSubject(d, disciplina))
}

function canTeachHere(
  userId: string,
  group: GroupDocument,
  disciplina: string,
  acao: string
): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (member.schoolRole !== 'professor') {
    return { allowed: false, reason: `Apenas o professor da disciplina pode ${acao}` }
  }
  if (!memberTeaches(member, disciplina)) {
    return { allowed: false, reason: `Apenas o professor de ${disciplina || 'desta disciplina'} nesta turma pode ${acao}` }
  }
  return { allowed: true }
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
  // Sem lista explícita, usa as disciplinas do membro nesta turma
  const disciplinas =
    disciplinasDoUtilizador.length > 0 ? disciplinasDoUtilizador : member.disciplinas || []
  const leciona = disciplinas.some((d) => sameSubject(d, disciplinaDoApontamento))
  if (!leciona) {
    return { allowed: false, reason: 'Só o professor da disciplina pode validar este apontamento' }
  }
  return { allowed: true }
}

// Só o professor DESTA disciplina nesta turma publica/apaga fichas
export function canPublishFicha(userId: string, group: GroupDocument, disciplina: string): Check {
  return canTeachHere(userId, group, disciplina, 'publicar fichas desta disciplina')
}

// Só o professor DESTA disciplina nesta turma marca/edita/apaga testes
export function canManageTeste(userId: string, group: GroupDocument, disciplina: string): Check {
  return canTeachHere(userId, group, disciplina, 'gerir testes desta disciplina')
}

// Só criador ou admin do grupo atribui papéis escolares.
// Ninguém altera o próprio papel, nem o papel do criador (só ele próprio,
// e mesmo esse fica protegido: o alvo criador é recusado para terceiros).
export function canAssignSchoolRole(
  userId: string,
  group: GroupDocument,
  targetUserId?: string
): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  const isCreator = sameId((group as any).createdBy, userId) || member.role === 'super_admin'
  const isAdmin = member.role === 'admin'
  if (!isCreator && !isAdmin) {
    return { allowed: false, reason: 'Apenas o criador ou um administrador pode atribuir papéis escolares' }
  }
  if (targetUserId !== undefined) {
    if (sameId(userId, targetUserId)) {
      return { allowed: false, reason: 'Não pode alterar o seu próprio papel escolar' }
    }
    const target = findMember(group, targetUserId)
    const targetIsCreator =
      sameId((group as any).createdBy, targetUserId) || target?.role === 'super_admin'
    if (targetIsCreator) {
      return { allowed: false, reason: 'Não é possível alterar o papel do criador do grupo' }
    }
  }
  return { allowed: true }
}

// Grupo-escola: só coordenação (papel escolar) ou gestão do grupo
// (criador/admin) fala — no chat e nos avisos. Aluno e escrivão leem.
function isCoordination(userId: string, group: GroupDocument): boolean {
  const member = findMember(group, userId)
  if (!member) return false
  return (
    member.role === 'super_admin' ||
    member.role === 'admin' ||
    member.schoolRole === 'coordenador'
  )
}

// Avisos da coordenação (aba substitui Apontamentos em kind === 'escola')
export function canPublishNotice(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (!isCoordination(userId, group)) {
    return { allowed: false, reason: 'Apenas a coordenação pode publicar avisos' }
  }
  return { allowed: true }
}

// Chat de grupo-escola: coordenação, gestão e professores escrevem
export function canSendInSchoolGroup(userId: string, group: GroupDocument): Check {
  const member = findMember(group, userId)
  if (!member) return { allowed: false, reason: 'Você não é membro deste grupo' }
  if (isCoordination(userId, group) || member.schoolRole === 'professor') {
    return { allowed: true }
  }
  return {
    allowed: false,
    reason: 'Neste grupo só a coordenação e os professores podem enviar mensagens',
  }
}

const VALID_ROLES: SchoolRole[] = ['aluno', 'escrivao', 'coordenador', 'professor']

export function isValidSchoolRole(value: unknown): value is SchoolRole {
  return typeof value === 'string' && (VALID_ROLES as string[]).includes(value)
}
