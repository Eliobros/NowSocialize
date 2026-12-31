"use client"

// Ativação/restauração das conversas privadas 1:1:
// - Criar: PIN de 6 dígitos + frase de recuperação de 12 palavras
//   (mostrada uma vez). O backup cifrado fica no servidor sem poder ser lido.
// - Restaurar: com o PIN ou com a frase, noutro aparelho.
// Sem PIN + sem frase + sem aparelho antigo, o histórico cifrado perde-se
// para sempre — o aviso está explícito antes de criar.

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Lock, ShieldCheck } from "lucide-react"
import { createE2EEWithPin, restoreWithPhrase, restoreWithPin } from "@/lib/e2ee/setup"
import { isValidRecoveryPhrase } from "@/lib/e2ee/core"

interface Props {
  open: boolean
  onClose: () => void
  onReady: () => void
}

type Mode = "choose" | "create-pin" | "show-phrase" | "restore-pin" | "restore-phrase" | "done"

export function E2EESetupDialog({ open, onClose, onReady }: Props) {
  const [mode, setMode] = useState<Mode>("choose")
  const [pin, setPin] = useState("")
  const [pinConfirm, setPinConfirm] = useState("")
  const [phrase, setPhrase] = useState("")
  const [phraseInput, setPhraseInput] = useState("")
  const [confirmedSaved, setConfirmedSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const reset = () => {
    setMode("choose")
    setPin("")
    setPinConfirm("")
    setPhrase("")
    setPhraseInput("")
    setConfirmedSaved(false)
    setError("")
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleCreate = async () => {
    setError("")
    if (!/^\d{6}$/.test(pin)) return setError("O PIN deve ter 6 dígitos.")
    if (pin !== pinConfirm) return setError("Os PINs não coincidem.")
    setBusy(true)
    try {
      const { phrase: generated } = await createE2EEWithPin(pin)
      setPhrase(generated)
      setMode("show-phrase")
    } catch {
      setError("Não foi possível ativar. Tente de novo.")
    } finally {
      setBusy(false)
    }
  }

  const finishPhrase = () => {
    setMode("done")
    onReady()
  }

  const handleRestorePin = async () => {
    setError("")
    if (!/^\d{6}$/.test(pin)) return setError("Introduz o PIN de 6 dígitos.")
    setBusy(true)
    try {
      await restoreWithPin(pin)
      setMode("done")
      onReady()
    } catch {
      setError("PIN incorreto ou backup inexistente.")
    } finally {
      setBusy(false)
    }
  }

  const handleRestorePhrase = async () => {
    setError("")
    if (!isValidRecoveryPhrase(phraseInput)) {
      return setError("Frase inválida: são 12 palavras da lista de recuperação.")
    }
    setBusy(true)
    try {
      await restoreWithPhrase(phraseInput)
      setMode("done")
      onReady()
    } catch {
      setError("Frase incorreta ou backup inexistente.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" strokeWidth={2} />
            Conversas privadas
          </DialogTitle>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {mode === "choose" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Nas conversas 1:1 cifradas, só tu e a outra pessoa conseguem ler as mensagens — nem a
              SocializeNow. Grupos e turmas não são cifrados.
            </p>
            <Button className="w-full" onClick={() => setMode("create-pin")}>
              Ativar neste aparelho
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setMode("restore-pin")}>
              Já ativei noutro aparelho (restaurar)
            </Button>
          </div>
        )}

        {mode === "create-pin" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Cria um PIN de 6 dígitos. Ele protege o backup das tuas chaves quando mudares de
              telemóvel — o PIN nunca sai deste aparelho.
            </p>
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="PIN de 6 dígitos"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="Repete o PIN"
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ""))}
            />
            <Button className="w-full" onClick={handleCreate} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Criar PIN e gerar frase
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setMode("choose")}>
              Voltar
            </Button>
          </div>
        )}

        {mode === "show-phrase" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Guarda esta frase de 12 palavras num lugar seguro (papel, notas). É a tua única
              recuperação se perderes o PIN e este aparelho.{" "}
              <strong>Nem a SocializeNow consegue recuperar as conversas sem ela.</strong>
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {phrase.split(" ").map((word, i) => (
                <span key={i} className="rounded-lg bg-muted px-2 py-1 text-center text-sm font-medium">
                  {i + 1}. {word}
                </span>
              ))}
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmedSaved}
                onChange={(e) => setConfirmedSaved(e.target.checked)}
              />
              Guardei a frase de recuperação
            </label>
            <Button className="w-full" onClick={finishPhrase} disabled={!confirmedSaved}>
              Concluir
            </Button>
          </div>
        )}

        {mode === "restore-pin" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Introduz o PIN que criaste no outro aparelho para restaurar as tuas chaves aqui.
            </p>
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="PIN de 6 dígitos"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            <Button className="w-full" onClick={handleRestorePin} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Restaurar com PIN
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setMode("restore-phrase")}>
              Prefiro usar a frase de 12 palavras
            </Button>
          </div>
        )}

        {mode === "restore-phrase" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Escreve as 12 palavras da tua frase de recuperação, separadas por espaços.
            </p>
            <Input
              placeholder="palavra palavra palavra ..."
              value={phraseInput}
              onChange={(e) => setPhraseInput(e.target.value)}
            />
            <Button className="w-full" onClick={handleRestorePhrase} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Restaurar com a frase
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setMode("choose")}>
              Voltar
            </Button>
          </div>
        )}

        {mode === "done" && (
          <div className="space-y-3 text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-500" strokeWidth={2} />
            <p className="text-sm">Conversas privadas ativas neste aparelho.</p>
            <Button className="w-full" onClick={handleClose}>
              Fechar
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
