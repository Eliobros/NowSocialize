"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Heart, Loader2, MessageCircle, Send, Share, Volume2, VolumeX, X } from "lucide-react"
import { RichText } from "@/components/RichText"
import Link from "next/link"
import { VerifiedBadge } from "@/components/verified-badge"
import { useState, useRef, useEffect } from "react"

interface Reel {
  _id: string
  videoUrl: string
  content: string
  author: {
    _id: string
    name: string
    username: string
    avatar?: string
    isVerified?: boolean
    badgeType?: string
  }
  createdAt: string
  likes: number
  commentsCount: number
  likedByUser: boolean
  viewedByUser: boolean
  duration: number
}

interface ReelCardProps {
  reel: Reel
  onReelViewed: (reelId: string) => void
  isActive?: boolean
}

export function ReelCard({ reel, onReelViewed, isActive = false }: ReelCardProps) {
  const [liked, setLiked] = useState(reel.likedByUser)
  const [likeCount, setLikeCount] = useState(reel.likes || 0)
  const [isLiking, setIsLiking] = useState(false)
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("reels_muted") !== "false"
    }
    return true
  })
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [showCommentsModal, setShowCommentsModal] = useState(false)
  const [commentsCount, setCommentsCount] = useState(reel.commentsCount || 0)
  const [comments, setComments] = useState<any[]>([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentText, setCommentText] = useState("")
  const [isCommenting, setIsCommenting] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  // Controlar reprodução baseado no isActive
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (isActive && isPlaying) {
      video.muted = isMuted
      video.play().catch(() => {
        // Browser bloqueou autoplay com som — fallback pra muted
        if (!video.muted) {
          video.muted = true
          setIsMuted(true)
          video.play().catch(console.error)
        }
      })
    } else {
      video.pause()
    }

    // Auto-play quando fica ativo
    if (isActive && !isPlaying) {
      setIsPlaying(true)
    }

    // Cleanup quando não é mais ativo
    if (!isActive) {
      video.pause()
      video.currentTime = 0
      setIsPlaying(false)
    }

    return () => {
      video.pause()
      video.currentTime = 0
    }
  }, [isActive, isPlaying])

  // Controlar play/pause manual
  useEffect(() => {
    if (videoRef.current && isActive) {
      if (isPlaying) {
        videoRef.current.play().catch(console.error)
      } else {
        videoRef.current.pause()
      }
    }
  }, [isPlaying, isActive])

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
  }

  const togglePlayPause = () => {
    if (!isActive) return
    setIsPlaying(!isPlaying)
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const handleLike = async () => {
    if (isLiking) return

    // Atualização otimista: coração e contador mudam já
    const previousLiked = liked
    const previousCount = likeCount
    setLiked(!previousLiked)
    setLikeCount(previousLiked ? Math.max(0, previousCount - 1) : previousCount + 1)
    setIsLiking(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/reels/${reel._id}/like`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setLiked(data.liked)
        setLikeCount(data.likes)
      } else {
        setLiked(previousLiked)
        setLikeCount(previousCount)
      }
    } catch (error) {
      console.error("Error liking reel:", error)
      setLiked(previousLiked)
      setLikeCount(previousCount)
    } finally {
      setIsLiking(false)
    }
  }

  const fetchReelComments = async () => {
    setCommentsLoading(true)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/reels/${reel._id}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => null)
      if (res.ok) setComments(data.comments || [])
    } catch {
      // lista fica vazia
    } finally {
      setCommentsLoading(false)
    }
  }

  const handleSendComment = async () => {
    const text = commentText.trim()
    if (!text || isCommenting) return
    setIsCommenting(true)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/reels/${reel._id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ content: text }),
      })
      if (res.ok) {
        setCommentText("")
        setCommentsCount((c) => c + 1)
        await fetchReelComments()
      }
    } catch (error) {
      console.error("Error commenting reel:", error)
    } finally {
      setIsCommenting(false)
    }
  }

  const toggleMute = () => {
    if (videoRef.current) {
      const newMutedState = !isMuted
      videoRef.current.muted = newMutedState
      setIsMuted(newMutedState)
      localStorage.setItem("reels_muted", String(newMutedState))
    }
  }

  const handleShare = async (platform: string) => {
    if (typeof window === "undefined") return

    const reelUrl = `${window.location.origin}/reels/${reel._id}`
    const text = `Confira este reel no SocializeNow: ${reel.content.substring(0, 100)}...`

    try {
      switch (platform) {
        case "copy":
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(reelUrl)
            alert("Link copiado!")
          } else {
            alert("Funcionalidade de copiar não suportada neste navegador.")
          }
          break
        case "whatsapp":
          window.open(`https://wa.me/?text=${encodeURIComponent(text + " " + reelUrl)}`)
          break
        case "twitter":
          window.open(
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(reelUrl)}`,
          )
          break
        case "facebook":
          window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(reelUrl)}`)
          break
      }
    } catch (error) {
      console.error("Erro ao compartilhar:", error)
      alert("Erro ao tentar compartilhar o link.")
    }
  }

  return (
    <Card className="w-full h-full flex flex-col bg-black text-white rounded-none border-none overflow-hidden">
      <CardContent className="flex-1 p-0 relative w-full h-full">
        <video
          ref={videoRef}
          src={reel.videoUrl}
          className="w-full h-full object-cover cursor-pointer"
          loop
          muted={isMuted}
          playsInline
          preload="metadata"
          onClick={togglePlayPause}
          onPlay={() => {
            setIsPlaying(true)
            if (!reel.viewedByUser) {
              onReelViewed(reel._id)
            }
          }}
          onPause={() => setIsPlaying(false)}
        />

        {/* Gradiente de leitura sobre o vídeo */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40" />

        {/* Controle de Som */}
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-20 right-3 z-10 text-white bg-black/30 hover:bg-black/50 rounded-full drop-shadow-lg"
          onClick={toggleMute}
          aria-label={isMuted ? "Ativar som" : "Silenciar"}
        >
          {isMuted ? <VolumeX className="h-5 w-5" strokeWidth={2} /> : <Volume2 className="h-5 w-5" strokeWidth={2} />}
        </Button>

        {/* Informações do Autor e Conteúdo */}
        <div className="absolute bottom-20 left-4 right-16 pointer-events-none drop-shadow-lg">
          <div className="flex items-center gap-3 mb-2 pointer-events-auto">
            <Avatar 
              className="h-10 w-10 cursor-pointer hover:ring-2 hover:ring-white/50 transition-all"
              onClick={() => setShowProfileModal(true)}
            >
              {reel.author.avatar ? (
                <AvatarImage src={reel.author.avatar || "/placeholder.svg"} alt={reel.author.name} />
              ) : null}
              <AvatarFallback className="bg-blue-600 text-white">{getInitials(reel.author.name)}</AvatarFallback>
            </Avatar>
            <div>
              <Link
                href={`/profile/${reel.author._id}`}
                className="font-semibold hover:text-blue-300 transition-colors flex items-center gap-1"
              >
                {reel.author.name}
                {reel.author.isVerified && <VerifiedBadge type={(reel.author.badgeType as any) || "verificado"} size={16} />}
              </Link>
              <p className="text-sm text-white/80">@{reel.author.username}</p>
            </div>
          </div>
          {reel.content && (
            <p className="text-sm break-words line-clamp-2">
              {reel.content}
            </p>
          )}
        </div>

        {/* Botões de Interação Lateral */}
        <div className="absolute bottom-20 right-3 z-10 flex flex-col items-center gap-5">
          <Button
            variant="ghost"
            size="icon"
            className={`flex flex-col items-center justify-center gap-0.5 text-white ${liked ? "text-red-500" : "hover:text-red-500"} bg-black/30 hover:bg-black/50 rounded-full h-12 w-12 drop-shadow-lg`}
            onClick={handleLike}
            disabled={isLiking}
          >
            <Heart className={`h-6 w-6 ${liked ? "fill-current" : ""}`} strokeWidth={2} />
            <span className="text-xs font-semibold">{likeCount}</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="flex flex-col items-center justify-center gap-0.5 text-white hover:text-blue-300 bg-black/30 hover:bg-black/50 rounded-full h-12 w-12 drop-shadow-lg"
            onClick={() => {
              setShowCommentsModal(true)
              fetchReelComments()
            }}
          >
            <MessageCircle className="h-6 w-6" strokeWidth={2} />
            <span className="text-xs font-semibold">{commentsCount}</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="flex flex-col items-center justify-center gap-0.5 text-white hover:text-green-300 bg-black/30 hover:bg-black/50 rounded-full h-12 w-12 drop-shadow-lg"
            onClick={() => handleShare("copy")}
          >
            <Share className="h-6 w-6" strokeWidth={2} />
            <span className="text-xs font-semibold">Share</span>
          </Button>
        </div>
      </CardContent>

      {/* Modal da Foto de Perfil */}
      <Dialog open={showProfileModal} onOpenChange={setShowProfileModal}>
        <DialogContent className="max-w-md mx-auto bg-white rounded-lg">
          <DialogHeader className="flex flex-row items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              {reel.author.name}
              {reel.author.isVerified && <VerifiedBadge type={(reel.author.badgeType as any) || "verificado"} size={20} />}
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowProfileModal(false)}
              className="h-6 w-6 rounded-full"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </Button>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 p-4">
            <div className="relative">
              {reel.author.avatar ? (
                <img 
                  src={reel.author.avatar} 
                  alt={reel.author.name}
                  className="w-48 h-48 rounded-full object-cover border-4 border-gray-200"
                />
              ) : (
                <div className="w-48 h-48 rounded-full bg-blue-600 flex items-center justify-center text-white text-6xl font-bold border-4 border-gray-200">
                  {getInitials(reel.author.name)}
                </div>
              )}
            </div>
            <div className="text-center">
              <h3 className="text-xl font-semibold text-gray-900">{reel.author.name}</h3>
              <p className="text-gray-600">@{reel.author.username}</p>
            </div>
            <Link 
              href={`/profile/${reel.author._id}`}
              className="w-full"
              onClick={() => setShowProfileModal(false)}
            >
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                Ver Perfil Completo
              </Button>
            </Link>
          </div>
        </DialogContent>
      </Dialog>

      {/* Comentários do reel: bottom sheet no mobile, centrado no desktop */}
      <Dialog open={showCommentsModal} onOpenChange={setShowCommentsModal}>
        <DialogContent className="fixed inset-x-0 bottom-0 top-auto flex max-h-[80dvh] w-full max-w-full translate-y-0 flex-col rounded-t-2xl bg-white p-0 sm:inset-0 sm:m-auto sm:h-fit sm:max-w-md sm:rounded-2xl">
          <DialogHeader className="border-b border-gray-100 p-3">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
            <div className="flex items-center justify-between">
              <span className="w-6" />
              <DialogTitle className="text-base font-semibold">Comentários</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowCommentsModal(false)}
                className="h-6 w-6 rounded-full"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {commentsLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            ) : comments.length === 0 ? (
              <div className="py-6 text-center text-gray-500">
                <MessageCircle className="mx-auto mb-2 h-10 w-10 text-gray-300" strokeWidth={2} />
                <p className="text-sm">Ainda não há comentários. Sê o primeiro!</p>
              </div>
            ) : (
              comments.map((c: any) => (
                <div key={c._id} className="flex items-start gap-2.5">
                  <Avatar className="h-8 w-8 shrink-0 border border-gray-200">
                    <AvatarImage src={c.author.avatar || "/placeholder.svg"} className="object-cover" />
                    <AvatarFallback className="bg-blue-600 text-white">{(c.author.name || "?")[0]}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-semibold text-gray-900">{c.author.name}</span>{" "}
                      <span className="text-xs text-gray-400">@{c.author.username}</span>
                    </p>
                    <p className="mt-0.5 text-sm leading-snug text-gray-800">
                      <RichText text={c.content} />
                    </p>
                    {(c.replies || []).map((r: any) => (
                      <div key={r._id} className="ml-4 mt-2 flex items-start gap-2">
                        <Avatar className="h-6 w-6 shrink-0 border border-gray-200">
                          <AvatarImage src={r.author.avatar || "/placeholder.svg"} className="object-cover" />
                          <AvatarFallback className="bg-blue-600 text-white">{(r.author.name || "?")[0]}</AvatarFallback>
                        </Avatar>
                        <p className="text-sm">
                          <span className="font-semibold text-gray-900">{r.author.name}</span>{" "}
                          <span className="leading-snug text-gray-800">{r.content}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-gray-100 bg-white p-3">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSendComment()
              }}
              placeholder="Escreva seu comentário..."
              className="flex-1 rounded-full bg-gray-100 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <Button
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full"
              onClick={handleSendComment}
              disabled={isCommenting || !commentText.trim()}
            >
              {isCommenting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" strokeWidth={2} />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
