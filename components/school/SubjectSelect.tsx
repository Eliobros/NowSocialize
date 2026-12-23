// components/school/SubjectSelect.tsx - Seletor da lista única + "outra"
"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SCHOOL_SUBJECTS } from "@/lib/schoolConstants"

interface SubjectSelectProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  // Filtros: inclui "Todas" e aceita valores avulsos vindos dos dados
  includeAll?: boolean
  allLabel?: string
  extraOptions?: string[]
  // Lista fechada (ex: disciplinas do professor nesta turma)
  options?: string[]
  triggerClassName?: string
}

const OTHER = "__other__"

export function SubjectSelect({
  value,
  onChange,
  placeholder = "Disciplina",
  includeAll = false,
  allLabel = "Todas",
  extraOptions = [],
  options,
  triggerClassName,
}: SubjectSelectProps) {
  const [otherMode, setOtherMode] = useState(false)

  const base = options ?? SCHOOL_SUBJECTS
  const extras = [...new Set(extraOptions)].filter((e) => e && !base.includes(e))
  const known = [...base, ...extras]
  const isCustomValue =
    value !== "" && value !== "all" && !known.includes(value)
  const showCustomInput = !includeAll && (otherMode || isCustomValue)

  return (
    <div className="space-y-1.5">
      <Select
        value={isCustomValue ? OTHER : value || undefined}
        onValueChange={(v) => {
          if (v === OTHER) {
            setOtherMode(true)
            onChange("")
            return
          }
          setOtherMode(false)
          onChange(v)
        }}
      >
        <SelectTrigger className={triggerClassName}>
          <SelectValue placeholder={isCustomValue ? value : placeholder} />
        </SelectTrigger>
        <SelectContent>
          {includeAll && <SelectItem value="all">{allLabel}</SelectItem>}
          {base.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
          {extras.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
          {!includeAll && !options && <SelectItem value={OTHER}>Outra (digitar)...</SelectItem>}
        </SelectContent>
      </Select>
      {showCustomInput && (
        <Input
          placeholder="Digite a disciplina"
          value={isCustomValue ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          maxLength={60}
        />
      )}
    </div>
  )
}
