// components/school/NoteStatusBadge.tsx - Selo de revisão do apontamento
"use client"

import { Badge } from "@/components/ui/badge"
import { BadgeCheck, Clock, Pencil, Undo2 } from "lucide-react"
import type { SchoolNoteStatus } from "./types"

export function NoteStatusBadge({ status }: { status: SchoolNoteStatus }) {
  if (status === "validado") {
    return (
      <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600 text-white">
        <BadgeCheck className="h-3.5 w-3.5" />
        Validado pelo professor
      </Badge>
    )
  }
  if (status === "pendente") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Clock className="h-3.5 w-3.5" />
        Aguarda revisão
      </Badge>
    )
  }
  if (status === "rascunho") {
    return (
      <Badge variant="outline" className="gap-1">
        <Pencil className="h-3.5 w-3.5" />
        Rascunho
      </Badge>
    )
  }
  return (
    <Badge variant="destructive" className="gap-1">
      <Undo2 className="h-3.5 w-3.5" />
      Devolvido p/ correção
    </Badge>
  )
}
