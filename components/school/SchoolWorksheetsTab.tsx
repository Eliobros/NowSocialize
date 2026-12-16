// components/school/SchoolWorksheetsTab.tsx - Aba Banco de Fichas Multi-turma
"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Download, ExternalLink, FileText, Loader2, Plus, Trash2, Upload } from "lucide-react"
import { createWorksheet, deleteWorksheet, fetchWorksheets, uploadSchoolFile } from "./api"
import { compressImage, isImageFile } from "./image"
import { TurmaChips } from "./TurmaChips"
import type { SchoolGroup, SchoolRole, SchoolWorksheet } from "./types"

interface SchoolWorksheetsTabProps {
  group: SchoolGroup
  currentUserId: string
  myRole?: SchoolRole
}

export function SchoolWorksheetsTab({ group, myRole }: SchoolWorksheetsTabProps) {
  const [items, setItems] = useState<SchoolWorksheet[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [disciplina, setDisciplina] = useState("all")
  const [showPublish, setShowPublish] = useState(false)

  // Form
  const [fDisciplina, setFDisciplina] = useState("")
  const [fTitulo, setFTitulo] = useState("")
  const [fDescricao, setFDescricao] = useState("")
  const [fTurmas, setFTurmas] = useState<string[]>([])
  const [fFileName, setFFileName] = useState("")
  const [fFileUrl, setFFileUrl] = useState("")
  const [fUploading, setFUploading] = useState(false)
  const [fSaving, setFSaving] = useState(false)
  const [fError, setFError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const canPublish = myRole === "professor" || myRole === "coordenador"

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchWorksheets(group._id))
    } catch (err: any) {
      setError(err?.message || "Falha ao carregar fichas")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group._id])

  const disciplinas = useMemo(
    () => [...new Set(items.map((w) => w.disciplina))].sort(),
    [items]
  )

  const filtered = disciplina === "all" ? items : items.filter((w) => w.disciplina === disciplina)

  const openPublish = () => {
    setFDisciplina("")
    setFTitulo("")
    setFDescricao("")
    setFTurmas(group.school?.turma ? [group.school.turma] : [])
    setFFileName("")
    setFFileUrl("")
    setFError(null)
    setShowPublish(true)
  }

  const handleFile = async (file: File | null) => {
    if (!file) return
    setFError(null)
    setFUploading(true)
    try {
      const payload = isImageFile(file) ? await compressImage(file) : file
      const data = await uploadSchoolFile(group._id, payload, "worksheet", file.name)
      setFFileUrl(data.url)
      setFFileName(file.name)
    } catch (err: any) {
      setFError(err?.message || "Falha ao enviar ficheiro")
    } finally {
      setFUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const save = async () => {
    if (!fDisciplina.trim() || !fTitulo.trim() || !fFileUrl) {
      setFError("Disciplina, título e ficheiro são obrigatórios")
      return
    }
    if (fTurmas.length === 0) {
      setFError("Indique pelo menos uma turma-alvo")
      return
    }
    setFSaving(true)
    setFError(null)
    try {
      await createWorksheet(group._id, {
        disciplina: fDisciplina.trim(),
        turmasAlvo: fTurmas,
        titulo: fTitulo.trim(),
        descricao: fDescricao.trim(),
        fileUrl: fFileUrl,
        fileName: fFileName,
      })
      setShowPublish(false)
      await load()
    } catch (err: any) {
      setFError(err?.message || "Falha ao publicar")
    } finally {
      setFSaving(false)
    }
  }

  const remove = async (id: string) => {
    if (!confirm("Apagar esta ficha? Ela some de todas as turmas-alvo.")) return
    try {
      await deleteWorksheet(id)
      setItems((prev) => prev.filter((w) => w._id !== id))
    } catch (err: any) {
      alert(err?.message || "Falha ao apagar")
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex gap-2 p-3 border-b border-border flex-shrink-0">
        <Select value={disciplina} onValueChange={setDisciplina}>
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Filtrar por disciplina" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as disciplinas</SelectItem>
            {disciplinas.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canPublish && (
          <Button onClick={openPublish} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Publicar</span>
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
          {!loading && !error && filtered.length === 0 && (
            <div className="text-center py-10">
              <FileText className="h-10 w-10 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Sem fichas por aqui.</p>
            </div>
          )}
          {filtered.map((w) => (
            <Card key={w._id}>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{w.titulo}</p>
                    <p className="text-xs text-muted-foreground">
                      {w.disciplina}
                      {w.autor?.[0]?.name ? ` · ${w.autor[0].name}` : ""}
                    </p>
                  </div>
                  {canPublish && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive flex-shrink-0"
                      onClick={() => remove(w._id)}
                      title="Apagar ficha"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {w.descricao && (
                  <p className="text-sm text-muted-foreground line-clamp-2">{w.descricao}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {w.turmasAlvo.map((t) => (
                    <Badge key={t} variant="secondary">
                      {t}
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => window.open(w.fileUrl, "_blank")}
                  >
                    <ExternalLink className="h-4 w-4 mr-1.5" />
                    Abrir
                  </Button>
                  <a
                    href={w.fileUrl}
                    download={w.fileName || "ficha"}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1"
                  >
                    <Button size="sm" variant="outline" className="w-full">
                      <Download className="h-4 w-4 mr-1.5" />
                      Baixar
                    </Button>
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </ScrollArea>

      {/* Publicar */}
      <Dialog open={showPublish} onOpenChange={setShowPublish}>
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Publicar ficha</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Disciplina</Label>
              <Input
                placeholder="Matemática"
                value={fDisciplina}
                onChange={(e) => setFDisciplina(e.target.value)}
                maxLength={60}
              />
            </div>
            <div className="space-y-1">
              <Label>Título</Label>
              <Input
                placeholder="Ex: Ficha 3 — Funções"
                value={fTitulo}
                onChange={(e) => setFTitulo(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="space-y-1">
              <Label>Descrição (opcional)</Label>
              <Textarea
                placeholder="Instruções para os alunos..."
                value={fDescricao}
                onChange={(e) => setFDescricao(e.target.value)}
                rows={2}
                maxLength={1000}
              />
            </div>
            <TurmaChips value={fTurmas} onChange={setFTurmas} label="Turmas-alvo" />
            <div className="space-y-1.5">
              <Label>Ficheiro (PDF ou imagem)</Label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={fUploading}
                onClick={() => fileRef.current?.click()}
              >
                {fUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />A enviar...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    {fFileName || "Escolher ficheiro"}
                  </>
                )}
              </Button>
            </div>
            {fError && <p className="text-xs text-destructive">{fError}</p>}
            <Button className="w-full" disabled={fSaving || fUploading} onClick={save}>
              {fSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Publicar ficha"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
