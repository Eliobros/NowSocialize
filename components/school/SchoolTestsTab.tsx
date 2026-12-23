// components/school/SchoolTestsTab.tsx - Aba Calendário de Testes
"use client"

import { useEffect, useMemo, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { BookOpen, CalendarClock, CalendarPlus, FileText, Loader2, Map, Pencil, Trash2 } from "lucide-react"
import { createTest, deleteTest, fetchNotes, fetchTests, fetchWorksheets, updateTest } from "./api"
import { SubjectSelect } from "./SubjectSelect"
import { sameSubject } from "@/lib/schoolConstants"
import { TurmaChips } from "./TurmaChips"
import type { SchoolGroup, SchoolNote, SchoolRole, SchoolTest, SchoolWorksheet } from "./types"

interface SchoolTestsTabProps {
  group: SchoolGroup
  currentUserId: string
  myRole?: SchoolRole
  myDisciplinas?: string[]
  initialTestId?: string | null
  onConsumeInitial?: () => void
  onOpenNote?: (noteId: string) => void
}

function countdownLabel(iso: string, now: number): { text: string; past: boolean } {
  const diff = new Date(iso).getTime() - now
  if (diff < 0) {
    const days = Math.floor(-diff / 86400000)
    if (days === 0) return { text: "Foi hoje", past: true }
    if (days === 1) return { text: "Foi ontem", past: true }
    return { text: `Há ${days} dias`, past: true }
  }
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  if (days === 0) {
    if (hours <= 1) return { text: "É já!", past: false }
    return { text: `Hoje · faltam ${hours}h`, past: false }
  }
  if (days === 1) return { text: "Amanhã", past: false }
  return { text: `Faltam ${days} dias`, past: false }
}

function formatTestDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-MZ", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  })
}

