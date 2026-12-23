// utils/escolaEligibility.ts - Quem pode criar (ou converter em) grupo-escola
//
// Regra: só quem já coordena a escola na prática — coordenador como
// membro de algum grupo da mesma schoolId, ou criador/admin de uma
// turma dessa escola. E só existe um grupo-escola por schoolId.
// Quem fundou turmas (nelas é super_admin + coordenador) pode fundar
// a escola e torna-se coordenador dela, como já acontece na criação.

import { ObjectId } from "mongodb"

type EscolaCheck =
  | { allowed: true }
  | { allowed: false; status: 403 | 409; reason: string }

export async function checkEscolaCreation(
  db: any,
  userId: string,
  schoolId: string,
  excludeGroupId?: string
): Promise<EscolaCheck> {
  // Unicidade: um grupo-escola por escola
  const existingQuery: Record<string, any> = {
    "school.kind": "escola",
    "school.schoolId": schoolId,
  }
  if (excludeGroupId && ObjectId.isValid(excludeGroupId)) {
    existingQuery._id = { $ne: new ObjectId(excludeGroupId) }
  }
  const existing = await db.collection("groups").findOne(existingQuery)
  if (existing) {
    return {
      allowed: false,
      status: 409,
      reason: "Já existe um grupo do tipo escola para esta escola",
    }
  }

  // Elegibilidade: coordenador de algum grupo da escola, ou gestão de uma turma dela
  const myGroups = await db
    .collection("groups")
    .find({
      "school.schoolId": schoolId,
      "members.userId": new ObjectId(userId),
    })
    .project({ members: 1 })
    .toArray()
  const eligible = myGroups.some((g: any) => {
    const m = (g.members || []).find((x: any) => String(x.userId) === String(userId))
    return (
      !!m &&
      (m.schoolRole === "coordenador" || m.role === "super_admin" || m.role === "admin")
    )
  })
  if (!eligible) {
    return {
      allowed: false,
      status: 403,
      reason:
        "Apenas a coordenação pode criar o grupo da escola (seja coordenador ou administrador de uma turma primeiro)",
    }
  }
  return { allowed: true }
}
