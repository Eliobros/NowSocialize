// components/school/TurmaChips.tsx - Seleção múltipla de turmas-alvo
"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Plus, X } from "lucide-react"

interface TurmaChipsProps {
  value: string[]
  onChange: (turmas: string[]) => void
  label?: string
}

export function TurmaChips({ value, onChange, label = "Turmas" }: TurmaChipsProps) {
  const [draft, setDraft] = useState("")

  const add = (raw: string) => {
    const parts = raw
      .split(/[,;\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean)
    if (parts.length === 0) return
    const next = [...value]
    for (const p of parts) {
      if (!next.includes(p)) next.push(p)
    }
    onChange(next)
    setDraft("")
  }

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((t) => (
            <Badge key={t} variant="secondary" className="gap-1">
              {t}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== t))}
                aria-label={`Remover ${t}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          placeholder="Ex: 11A, 11B"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              add(draft)
            }
          }}
        />
        <Button type="button" variant="outline" size="icon" onClick={() => add(draft)}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
