// components/school/NoteEditor.tsx - Formulário do escrivão (rascunho auto + fotos)
"use client"

import { useEffect, useRef, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Camera, Loader2, Save, Send, X } from "lucide-react"
import { createNote, updateNote, uploadSchoolFile } from "./api"
import { compressImage, isImageFile } from "./image"
import type { SchoolGroup, SchoolNote } from "./types"

interface NoteEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: SchoolGroup
  editingNote?: SchoolNote | null
  defaultDisciplina?: string
  onSaved: () => void
}

function draftKey(groupId: string) {
  return `note-draft:${groupId}`
}

export function NoteEditor({ open, onOpenChange, group, editingNote, defaultDisciplina, onSaved }: NoteEditorProps) {
  const isEdit = !!editingNote
  const [disciplina, setDisciplina] = useState("")
  const [titulo, setTitulo] = useState("")
  const [content, setContent] = useState("")
  const [aulaTema, setAulaTema] = useState("")
  const [aulaData, setAulaData] = useState("")
  const [images, setImages] = useState<string[]>([])
  const [uploading, setUploading] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Abrir: preencher (edição) ou recuperar rascunho automático (novo)
  useEffect(() => {
    if (!open) return
    setError(null)
    if (editingNote) {
      setDisciplina(editingNote.disciplina)
      setTitulo(editingNote.titulo)
      setContent(editingNote.content)
      setAulaTema(editingNote.aulaRef?.tema || "")
      setAulaData(editingNote.aulaRef?.data ? editingNote.aulaRef.data.slice(0, 10) : "")
      setImages(editingNote.images || [])
    } else {
      try {
        const raw = localStorage.getItem(draftKey(group._id))
        if (raw) {
          const d = JSON.parse(raw)
          setDisciplina(d.disciplina || defaultDisciplina || "")
          setTitulo(d.titulo || "")
          setContent(d.content || "")
          setAulaTema(d.aulaTema || "")
          setAulaData(d.aulaData || "")
          setImages(d.images || [])
          return
        }
      } catch {}
      setDisciplina(defaultDisciplina || "")
      setTitulo("")
      setContent("")
      setAulaTema("")
      setAulaData("")
      setImages([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingNote?._id])

  // Rascunho automático no aparelho (só para apontamento novo)
  useEffect(() => {
    if (!open || isEdit) return
    try {
      localStorage.setItem(
        draftKey(group._id),
        JSON.stringify({ disciplina, titulo, content, aulaTema, aulaData, images })
      )
    } catch {}
  }, [open, isEdit, group._id, disciplina, titulo, content, aulaTema, aulaData, images])

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setError(null)
    for (const file of Array.from(files)) {
      if (!isImageFile(file)) continue
      if (images.length >= 10) {
        setError("Máximo de 10 fotos por apontamento")
        break
      }
      setUploading((n) => n + 1)
      try {
        const compressed = await compressImage(file)
        const data = await uploadSchoolFile(group._id, compressed, "note", file.name)
        setImages((prev) => [...prev, data.url])
      } catch (err: any) {
        setError(err?.message || "Falha ao enviar foto")
      } finally {
        setUploading((n) => n - 1)
      }
    }
    if (fileRef.current) fileRef.current.value = ""
  }

  const save = async (draft: boolean) => {
    if (!disciplina.trim() || !titulo.trim()) {
      setError("Disciplina e título são obrigatórios")
      return
    }
    if (!content.trim() && images.length === 0) {
      setError("Escreva o texto ou junte pelo menos uma foto do caderno")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        disciplina: disciplina.trim(),
        titulo: titulo.trim(),
        content,
        images,
        aulaRef: {
          ...(aulaTema.trim() ? { tema: aulaTema.trim() } : {}),
          ...(aulaData ? { data: new Date(aulaData).toISOString() } : {}),
        },
      }
      if (isEdit && editingNote) {
        await updateNote(group._id, editingNote._id, payload)
      } else {
        await createNote(group._id, { ...payload, draft })
        try {
          localStorage.removeItem(draftKey(group._id))
        } catch {}
      }
      onSaved()
      onOpenChange(false)
    } catch (err: any) {
      setError(err?.message || "Falha ao guardar")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] flex flex-col p-0">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle>{isEdit ? "Editar apontamento" : "Novo apontamento"}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="flex-1 px-4 pb-4">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Disciplina</Label>
                <Input
                  placeholder="Matemática"
                  value={disciplina}
                  onChange={(e) => setDisciplina(e.target.value)}
                  maxLength={60}
                />
              </div>
              <div className="space-y-1">
                <Label>Data da aula</Label>
                <Input type="date" value={aulaData} onChange={(e) => setAulaData(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Título</Label>
              <Input
                placeholder="Ex: Equações do 2.º grau"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="space-y-1">
              <Label>Tema da aula (opcional)</Label>
              <Input
                placeholder="Tema abordado"
                value={aulaTema}
                onChange={(e) => setAulaTema(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="space-y-1">
              <Label>Apontamento</Label>
              <Textarea
                placeholder="Escreva aqui o resumo da aula..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={8}
                maxLength={20000}
              />
            </div>
            <div className="space-y-2">
              <Label>Fotos do caderno ({images.length}/10)</Label>
              {images.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {images.map((url, i) => (
                    <div key={i} className="relative aspect-square">
                      <img src={url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover rounded-md border border-border" />
                      <button
                        type="button"
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                        onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                        aria-label="Remover foto"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                disabled={uploading > 0}
                onClick={() => fileRef.current?.click()}
              >
                {uploading > 0 ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    A enviar {uploading}...
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-2" />
                    Fotografar / escolher fotos
                  </>
                )}
              </Button>
              <p className="text-[11px] text-muted-foreground">
                As fotos são comprimidas no telemóvel antes do envio.
              </p>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            {!isEdit && (
              <p className="text-[11px] text-muted-foreground">
                Rascunho guardado automaticamente neste aparelho.
              </p>
            )}
          </div>
        </ScrollArea>
        <div className="flex gap-2 p-4 pt-2 border-t border-border">
          {!isEdit && (
            <Button variant="outline" className="flex-1" disabled={saving || uploading > 0} onClick={() => save(true)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Rascunho
            </Button>
          )}
          <Button className="flex-1" disabled={saving || uploading > 0} onClick={() => save(false)}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isEdit ? (
              "Guardar"
            ) : (
              <>
                <Send className="h-4 w-4 mr-2" />
                Publicar
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
