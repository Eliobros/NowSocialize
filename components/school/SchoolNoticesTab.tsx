// components/school/SchoolNoticesTab.tsx - Aba Avisos (grupo-escola)
"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Loader2, Megaphone, Plus, Trash2 } from "lucide-react"
import { createNotice, deleteNotice, fetchNotices } from "./api"
import type { SchoolGroup, SchoolNotice } from "./types"

interface SchoolNoticesTabProps {
  group: SchoolGroup
  currentUserId: string
  canPublish: boolean
}

function formatNoticeDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-MZ", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function SchoolNoticesTab({ group, currentUserId, canPublish }: SchoolNoticesTabProps) {
  const [items, setItems] = useState<SchoolNotice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [fTitulo, setFTitulo] = useState("")
  const [fContent, setFContent] = useState("")
  const [fSaving, setFSaving] = useState(false)
  const [fError, setFError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchNotices(group._id))
    } catch (err: any) {
      setError(err?.message || "Falha ao carregar avisos")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group._id])

  const save = async () => {
    if (!fTitulo.trim() || !fContent.trim()) {
      setFError("Título e conteúdo são obrigatórios")
      return
    }
    setFSaving(true)
    setFError(null)
    try {
      await createNotice(group._id, { titulo: fTitulo.trim(), content: fContent.trim() })
      setShowForm(false)
      setFTitulo("")
      setFContent("")
      await load()
    } catch (err: any) {
      setFError(err?.message || "Falha ao publicar")
    } finally {
      setFSaving(false)
    }
  }

  const remove = async (notice: SchoolNotice) => {
    if (!confirm("Apagar este aviso?")) return
    try {
      await deleteNotice(notice._id)
      setItems((prev) => prev.filter((n) => n._id !== notice._id))
    } catch (err: any) {
      alert(err?.message || "Falha ao apagar")
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 p-3 border-b border-border flex-shrink-0">
        <p className="text-sm text-muted-foreground">
          {items.length === 0 ? "Avisos da coordenação" : `${items.length} aviso(s)`}
        </p>
        {canPublish && (
          <Button size="sm" onClick={() => setShowForm(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Novo aviso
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
          {!loading && !error && items.length === 0 && (
            <div className="text-center py-10">
              <Megaphone className="h-10 w-10 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Sem avisos por aqui.</p>
            </div>
          )}
          {items.map((n) => {
            const canDelete = canPublish || String(n.autorId) === currentUserId
            return (
              <Card key={n._id}>
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{n.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        {n.autor?.[0]?.name ? `${n.autor[0].name} · ` : ""}
                        {formatNoticeDate(n.createdAt)}
                      </p>
                    </div>
                    {canDelete && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive flex-shrink-0"
                        onClick={() => remove(n)}
                        title="Apagar aviso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <p className="text-sm whitespace-pre-wrap break-words">{n.content}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </ScrollArea>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Novo aviso</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Título</Label>
              <Input
                placeholder="Ex: Reunião de encarregados na sexta"
                value={fTitulo}
                onChange={(e) => setFTitulo(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="space-y-1">
              <Label>Conteúdo</Label>
              <Textarea
                placeholder="Comunicado para toda a escola..."
                value={fContent}
                onChange={(e) => setFContent(e.target.value)}
                rows={5}
                maxLength={10000}
              />
            </div>
            {fError && <p className="text-xs text-destructive">{fError}</p>}
            <Button className="w-full" disabled={fSaving} onClick={save}>
              {fSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Publicar aviso"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
