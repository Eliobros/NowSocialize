// components/school/SchoolRolesPanel.tsx - Coordenador atribui papéis da turma
"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Check, Copy, GraduationCap, Link2, Loader2, RefreshCw } from "lucide-react"
import { SCHOOL_SUBJECTS } from "@/lib/schoolConstants"
import { assignSchoolRole } from "./api"
import type { SchoolGroup, SchoolRole } from "./types"

interface SchoolRolesPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: SchoolGroup
  currentUserId: string
  canManage: boolean
  onChanged: () => void
}

const ROLE_LABELS: Record<SchoolRole, string> = {
  aluno: "Aluno",
  escrivao: "Escrivão",
  professor: "Professor",
  coordenador: "Coordenador",
}

export function SchoolRolesPanel({ open, onOpenChange, group, currentUserId, canManage, onChanged }: SchoolRolesPanelProps) {
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<{ code: string; enabled: boolean } | null>(null)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (open && canManage) {
      loadInvite()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group._id])

  const loadInvite = async () => {
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/groups/${group._id}/invite`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        const data = await res.json()
        setInvite(data.inviteLink)
      }
    } catch {
      // Link indisponível não bloqueia o painel
    }
  }

  const createInvite = async () => {
    setInviteLoading(true)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/groups/${group._id}/invite`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || "Falha ao criar convite")
        return
      }
      setInvite({ code: data.inviteCode, enabled: true })
    } catch {
      setError("Falha ao criar convite")
    } finally {
      setInviteLoading(false)
    }
  }

  const copyInvite = async () => {
    if (!invite?.code) return
    const url = `${window.location.origin}/groups/join/${invite.code}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError("Não foi possível copiar — copie o código manualmente")
    }
  }

  const assign = async (userId: string, role: SchoolRole) => {
    setSavingId(userId)
    setError(null)
    try {
      await assignSchoolRole(group._id, userId, role)
      onChanged()
    } catch (err: any) {
      setError(err?.message || "Falha ao atribuir papel")
    } finally {
      setSavingId(null)
    }
  }

  const toggleDisciplina = async (userId: string, current: string[] | undefined, subject: string) => {
    const list = current || []
    const next = list.includes(subject) ? list.filter((s) => s !== subject) : [...list, subject]
    setSavingId(userId)
    setError(null)
    try {
      await assignSchoolRole(group._id, userId, "professor", next)
      onChanged()
    } catch (err: any) {
      setError(err?.message || "Falha ao guardar disciplinas")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[80dvh] flex flex-col p-0">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            Papéis da turma
          </DialogTitle>
        </DialogHeader>
        {error && <p className="px-4 text-xs text-destructive">{error}</p>}
        {canManage && (
          <div className="mx-4 mb-2 rounded-lg bg-muted/40 p-3 space-y-2">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              Convite da turma
            </p>
            {invite?.code && invite.enabled ? (
              <>
                <div className="flex gap-2">
                  <Input value={invite.code} readOnly className="font-mono text-sm" />
                  <Button size="icon" variant="outline" onClick={createInvite} disabled={inviteLoading} title="Gerar novo código">
                    {inviteLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <Button className="w-full" onClick={copyInvite}>
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      Copiar link/código da turma
                    </>
                  )}
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  Quem entrar pelo link cai direto como aluno.
                </p>
              </>
            ) : (
              <Button className="w-full" onClick={createInvite} disabled={inviteLoading}>
                {inviteLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Link2 className="h-4 w-4 mr-2" />
                    Criar link da turma
                  </>
                )}
              </Button>
            )}
          </div>
        )}
        <ScrollArea className="flex-1 px-4 pb-4 min-h-0">
          <div className="space-y-1">
            {group.members.map((m) => {
              const id = String(m.userId)
              const isSelf = id === currentUserId
              const isCreator = String(group.createdBy) === id || m.role === "super_admin"
              // Sem gestão (ou a mexer no criador/nós próprios) não há controlos
              const canEditThis = canManage && !isSelf && !isCreator
              const active = m.disciplinas || []
              return (
                <div key={id} className="p-2 rounded-lg hover:bg-muted/50">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9 flex-shrink-0">
                        <AvatarImage src={m.avatar} alt={m.name} />
                        <AvatarFallback>
                          {(m.name || "?").slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {m.name || "Membro"}
                          {isSelf && <span className="text-muted-foreground"> (você)</span>}
                        </p>
                        {m.schoolRole && (
                          <Badge variant="secondary" className="mt-0.5 text-[10px]">
                            {ROLE_LABELS[m.schoolRole] || m.schoolRole}
                          </Badge>
                        )}
                        {!m.schoolRole && (
                          <Badge variant="outline" className="mt-0.5 text-[10px]">
                            Sem papel
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {savingId === id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                      {canManage && (
                      <Select
                        value={m.schoolRole || ""}
                        onValueChange={(v) => assign(id, v as SchoolRole)}
                        disabled={savingId === id || !canEditThis}
                      >
                        <SelectTrigger className="w-[130px] h-8 text-xs">
                          <SelectValue placeholder="Definir" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="aluno">Aluno</SelectItem>
                          <SelectItem value="escrivao">Escrivão</SelectItem>
                          <SelectItem value="professor">Professor</SelectItem>
                          <SelectItem value="coordenador">Coordenador</SelectItem>
                        </SelectContent>
                      </Select>
                      )}
                    </div>
                  </div>
                  {canEditThis && m.schoolRole === "professor" && (
                    <div className="flex flex-wrap gap-1.5 mt-2 pl-11">
                      {SCHOOL_SUBJECTS.map((s) => {
                        const on = active.includes(s)
                        return (
                          <button
                            key={s}
                            type="button"
                            disabled={savingId === id}
                            onClick={() => toggleDisciplina(id, active, s)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                              on
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-background text-muted-foreground border-border hover:border-primary/50"
                            }`}
                          >
                            {s}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </ScrollArea>
        <div className="p-4 pt-2 border-t border-border">
          <Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
