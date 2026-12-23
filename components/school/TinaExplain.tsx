// components/school/TinaExplain.tsx - Chat "Explicar com a Tina" sobre um apontamento
"use client"

import { useEffect, useRef, useState } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Loader2, Send, Sparkles } from "lucide-react"
import { explainNote } from "./api"
import { dedupeReviewWarning, renderMarkdown } from "./markdown"
import { NoteStatusBadge } from "./NoteStatusBadge"
import type { SchoolNote } from "./types"

interface TinaExplainProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  note: SchoolNote | null
  currentUserName?: string
}

interface ChatMsg {
  role: "user" | "tina"
  text: string
}

const QUICK_ACTIONS: Array<{ label: string; prompt: string }> = [
  { label: "Resumir matéria", prompt: "Resume esta matéria em tópicos curtos, por favor." },
  { label: "Criar 5 perguntas de teste", prompt: "Cria 5 perguntas de teste sobre esta matéria, com as respostas no fim." },
  { label: "Dar mais exemplos", prompt: "Dá mais exemplos práticos sobre esta matéria, por favor." },
]

export function TinaExplain({ open, onOpenChange, note, currentUserName }: TinaExplainProps) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const startedFor = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Ao abrir, pede logo a explicação (a sessão mantém o contexto da aula)
  useEffect(() => {
    if (!open || !note || startedFor.current === note._id) return
    startedFor.current = note._id
    setMsgs([])
    setError(null)
    ask("Explica-me este apontamento da aula, por favor.", true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, note?._id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [msgs, loading])

  const ask = async (question: string, initial = false) => {
    if (!note || loading) return
    if (!initial) {
      setMsgs((prev) => [...prev, { role: "user", text: question }])
      setInput("")
    }
    setLoading(true)
    setError(null)
    try {
      const data = await explainNote(note._id, question)
      setMsgs((prev) => [...prev, { role: "tina", text: data.response }])
    } catch (err: any) {
      setError(err?.message || "A Tina está indisponível")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="px-4 pt-4 pb-3 border-b border-border text-left">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            Explicar com a Tina
          </SheetTitle>
          {note && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-muted-foreground truncate max-w-full">
                {note.disciplina} · {note.titulo}
              </span>
              <NoteStatusBadge status={note.status} />
            </div>
          )}
        </SheetHeader>

        <ScrollArea className="flex-1 px-4 py-3">
          <div className="space-y-3">
            {msgs.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {m.role === "tina" && (
                  <Avatar className="h-7 w-7 flex-shrink-0">
                    <AvatarImage src="/tina.png" alt="Tina" />
                    <AvatarFallback>T</AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={`max-w-[85%] px-3 py-2 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-2xl rounded-br-md whitespace-pre-wrap"
                      : "bg-muted text-foreground rounded-2xl rounded-bl-md"
                  }`}
                >
                  {m.role === "tina" ? renderMarkdown(dedupeReviewWarning(m.text)) : m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex gap-2 justify-start">
                <Avatar className="h-7 w-7 flex-shrink-0">
                  <AvatarImage src="/tina.png" alt="Tina" />
                  <AvatarFallback>T</AvatarFallback>
                </Avatar>
                <div className="bg-muted px-3 py-2 rounded-2xl rounded-bl-md">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              </div>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <div className="p-3 border-t border-border">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {QUICK_ACTIONS.map((a) => (
              <Button
                key={a.label}
                type="button"
                variant="outline"
                size="sm"
                className="whitespace-nowrap flex-shrink-0"
                disabled={loading || !note}
                onClick={() => ask(a.prompt)}
              >
                {a.label}
              </Button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (input.trim()) ask(input.trim())
            }}
          >
            <Input
              placeholder={currentUserName ? `${currentUserName.split(" ")[0]}, tens outra dúvida?` : "Tens outra dúvida?"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              maxLength={2000}
            />
            <Button type="submit" size="icon" disabled={loading || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  )
}
