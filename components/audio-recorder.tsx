// components/audio-recorder.tsx - Gravação ultra-leve (E2EE em chats 1-para-1)
"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Mic, Square, Pause, Play, Trash2, Send, Lock, LockOpen } from "lucide-react"
import { MAX_RECORDING_SECONDS, useAudioRecorder } from "@/hooks/use-audio-recorder"
import { encryptAudio, ensureOwnKeys, getRecipientPublicKey } from "@/lib/audio-e2ee"

interface AudioRecorderProps {
  conversationId: string
  onAudioSent: (audioUrl: string) => void
  onCancel: () => void
  // Presente só em chat direto → tenta E2EE; grupos usam envio aberto
  directRecipientId?: string
}

export function AudioRecorder({ conversationId, onAudioSent, onCancel, directRecipientId }: AudioRecorderProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [e2eeReady, setE2eeReady] = useState<boolean | null>(null)
  const {
    isRecording,
    isPaused,
    recordingTime,
    audioBlob,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    uploadAudio,
    resetRecording,
  } = useAudioRecorder()

  // Pré-verifica as chaves quando há áudio pronto em chat direto
  useEffect(() => {
    if (!audioBlob || !directRecipientId) {
      setE2eeReady(null)
      return
    }
    let cancelled = false
    const check = async () => {
      const [own, recipient] = await Promise.all([
        ensureOwnKeys(),
        getRecipientPublicKey(directRecipientId),
      ])
      if (!cancelled) setE2eeReady(!!(own && recipient))
    }
    check()
    return () => {
      cancelled = true
    }
  }, [audioBlob, directRecipientId])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const handleStartRecording = async () => {
    try {
      await startRecording()
    } catch (error) {
      alert("Erro ao acessar microfone. Verifique as permissões.")
    }
  }

  const handleSendAudio = async () => {
    if (!audioBlob) return

    setIsUploading(true)
    try {
      // Chat direto: cifra com chave efêmera antes do upload
      if (directRecipientId) {
        const [own, recipientKey] = await Promise.all([
          ensureOwnKeys(),
          getRecipientPublicKey(directRecipientId),
        ])
        if (own && recipientKey) {
          const { cipherBlob, envelope } = await encryptAudio(
            audioBlob,
            recipientKey,
            own.publicKey,
            directRecipientId
          )
          const audioUrl = await uploadAudio(conversationId, {
            blob: cipherBlob,
            e2ee: envelope,
            duration: recordingTime,
          })
          if (audioUrl) {
            onAudioSent(audioUrl)
            resetRecording()
          }
          return
        }
        // Sem chaves do outro lado: segue aberto para não quebrar a voz
      }

      const audioUrl = await uploadAudio(conversationId, { duration: recordingTime })
      if (audioUrl) {
        onAudioSent(audioUrl)
        resetRecording()
      }
    } catch (error: any) {
      alert(error?.message || "Erro ao enviar áudio. Tente novamente.")
    } finally {
      setIsUploading(false)
    }
  }

  const handleCancel = () => {
    resetRecording()
    onCancel()
  }

  const remaining = MAX_RECORDING_SECONDS - recordingTime

  return (
    <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
      {!isRecording && !audioBlob ? (
        // Initial state - start recording
        <Button
          onClick={handleStartRecording}
          size="sm"
          className="bg-red-500 hover:bg-red-600"
        >
          <Mic className="h-4 w-4" />
        </Button>
      ) : isRecording ? (
        // Recording state
        <>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            <span className="text-sm font-mono">{formatTime(recordingTime)}</span>
            {remaining <= 15 && (
              <span className="text-[11px] text-red-600 font-medium">{remaining}s</span>
            )}
          </div>

          <Button
            onClick={isPaused ? resumeRecording : pauseRecording}
            size="sm"
            variant="outline"
          >
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </Button>

          <Button
            onClick={stopRecording}
            size="sm"
            variant="outline"
          >
            <Square className="h-4 w-4" />
          </Button>
        </>
      ) : (
        // Audio recorded - send or cancel
        <>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full" />
            <span className="text-sm font-mono">{formatTime(recordingTime)}</span>
            {directRecipientId && e2eeReady !== null && (
              <span
                className={`flex items-center gap-1 text-[11px] font-medium ${e2eeReady ? "text-emerald-600" : "text-amber-600"}`}
                title={e2eeReady ? "Protegido ponta a ponta" : "Sem chaves do destinatário — segue aberto"}
              >
                {e2eeReady ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                {e2eeReady ? "E2EE" : "Aberto"}
              </span>
            )}
          </div>

          <Button
            onClick={handleSendAudio}
            size="sm"
            disabled={isUploading}
            className="bg-green-500 hover:bg-green-600"
          >
            {isUploading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>

          <Button
            onClick={handleCancel}
            size="sm"
            variant="outline"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  )
}
