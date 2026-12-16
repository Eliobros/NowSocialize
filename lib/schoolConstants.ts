// lib/schoolConstants.ts - Lista única de disciplinas (2.º Ciclo, Moçambique)
//
// Uma só lista para todo o sistema (apontamentos, fichas, testes, papéis),
// sem separar Letras/Ciências: o coordenador atribui direto ao professor.

export const SCHOOL_SUBJECTS: string[] = [
  "Português",
  "Matemática",
  "Física",
  "Química",
  "Biologia",
  "História",
  "Geografia",
  "Inglês",
  "Francês",
  "Filosofia",
  "Desenho (DGD)",
  "Educação Física (EDF)",
  "TIC",
  "Empreendedorismo",
]

// Normaliza para comparação ("Francês" === "frances" === "FRANCÊS")
export function normalizeSubject(value: string): string {
  const noAccents = (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
  return noAccents.toLowerCase().trim()
}

export function sameSubject(a: string, b: string): boolean {
  return normalizeSubject(a) === normalizeSubject(b)
}
