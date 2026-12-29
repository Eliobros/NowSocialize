// components/school/SchoolTabs.tsx - Cabeçalho + abas do grupo escolar
"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ArrowLeft, BookOpen, CalendarClock, FileText, GraduationCap, Info, Megaphone, MessageCircle } from "lucide-react"
import { getInitials, shortTurma } from "@/lib/turma-label"
import type { SchoolGroup, SchoolTab } from "./types"

interface SchoolTabsProps {
  group: SchoolGroup
  active: SchoolTab
  onChange: (tab: SchoolTab) => void
  onBack?: () => void
  onInfo?: () => void
  canAssignRoles: boolean
  onOpenRoles: () => void
}

export function SchoolTabs({ group, active, onChange, onBack, onInfo, canAssignRoles, onOpenRoles }: SchoolTabsProps) {
  const isEscola = group.school?.kind === "escola"
  const tabs: Array<{ id: SchoolTab; label: string; icon: React.ReactNode }> = [
    { id: "chat", label: "Chat", icon: <MessageCircle className="h-4 w-4" /> },
    // Grupo-escola não tem apontamentos: tem avisos da coordenação
    isEscola
      ? { id: "notices", label: "Avisos", icon: <Megaphone className="h-4 w-4" /> }
      : { id: "notes", label: "Matéria", icon: <BookOpen className="h-4 w-4" /> },
    { id: "worksheets", label: "Fichas", icon: <FileText className="h-4 w-4" /> },
    { id: "tests", label: "Testes", icon: <CalendarClock className="h-4 w-4" /> },
  ]

  return (
    <div className="border-b border-border bg-card flex-shrink-0 z-10">
      <div className="px-3 pt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <Button variant="ghost" size="sm" className="lg:hidden h-8 w-8 p-0 rounded-full flex-shrink-0" onClick={onBack}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <Avatar className="h-9 w-9 flex-shrink-0">
            <AvatarImage src={group.avatar} alt={group.name} />
            <AvatarFallback className="bg-emerald-600 text-white text-xs">
              {group.school?.turma ? shortTurma(group.school.turma) : getInitials(group.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="font-semibold text-foreground text-sm truncate">{group.name}</p>
            <p className="text-xs text-muted-foreground truncate">
              {isEscola
                ? "Escola · "
                : group.school?.turma
                  ? `Turma ${group.school.turma} · `
                  : ""}
              {group.members.length} membros
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {canAssignRoles && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 rounded-full text-muted-foreground hover:text-primary"
              onClick={onOpenRoles}
              title={isEscola ? "Papéis da escola" : "Papéis da turma"}
            >
              <GraduationCap className="h-5 w-5" />
            </Button>
          )}
          {onInfo && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 rounded-full text-muted-foreground hover:text-primary"
              onClick={onInfo}
            >
              <Info className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 px-2 pb-2 pt-1.5 w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`flex items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-[11px] font-medium transition-all min-w-0 ${
              active === t.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <span className="shrink-0">{t.icon}</span>
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
