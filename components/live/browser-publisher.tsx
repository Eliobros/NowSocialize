// Publicação direto da câmera (WHIP/WebRTC) para o MediaMTX — sem OBS.
// O browser não fala RTMP: publica por WHIP no mesmo caminho da streamKey
// e a autenticação (mtmx-auth) valida como valida o RTMP.
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Loader2, Mic, MicOff, RefreshCcw, Square, Video, VideoOff } from "lucide-react"
import { toast } from "@/components/ui/use-toast"

const WHIP_TEMPLATE = process.env.NEXT_PUBLIC_LIVE_WHIP_TEMPLATE || ""
const RTMP_URL = process.env.NEXT_PUBLIC_LIVE_RTMP_URL || ""

function whipUrlFor(streamKey: string): string | null {
  if (WHIP_TEMPLATE) return WHIP_TEMPLATE.replace("{streamKey}", streamKey)
  if (!RTMP_URL) return null
  try {
    const rtmp = new URL(RTMP_URL)
    const path = rtmp.pathname.replace(/\/+$/, "")
    return `https://${rtmp.host}${path}/${streamKey}/whip`
  } catch {
    return null
  }
}

interface BrowserPublisherProps {
  streamKey: string | null
  onPublished: () => void
  onStopped: () => void
}

type PublishState = "preview" | "connecting" | "live" | "error"

export function BrowserPublisher({ streamKey, onPublished, onStopped }: BrowserPublisherProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const resourceRef = useRef<string | null>(null)
  const [state, setState] = useState<PublishState>("preview")
  const [error, setError] = useState("")
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user")
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const startPreview = useCallback(
    async (facing: "user" | "environment") => {
      stopTracks()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      })
      streamRef.current = stream
      stream.getAudioTracks().forEach((t) => (t.enabled = micOn))
      stream.getVideoTracks().forEach((t) => (t.enabled = camOn))
      if (videoRef.current) videoRef.current.srcObject = stream
    },
    [stopTracks, micOn, camOn]
  )

  useEffect(() => {
    startPreview(facingMode).catch(() => {
      setError("Não foi possível aceder à câmera/microfone. Verifica as permissões do browser.")
      setState("error")
    })
    return () => {
      pcRef.current?.close()
      stopTracks()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!startedAt) return
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [startedAt])

  const handleSwitchCamera = async () => {
    const next = facingMode === "user" ? "environment" : "user"
    setFacingMode(next)
    if (state === "live") return // durante a live, mantém a câmera atual
    try {
      await startPreview(next)
    } catch {
      toast({ title: "Não foi possível trocar a câmera", variant: "destructive" })
    }
  }

  const toggleMic = () => {
    const next = !micOn
    setMicOn(next)
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next))
  }

  const toggleCam = () => {
    const next = !camOn
    setCamOn(next)
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next))
  }

  const handleGoLive = async () => {
    const url = streamKey ? whipUrlFor(streamKey) : null
    if (!url) {
      setError("Servidor de mídia ainda sem WHIP configurado (NEXT_PUBLIC_LIVE_WHIP_TEMPLATE).")
      setState("error")
      return
    }
    if (!streamRef.current) return
    setState("connecting")
    setError("")
    try {
      const pc = new RTCPeerConnection()
      pcRef.current = pc
      for (const track of streamRef.current.getTracks()) {
        const sender = pc.addTrack(track, streamRef.current)
        if (track.kind === "video") {
          try {
            const params = sender.getParameters()
            params.encodings = [{ maxBitrate: 2_000_000 }]
            await sender.setParameters(params)
          } catch {
            // bitrate é best-effort
          }
        }
      }

      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: offer.sdp || "",
      })
      if (!res.ok) {
        const detail = await res.text().catch(() => "")
        throw new Error(`WHIP ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ""}`)
      }
      const answerSdp = await res.text()
      // O MediaMTX pode devolver Location relativo — resolver contra o URL
      // WHIP para o DELETE de paragem ir ao servidor de mídia, não à app.
      const location = res.headers.get("Location")
      resourceRef.current = location ? new URL(location, url).toString() : null
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp })

      setState("live")
      setStartedAt(Date.now())
      onPublished()
      toast({ title: "Estás ao vivo!", description: "A transmitir direto da câmera." })
    } catch (err) {
      console.error("WHIP publish error:", err)
      pcRef.current?.close()
      pcRef.current = null
      setError(
        err instanceof Error && err.message.startsWith("WHIP")
          ? `Servidor de mídia recusou a publicação (${err.message}).`
          : "Falha ao ligar ao servidor de mídia. Verifica a ligação e tenta de novo.",
      )
      setState("error")
    }
  }

  const handleStop = async () => {
    try {
      if (resourceRef.current) {
        await fetch(resourceRef.current, { method: "DELETE" }).catch(() => {})
        resourceRef.current = null
      }
    } finally {
      pcRef.current?.close()
      pcRef.current = null
      setStartedAt(null)
      setElapsed(0)
      setState("preview")
      onStopped()
    }
  }

  const formatElapsed = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} autoPlay playsInline muted className="aspect-video w-full object-cover" />
        {state === "live" && (
          <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            AO VIVO {formatElapsed(elapsed)}
          </span>
        )}
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="icon" onClick={toggleMic} title={micOn ? "Silenciar" : "Ativar microfone"}>
          {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="outline" size="icon" onClick={toggleCam} title={camOn ? "Desligar câmera" : "Ligar câmera"}>
          {camOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="outline" size="icon" onClick={handleSwitchCamera} title="Trocar câmera">
          <RefreshCcw className="h-4 w-4" />
        </Button>

        {state !== "live" ? (
          <Button type="button" onClick={handleGoLive} disabled={state === "connecting" || !streamKey} className="flex-1 bg-red-600 hover:bg-red-700">
            {state === "connecting" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Video className="mr-2 h-4 w-4" />}
            Iniciar transmissão
          </Button>
        ) : (
          <Button type="button" variant="destructive" onClick={handleStop} className="flex-1">
            <Square className="mr-2 h-4 w-4" />
            Terminar transmissão
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Transmissão direta do browser (sem OBS). Mantém esta aba aberta enquanto estiveres ao vivo.
      </p>
    </div>
  )
}