function toInputValue(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function SchoolTestsTab({ group, initialTestId, onConsumeInitial, myRole, myDisciplinas = [], onOpenNote }: SchoolTestsTabProps) {
  const [tests, setTests] = useState<SchoolTest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [highlight, setHighlight] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<SchoolTest | null>(null)

  // Form
  const [fDisciplina, setFDisciplina] = useState("")
  const [fTitulo, setFTitulo] = useState("")
  const [fData, setFData] = useState("")
  const [fTurmas, setFTurmas] = useState<string[]>([])
  const [fTemaDe, setFTemaDe] = useState("")
  const [fTemaAte, setFTemaAte] = useState("")
  const [fDescricao, setFDescricao] = useState("")
  const [fSaving, setFSaving] = useState(false)
  const [fError, setFError] = useState<string | null>(null)

  // Materiais vinculados (apontamentos/fichas da disciplina escolhida)
  const [fNoteIds, setFNoteIds] = useState<string[]>([])
  const [fSheetIds, setFSheetIds] = useState<string[]>([])
  const [matNotes, setMatNotes] = useState<SchoolNote[]>([])
  const [matSheets, setMatSheets] = useState<SchoolWorksheet[]>([])
  const [matLoading, setMatLoading] = useState(false)
  const [matError, setMatError] = useState<string | null>(null)

  // Só o professor desta disciplina nesta turma marca/edita/apaga
  const teaches = (disciplina: string) =>
    myRole === "professor" && myDisciplinas.some((d) => sameSubject(d, disciplina))
  const canManage = myRole === "professor" && myDisciplinas.length > 0

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setTests(await fetchTests(group._id))
    } catch (err: any) {
      setError(err?.message || "Falha ao carregar testes")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group._id])

  // Materiais vinculáveis da disciplina escolhida no formulário
  useEffect(() => {
    if (!showForm || !fDisciplina.trim()) {
      setMatNotes([])
      setMatSheets([])
      return
    }
    let cancelled = false
    setMatLoading(true)
    setMatError(null)
    Promise.all([fetchNotes(group._id), fetchWorksheets(group._id)])
      .then(([notes, sheets]) => {
        if (cancelled) return
        setMatNotes(
          notes.filter(
            (n) =>
              sameSubject(n.disciplina, fDisciplina) &&
              (n.status === "pendente" || n.status === "validado")
          )
        )
        setMatSheets(sheets.filter((w) => sameSubject(w.disciplina, fDisciplina)))
      })
      .catch(() => {
        if (!cancelled) setMatError("Não foi possível carregar os materiais desta disciplina")
      })
      .finally(() => {
        if (!cancelled) setMatLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, fDisciplina, group._id])

  const onDisciplinaChange = (value: string) => {
    setFDisciplina(value)
    // Vínculos são da disciplina: trocar limpa a seleção
    setFNoteIds([])
    setFSheetIds([])
  }

  const toggleId = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  // Contagem regressiva viva (atualiza a cada minuto)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  // Deep-link de notificação: destacar o teste
  useEffect(() => {
    if (!initialTestId || loading) return
    setHighlight(initialTestId)
    onConsumeInitial?.()
    const t = setTimeout(() => setHighlight(null), 6000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTestId, loading])

  const sorted = useMemo(() => [...tests].sort((a, b) => +new Date(a.data) - +new Date(b.data)), [tests])

  const openCreate = () => {
    setEditing(null)
    setFDisciplina("")
    setFTitulo("")
    setFData("")
    setFTurmas(group.school?.turma ? [group.school.turma] : [])
    setFTemaDe("")
    setFTemaAte("")
    setFDescricao("")
    setFNoteIds([])
    setFSheetIds([])
    setMatError(null)
    setFError(null)
    setShowForm(true)
  }

  const openEdit = (t: SchoolTest) => {
    setEditing(t)
    setFDisciplina(t.disciplina)
    setFTitulo(t.titulo)
    setFData(toInputValue(t.data))
    setFTurmas(t.turmas || [])
    setFTemaDe(t.roteiro.temaDe)
    setFTemaAte(t.roteiro.temaAte)
    setFDescricao(t.descricao || "")
    setFNoteIds(t.linkedNoteIds ?? (t.notasVinculadas || []).map((n) => n.id))
    setFSheetIds(t.linkedWorksheetIds ?? (t.fichasVinculadas || []).map((w) => w.id))
    setMatError(null)
    setFError(null)
    setShowForm(true)
  }

  const save = async () => {
    if (!fDisciplina.trim() || !fTitulo.trim() || !fData) {
      setFError("Disciplina, título e data são obrigatórios")
      return
    }
    if (!fTemaDe.trim() || !fTemaAte.trim()) {
      setFError("Roteiro de estudo é obrigatório (de tema X até Y)")
      return
    }
    setFSaving(true)
    setFError(null)
    try {
      const payload = {
        disciplina: fDisciplina.trim(),
        turmas: fTurmas,
        titulo: fTitulo.trim(),
        data: new Date(fData).toISOString(),
        roteiro: { temaDe: fTemaDe.trim(), temaAte: fTemaAte.trim() },
        descricao: fDescricao.trim(),
        linkedNoteIds: fNoteIds,
        linkedWorksheetIds: fSheetIds,
      }
      if (editing) {
        await updateTest(group._id, editing._id, payload)
      } else {
        await createTest(group._id, payload)
      }
      setShowForm(false)
      await load()
    } catch (err: any) {
      setFError(err?.message || "Falha ao guardar")
    } finally {
      setFSaving(false)
    }
  }

  const remove = async (id: string) => {
    if (!confirm("Apagar este teste do calendário?")) return
    try {
      await deleteTest(id)
      setTests((prev) => prev.filter((t) => t._id !== id))
    } catch (err: any) {
      alert(err?.message || "Falha ao apagar")
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 p-3 border-b border-border flex-shrink-0">
        <p className="text-sm text-muted-foreground">
          {sorted.length === 0 ? "Calendário de testes" : `${sorted.length} teste(s) marcado(s)`}
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate} className="gap-1.5">
            <CalendarPlus className="h-4 w-4" />
            Marcar teste
          </Button>
        )}
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-3 space-y-2">
          {loading && (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
          {error && !loading && (
            <div className="text-center py-10">
              <p className="text-sm text-destructive mb-2">{error}</p>
              <Button size="sm" variant="outline" onClick={load}>
                Tentar de novo
              </Button>
            </div>
          )}
          {!loading && !error && sorted.length === 0 && (
            <div className="text-center py-10">
              <CalendarClock className="h-10 w-10 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Sem testes marcados.</p>
            </div>
          )}
          {sorted.map((t) => {
            const cd = countdownLabel(t.data, now)
            return (
              <Card key={t._id} className={highlight === t._id ? "border-primary" : undefined}>
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{t.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.disciplina} · {formatTestDate(t.data)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {teaches(t.disciplina) && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(t)} title="Editar">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            onClick={() => remove(t._id)}
                            title="Apagar"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <Badge variant={cd.past ? "secondary" : "default"} className="gap-1 w-fit">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {cd.text}
                  </Badge>
                  <div className="rounded-md bg-primary/5 border border-primary/20 px-3 py-2">
                    <p className="text-[11px] font-semibold text-primary flex items-center gap-1 mb-0.5">
                      <Map className="h-3 w-3" />
                      Roteiro de estudo
                    </p>
                    <p className="text-sm">
                      Estudar de: <strong>{t.roteiro.temaDe}</strong> até <strong>{t.roteiro.temaAte}</strong>
                    </p>
                  </div>
                  {t.descricao && <p className="text-sm text-muted-foreground">{t.descricao}</p>}
                  {((t.notasVinculadas?.length || 0) > 0 || (t.fichasVinculadas?.length || 0) > 0) && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-muted-foreground">Materiais de estudo</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(t.notasVinculadas || []).map((n) => (
                          <button
                            key={`n-${n.id}`}
                            type="button"
                            onClick={() => onOpenNote?.(n.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary/60 hover:text-primary transition-colors max-w-full"
                            title={n.titulo}
                          >
                            <BookOpen className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate">{n.titulo}</span>
                          </button>
                        ))}
                        {(t.fichasVinculadas || []).map((w) => (
                          <button
                            key={`w-${w.id}`}
                            type="button"
                            onClick={() => window.open(w.fileUrl, "_blank")}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary/60 hover:text-primary transition-colors max-w-full"
                            title={w.titulo}
                          >
                            <FileText className="h-3 w-3 flex-shrink-0" />
                            <span className="truncate">{w.titulo}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {t.turmas?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {t.turmas.map((turma) => (
                        <Badge key={turma} variant="outline">
                          {turma}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </ScrollArea>

      {/* Agendar/editar */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar teste" : "Marcar teste"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Disciplina</Label>
                <SubjectSelect value={fDisciplina} onChange={onDisciplinaChange} options={myDisciplinas} />
              </div>
              <div className="space-y-1">
                <Label>Data</Label>
                <Input type="datetime-local" value={fData} onChange={(e) => setFData(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Título</Label>
              <Input placeholder="Ex: Teste 2 — Trimestre 1" value={fTitulo} onChange={(e) => setFTitulo(e.target.value)} maxLength={200} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Estudar de</Label>
                <Input placeholder="Tema inicial" value={fTemaDe} onChange={(e) => setFTemaDe(e.target.value)} maxLength={200} />
              </div>
              <div className="space-y-1">
                <Label>até</Label>
                <Input placeholder="Tema final" value={fTemaAte} onChange={(e) => setFTemaAte(e.target.value)} maxLength={200} />
              </div>
            </div>
            <TurmaChips value={fTurmas} onChange={setFTurmas} label="Turmas abrangidas" />
            {fDisciplina.trim() && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <p className="text-xs font-semibold">Materiais de estudo (opcional)</p>
                {matLoading && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />A carregar materiais...
                  </p>
                )}
                {matError && <p className="text-xs text-destructive">{matError}</p>}
                {!matLoading && !matError && (
                  <>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />Apontamentos
                      </p>
                      {matNotes.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Sem apontamentos desta disciplina.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {matNotes.map((n) => {
                            const on = fNoteIds.includes(n._id)
                            return (
                              <button
                                key={n._id}
                                type="button"
                                onClick={() => toggleId(fNoteIds, setFNoteIds, n._id)}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors max-w-full truncate ${
                                  on
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-background text-muted-foreground border-border hover:border-primary/50"
                                }`}
                                title={n.titulo}
                              >
                                {n.titulo}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                        <FileText className="h-3 w-3" />Fichas
                      </p>
                      {matSheets.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Sem fichas desta disciplina.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {matSheets.map((w) => {
                            const on = fSheetIds.includes(w._id)
                            return (
                              <button
                                key={w._id}
                                type="button"
                                onClick={() => toggleId(fSheetIds, setFSheetIds, w._id)}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors max-w-full truncate ${
                                  on
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-background text-muted-foreground border-border hover:border-primary/50"
                                }`}
                                title={w.titulo}
                              >
                                {w.titulo}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="space-y-1">
              <Label>Descrição (opcional)</Label>
              <Textarea value={fDescricao} onChange={(e) => setFDescricao(e.target.value)} rows={2} maxLength={1000} />
            </div>
            {fError && <p className="text-xs text-destructive">{fError}</p>}
            <Button className="w-full" disabled={fSaving} onClick={save}>
              {fSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? "Guardar alterações" : "Marcar e notificar turmas"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
