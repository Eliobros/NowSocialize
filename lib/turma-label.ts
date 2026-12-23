// lib/turma-label.ts - Sigla do avatar da turma (fonte única)
//
// O cabeçalho (SchoolTabs) e o modal "Informações do Grupo" (GroupInfoModal)
// têm de mostrar exatamente a mesma sigla; antes cada um calculava a sua
// (daí "11B" no cabeçalho e "1C" no modal para o mesmo grupo).

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

// "11ª B" -> "11B" para o avatar da turma
export function shortTurma(turma: string): string {
  const clean = turma.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
  return clean.slice(0, 3) || getInitials(turma)
}

// Sigla a mostrar no avatar: turma escolar quando existe, senão iniciais do nome
export function groupAvatarLabel(name: string, turma?: string | null): string {
  return turma ? shortTurma(turma) : getInitials(name)
}
