// components/school/SchoolNotesTab.tsx - Aba Apontamentos Oficiais
"use client"

import { useEffect, useMemo, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  BadgeCheck,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Undo2,
  X,
} from "lucide-react"
import { fetchNote, fetchNotes, validateNote } from "./api"
import { NoteEditor } from "./NoteEditor"
import { TinaExplain } from "./TinaExplain"
import { NoteStatusBadge } from "./NoteStatusBadge"
import type { SchoolGroup, SchoolNote, SchoolRole } from "./types"

interface SchoolNotesTabProps {
  group: SchoolGroup
  currentUserId: string
  myRole?: SchoolRole
  currentUserName?: string
  initialNoteId?: string | null
  onConsumeInitial?: () => void
}

function copiedKey(noteId: string) {
  return `copied:${noteId}`
}

function loadCopied(noteId: string): number[] {
  try {
    return JSON.parse(localStorage.getItem(copiedKey(noteId)) || "[]")
  } catch {
    return []
  }
}

function formatAulaDate(iso?: string): string {
  if (!iso) return ""
  return new Date(iso).toLocaleDateString("pt-MZ", { day: "2-digit", month: "2-digit" })
}

export function SchoolNotesTab({
  group,
  currentUserId,
  myRole,
  currentUserName,
  initialNoteId,
  onConsumeInitial,
}: SchoolNotesTabProps) {
  const [notes, setNotes] = useState<SchoolNote[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [disciplina, setDisciplina] = useState("all")
  const [search, setSearch] = useState("")
  const [detail, setDetail] = useState<SchoolNote | null>(null)
  const [copied, setCopied] = useState<number[]>([])
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [showEditor, setShowEditor] = useState(false)
  const [editing, setEditing] = useState<SchoolNote | null>(null)
  const [tinaNote, setTinaNote] = useState<SchoolNote | null>(null)
  const [validating, setValidating] = useState(false)

  const isEscrivao = myRole === "escrivao"
  const isProfessor = myRole === "professor"
  const isPrivileged = myRole === "professor" || myRole === "coordenador"

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setNotes(await fetchNotes(group._id))
    } catch (err: any) {
      setError(err?.message || "Falha ao carregar apontamentos")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group._id])

  // Deep-link de notificação: abrir o apontamento direto
  useEffect(() => {
    if (!initialNoteId) return
    const found = notes.find((n) => n._id === initialNoteId)
    if (found) {
      openDetail(found)
      onConsumeInitial?.()
    } else if (!loading) {
      fetchNote(group._id, initialNoteId)
        .then((n) => {
          openDetail(n)
          onConsumeInitial?.()
        })
        .catch(() => onConsumeInitial?.())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNoteId, loading])

  const disciplinas = useMemo(
    () => [...new Set(notes.map((n) => n.disciplina))].sort(),
    [notes]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return notes.filter((n) => {
      if (disciplina !== "all" && n.disciplina !== disciplina) return false
      if (!q) return true
      return (
        n.titulo.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.aulaRef?.tema?.toLowerCase().includes(q)
      )
    })
  }, [notes, disciplina, search])

  const openDetail = (note: SchoolNote) => {
    setDetail(note)
    setCopied(loadCopied(note._id))
    setLightbox(null)
  }

  const toggleParagraph = (idx: number) => {
    if (!detail) return
    setCopied((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
      try {
        localStorage.setItem(copiedKey(detail._id), JSON.stringify(next))
      } catch {}
      return next
    })
  }

  const handleValidate = async (action: "validate" | "reject") => {
    if (!detail) return
    if (action === "reject" && !confirm("Devolver este apontamento ao escrivão para correção?")) return
    setValidating(true)
    try {
      await validateNote(group._id, detail._id, action)
      const updated = await fetchNote(group._id, detail._id)
      setDetail(updated)
      setNotes((prev) => prev.map((n) => (n._id === updated._id ? updated : n)))
    } catch (err: any) {
      alert(err?.message || "Falha na validação")
    } finally {
      setValidating(false)
    }
  }

  const paragraphs = useMemo(() => {
    if (!detail?.content) return []
    return detail.content.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  }, [detail])

  const canEditDetail =
    detail &&
    (detail.autorEscrivaoId === currentUserId || isPrivileged)

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Filtros */}
      <div className="flex gap-2 p-3 border-b border-border flex-shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar apontamento..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={disciplina} onValueChange={setDisciplina}>
          <SelectTrigger className="w-[130px]">
            <SelectValue placeholder="Disciplina" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {disciplinas.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isEscrivao && (
          <Button
            size="icon"
            onClick={() => {
              setEditing(null)
              setShowEditor(true)
            }}
            title="Novo apontamento"
          >
            <Plus className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Lista */}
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
          {!loading && !error && filtered.length === 0 && (
            <div className="text-center py-10">
              <BookOpen className="h-10 w-10 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Sem apontamentos por aqui.</p>
            </div>
          )}
          {filtered.map((note) => (
            <Card key={note._id} className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => openDetail(note)}>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{note.titulo}</p>
                    <p className="text-xs text-muted-foreground">
                      {note.disciplina}
                      {note.aulaRef?.data ? ` · Aula de ${formatAulaDate(note.aulaRef.data)}` : ""}
                    </p>
                  </div>
                  <NoteStatusBadge status={note.status} />
                </div>
                {note.content && (
                  <p className="text-sm text-muted-foreground line-clamp-2">{note.content}</p>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Avatar className="h-5 w-5">
                      <AvatarImage src={note.autor?.[0]?.avatar} />
                      <AvatarFallback className="text-[9px]">
                        {(note.autor?.[0]?.name || "E").slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs text-muted-foreground truncate max-w-[140px]">
                      {note.autor?.[0]?.name || "Escrivão"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {note.images?.length > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Camera className="h-3.5 w-3.5" />
                        {note.images.length}
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </ScrollArea>

      {/* Detalhe + Copiar no Caderno */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] flex flex-col p-0">
          {detail && (
            <>
              <DialogHeader className="px-4 pt-4 pb-2 text-left">
                <div className="flex items-start justify-between gap-2 pr-6">
                  <div className="min-w-0">
                    <DialogTitle className="text-base leading-snug">{detail.titulo}</DialogTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {detail.disciplina}
                      {detail.aulaRef?.data ? ` · Aula de ${formatAulaDate(detail.aulaRef.data)}` : ""}
                      {detail.aulaRef?.tema ? ` · ${detail.aulaRef.tema}` : ""}
                    </p>
                  </div>
                  <NoteStatusBadge status={detail.status} />
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={detail.autor?.[0]?.avatar} />
                    <AvatarFallback className="text-[9px]">
                      {(detail.autor?.[0]?.name || "E").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs text-muted-foreground">
                    {detail.autor?.[0]?.name || "Escrivão"}
                    {detail.validador?.[0]?.name ? ` · revisto por ${detail.validador[0].name}` : ""}
                  </span>
                </div>
                {detail.status === "rejeitado" && detail.rejectionReason && (
                  <p className="text-xs text-destructive bg-destructive/10 rounded-md px-2 py-1.5">
                    Pedido do professor: {detail.rejectionReason}
                  </p>
                )}
              </DialogHeader>

              <ScrollArea className="flex-1 px-4 min-h-0">
                <div className="space-y-3 pb-4">
                  {/* Galeria */}
                  {detail.images?.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      {detail.images.map((url, i) => (
                        <button key={i} type="button" onClick={() => setLightbox(i)} className="aspect-square">
                          <img
                            src={url}
                            alt={`Foto do caderno ${i + 1}`}
                            className="h-full w-full object-cover rounded-md border border-border"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Checklist de cópia */}
                  {paragraphs.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-xs font-semibold flex items-center gap-1.5">
                          <ListChecks className="h-3.5 w-3.5" />
                          Copiar no caderno
                        </p>
                        <span className="text-[11px] text-muted-foreground">
                          {copied.length}/{paragraphs.length} copiados
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mb-2">
                        Toca nos parágrafos que já copiaste.
                      </p>
                      <div className="space-y-1.5">
                        {paragraphs.map((p, i) => {
                          const done = copied.includes(i)
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => toggleParagraph(i)}
                              className={`w-full text-left text-sm leading-relaxed px-3 py-2 rounded-md border transition-colors ${
                                done
                                  ? "bg-emerald-500/10 border-emerald-500/30 text-muted-foreground line-through"
                                  : "bg-card border-border"
                              }`}
                            >
                              <span className="flex gap-2">
                                <span
                                  className={`mt-0.5 h-4 w-4 flex-shrink-0 rounded border flex items-center justify-center ${
                                    done ? "bg-emerald-600 border-emerald-600 text-white" : "border-muted-foreground/40"
                                  }`}
                                >
                                  {done && <Check className="h-3 w-3" />}
                                </span>
                                <span>{p}</span>
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>

              <div className="flex flex-wrap gap-2 p-3 border-t border-border">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 min-w-[140px]"
                  onClick={() => setTinaNote(detail)}
                >
                  <Sparkles className="h-4 w-4 mr-1.5" />
                  Explicar com a Tina
                </Button>
                {canEditDetail && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(detail)
                      setShowEditor(true)
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-1.5" />
                    Editar
                  </Button>
                )}
                {isProfessor && (detail.status === "pendente" || detail.status === "rascunho") && (
                  <Button size="sm" disabled={validating} onClick={() => handleValidate("validate")}>
                    {validating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <BadgeCheck className="h-4 w-4 mr-1.5" />
                        Validar
                      </>
                    )}
                  </Button>
                )}
                {isProfessor && detail.status === "pendente" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={validating}
                    onClick={() => handleValidate("reject")}
                  >
                    <Undo2 className="h-4 w-4 mr-1.5" />
                    Devolver
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Zoom da foto */}
      <Dialog open={lightbox !== null} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-3xl p-2 bg-black border-black">
          <DialogHeader className="sr-only">
            <DialogTitle>Foto do caderno ampliada</DialogTitle>
          </DialogHeader>
          {detail && lightbox !== null && detail.images[lightbox] && (
            <div className="relative">
              <img
                src={detail.images[lightbox]}
                alt="Foto do caderno ampliada"
                className="w-full max-h-[80dvh] object-contain rounded"
              />
              <button
                type="button"
                className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                onClick={() => setLightbox(null)}
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
              {detail.images.length > 1 && (
                <>
                  <button
                    type="button"
                    className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                    onClick={() => setLightbox((lightbox - 1 + detail.images.length) % detail.images.length)}
                    aria-label="Anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                    onClick={() => setLightbox((lightbox + 1) % detail.images.length)}
                    aria-label="Seguinte"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] text-white bg-black/60 px-2 py-0.5 rounded-full">
                    {lightbox + 1}/{detail.images.length}
                  </span>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Editor */}
      {(isEscrivao || isPrivileged) && (
        <NoteEditor
          open={showEditor}
          onOpenChange={setShowEditor}
          group={group}
          editingNote={editing}
          defaultDisciplina={disciplina !== "all" ? disciplina : undefined}
          onSaved={async () => {
            await load()
            setDetail(null)
          }}
        />
      )}

      {/* Tina */}
      <TinaExplain
        open={!!tinaNote}
        onOpenChange={(o) => !o && setTinaNote(null)}
        note={tinaNote}
        currentUserName={currentUserName}
      />

      {/* Selo de filtro ativo */}
      {disciplina !== "all" && (
        <div className="px-3 pb-2 flex-shrink-0">
          <Badge variant="secondary" className="gap-1">
            {disciplina}
            <button type="button" onClick={() => setDisciplina("all")} aria-label="Limpar filtro">
              <X className="h-3 w-3" />
            </button>
          </Badge>
        </div>
      )}
    </div>
  )
}
