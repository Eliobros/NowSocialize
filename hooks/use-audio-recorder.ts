"use client"

import { useState, useRef, useCallback } from "react"
import type { AudioE2EEEnvelope } from "@/lib/audio-e2ee"

// Voz ultra-leve: Opus a 24 kbps, no máximo 2 minutos
const AUDIO_BITS_PER_SECOND = 24000
export const MAX_RECORDING_SECONDS = 120

export interface AudioUploadOptions {
  duration?: number
  // Quando presente, o Blob é o binário cifrado + envelope E2EE
  blob?: Blob
  e2ee?: AudioE2EEEnvelope
}

interface UseAudioRecorderReturn {
  isRecording: boolean
  isPaused: boolean
  recordingTime: number
  audioBlob: Blob | null
  startRecording: () => Promise<void>
  stopRecording: () => void
  pauseRecording: () => void
  resumeRecording: () => void
  uploadAudio: (conversationId: string, opts?: AudioUploadOptions) => Promise<string | null>
  resetRecording: () => void
}

export function useAudioRecorder(): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef<number>(0)
  const audioTypeRef = useRef<string>("audio/webm")
  // Parada sem deps (usada pelo corte automático — evita stale closure)
  const finishStopRef = useRef<() => void>(() => {})

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // Compatibilidade entre navegadores: Safari não suporta WebM/Opus
      const supportedType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
            ? "audio/ogg;codecs=opus"
            : ""
      audioTypeRef.current = supportedType || "audio/webm"

      let mediaRecorder: MediaRecorder
      try {
        mediaRecorder = supportedType
          ? new MediaRecorder(stream, { mimeType: supportedType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND })
          : new MediaRecorder(stream, { audioBitsPerSecond: AUDIO_BITS_PER_SECOND })
      } catch {
        // Fallback seguro: alguns navegadores rejeitam o bitrate explícito
        mediaRecorder = supportedType
          ? new MediaRecorder(stream, { mimeType: supportedType })
          : new MediaRecorder(stream)
      }
      mediaRecorderRef.current = mediaRecorder

      const chunks: Blob[] = []
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mediaRecorder.mimeType || audioTypeRef.current || "audio/webm" })
        setAudioBlob(blob)

        // Stop all tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop())
          streamRef.current = null
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
      setIsPaused(false)
      setRecordingTime(0)
      startTimeRef.current = Date.now()

      // Timer com corte automático aos 120 segundos
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000)
        setRecordingTime(elapsed)
        if (elapsed >= MAX_RECORDING_SECONDS) {
          finishStopRef.current()
        }
      }, 1000)
    } catch (error) {
      console.error("Erro ao iniciar gravação:", error)
      throw new Error("Não foi possível acessar o microfone")
    }
  }, [])

  const finishStop = useCallback(() => {
    if (mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop()
    }
    setIsRecording(false)
    setIsPaused(false)

    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])
  finishStopRef.current = finishStop

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      finishStop()
    }
  }, [isRecording, finishStop])

  const pauseRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording && !isPaused) {
      mediaRecorderRef.current.pause()
      setIsPaused(true)

      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [isRecording, isPaused])

  const resumeRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording && isPaused) {
      mediaRecorderRef.current.resume()
      setIsPaused(false)
      startTimeRef.current = Date.now() - (recordingTime * 1000)

      timerRef.current = setInterval(() => {
        setRecordingTime(Math.floor((Date.now() - startTimeRef.current) / 1000))
      }, 1000)
    }
  }, [isRecording, isPaused, recordingTime])

  // Envia pela rota /api/audio-upload, que guarda o storage E cria a
  // mensagem com socket + metadados (antes o arquivo ficava órfão)
  const uploadAudio = useCallback(async (
    conversationId: string,
    opts?: AudioUploadOptions
  ): Promise<string | null> => {
    const blob = opts?.blob || audioBlob
    if (!blob) {
      throw new Error("Nenhum áudio gravado")
    }

    const token = localStorage.getItem("token")
    if (!token) {
      throw new Error("Sessão expirada")
    }

    const formData = new FormData()
    formData.append("file", blob)
    formData.append("conversationId", conversationId)
    formData.append("duration", String(opts?.duration ?? 0))
    formData.append("mime", (blob.type || "audio/webm").split(";")[0])
    if (opts?.e2ee) {
      formData.append("e2ee", "1")
      formData.append("iv", opts.e2ee.iv)
      formData.append("keyForRecipient", opts.e2ee.keyForRecipient)
      formData.append("keyForSender", opts.e2ee.keyForSender)
      formData.append("recipientId", opts.e2ee.recipientId)
    }

    const res = await fetch("/api/audio-upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data?.error || "Erro ao fazer upload do áudio")
    }

    const data = await res.json()
    return data.audioUrl ?? null
  }, [audioBlob])

  const resetRecording = useCallback(() => {
    setIsRecording(false)
    setIsPaused(false)
    setRecordingTime(0)
    setAudioBlob(null)

    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    mediaRecorderRef.current = null
  }, [])

  return {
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
  }
}
