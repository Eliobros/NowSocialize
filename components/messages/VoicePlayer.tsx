// components/messages/VoicePlayer.tsx - Player de voz (aberto ou E2EE)
"use client"

import { useState } from "react"
import { Loader2, Lock, LockOpen } from "lucide-react"
import { decryptAudioMessage, getCachedAudioUrl } from "@/lib/audio-e2ee"
import type { Message } from "@/types/message"

interface VoicePlayerProps {
  message: Message
  currentUserId: string
  coloredBubble: boolean
}

export function VoicePlayer({ message, currentUserId, coloredBubble }: VoicePlayerProps) {
  const [localUrl, setLocalUrl] = useState<string | undefined>(() =>
    getCachedAudioUrl(message._id)
  )
  const [decrypting, setDecrypting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!message.audioUrl) return null

  // Áudio aberto (grupos ou fallback): reprodução direta
  if (!message.audioE2EE) {
    return (
      <div className="mb-1.5">
        <div className={`flex items-center gap-2 ${coloredBubble ? "text-white/90" : "text-foreground"}`}>
          <span className="text-base">🎤</span>
          <span className="text-xs font-medium">Mensagem de voz</span>
        </div>
        <audio
          controls
          preload="metadata"
          src={message.audioUrl}
          className="mt-1 w-full max-w-[240px] h-10 rounded-lg"
        />
      </div>
    )
  }

  // Áudio E2EE: descriptografa em memória após o toque (poupa dados)
  const unlock = async () => {
    if (decrypting || localUrl) return
    setDecrypting(true)
    setError(null)
    try {
      const url = await decryptAudioMessage(
        message._id,
        message.audioUrl!,
        message.audioE2EE!,
        message.sender._id
      )
      setLocalUrl(url)
    } catch (err: any) {
      setError(err?.message || "Não foi possível descriptografar")
    } finally {
      setDecrypting(false)
    }
  }

  return (
    <div className="mb-1.5">
      <div className={`flex items-center gap-2 ${coloredBubble ? "text-white/90" : "text-foreground"}`}>
        <Lock className="h-3.5 w-3.5" />
        <span className="text-xs font-medium">Mensagem de voz protegida</span>
      </div>
      {localUrl ? (
        <audio
          controls
          preload="metadata"
          src={localUrl}
          className="mt-1 w-full max-w-[240px] h-10 rounded-lg"
        />
      ) : (
        <button
          type="button"
          onClick={unlock}
          disabled={decrypting}
          className={`mt-1.5 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
            coloredBubble
              ? "bg-white/15 text-white hover:bg-white/25"
              : "bg-primary/10 text-primary hover:bg-primary/20"
          }`}
        >
          {decrypting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Descriptografando...
            </>
          ) : (
            <>
              <LockOpen className="h-3.5 w-3.5" />
              Tocar áudio seguro
            </>
          )}
        </button>
      )}
      {error && (
        <p className={`mt-1 text-[11px] ${coloredBubble ? "text-white/80" : "text-destructive"}`}>
          {error}
        </p>
      )}
    </div>
  )
}
