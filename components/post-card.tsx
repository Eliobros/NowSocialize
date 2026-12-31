"use client"

import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { AtSign, Copy, EyeOff, Flag, Globe, Heart, Link2, MessageCircle, Quote, Repeat2, Share, Share2, Send, UserMinus, X, MoreHorizontal, Trash2 } from "lucide-react"
import Link from "next/link"
import { VerifiedBadge } from "@/components/verified-badge"
import { RichText } from "@/components/RichText"
import { toast } from "@/components/ui/use-toast"
import { useState, useEffect, type ReactNode } from "react"

interface Post {
  _id: string
  content: string
  image?: string
  pageId?: string | null
  authorId?: string
  author: {
    name: string
    email: string
    _id: string
    avatar?: string
    isVerified?: boolean
    badgeType?: string
    pageCustomUrl?: string | null
    isPage?: boolean
  }
  createdAt: string
  likes: number
  likedByUser: boolean
  commentsCount: number
  linkPreview?: {
    url: string
    hostname: string
    title: string
    description: string
    image?: string | null
  } | null
  sharedPost?: {
    _id: string
    content: string
    image?: string
    createdAt: string
    author: {
      _id: string
      name: string
      avatar?: string
      isVerified?: boolean
      badgeType?: string
      pageCustomUrl?: string | null
      isPage?: boolean
    }
  }
  sharesCount?: number
}

interface Comment {
  _id: string
  content: string
  createdAt: string
  parentCommentId?: string
  author: {
    _id: string
    name: string
    username?: string
    avatar?: string
  }
}

interface PostCardProps {
  post: Post
  currentUserId?: string
  onPostDeleted?: (postId: string) => void
  onPostHidden?: (postId: string) => void
}

export const REPORT_REASONS: Array<{ label: string; subreasons: string[] }> = [
  { label: "Bullying ou Assédio", subreasons: ["Intimidação escolar", "Insultos pessoais", "Perseguição"] },
  { label: "Discurso de Ódio ou Violência", subreasons: ["Incentivo à violência", "Preconceito ou discriminação", "Ameaças"] },
  { label: "Conteúdo Impróprio ou Sensível", subreasons: ["Nudez ou conteúdo sexual", "Imagens chocantes", "Substâncias ilícitas"] },
  { label: "Spam ou Fraude", subreasons: ["Publicidade enganosa", "Links suspeitos", "Repetição excessiva"] },
  { label: "Desinformação ou Plágio", subreasons: ["Informação falsa", "Pirataria / Direitos autorais"] },
  { label: "Outro motivo", subreasons: [] },
]

function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 sm:inset-0 sm:flex sm:items-center sm:justify-center pointer-events-none">
        <div className="pointer-events-auto w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl max-h-[80dvh] flex flex-col overflow-hidden shadow-xl">
          <div className="px-4 pt-2 shrink-0">
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-2" />
            <div className="relative flex items-center justify-center border-b border-gray-100 pb-3">
              <h2 className="text-base font-semibold text-gray-900 dark:text-zinc-50">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="absolute right-0 flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

function LinkPreviewCard({ preview }: { preview: NonNullable<Post["linkPreview"]> }) {
  const [imageOk, setImageOk] = useState(true)
  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="mb-3 block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
    >
      {preview.image && imageOk && (
        <img
          src={preview.image}
          alt=""
          className="h-40 w-full object-cover"
          onError={() => setImageOk(false)}
        />
      )}
      <span className="block p-3">
        <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
          <Globe className="h-3 w-3" strokeWidth={2} />
          {preview.hostname}
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-gray-900 dark:text-zinc-50">
          {preview.title}
        </span>
        {preview.description && (
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-gray-500 dark:text-zinc-400">
            {preview.description}
          </span>
        )}
      </span>
    </a>
  )
}

export function PostCard({ post, currentUserId, onPostDeleted, onPostHidden }: PostCardProps) {
  const [liked, setLiked] = useState(post.likedByUser)
  const [likeCount, setLikeCount] = useState(post.likes || 0)
  const [commentCount, setCommentCount] = useState(post.commentsCount || 0)
  const [isLiking, setIsLiking] = useState(false)
  const [comment, setComment] = useState("")
  const [isCommenting, setIsCommenting] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [showRepostDialog, setShowRepostDialog] = useState(false)
  const [showExternalShareDialog, setShowExternalShareDialog] = useState(false)
  const [showQuote, setShowQuote] = useState(false)
  const [reposted, setReposted] = useState(false)
  const [showCommentsDialog, setShowCommentsDialog] = useState(false)
  const [comments, setComments] = useState<Comment[]>([])
  const [replyingTo, setReplyingTo] = useState<Comment | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [shareCount, setShareCount] = useState(post.sharesCount || 0)
  const [isSharing, setIsSharing] = useState(false)
  const [shareText, setShareText] = useState("")
  const [showReportDialog, setShowReportDialog] = useState(false)
  const [reportReason, setReportReason] = useState("")
  const [reportSubreason, setReportSubreason] = useState("")
  const [reportDetails, setReportDetails] = useState("")
  const [authorFollowing, setAuthorFollowing] = useState<boolean | null>(null)
  const [hidden, setHidden] = useState(() => {
    if (typeof window === "undefined") return false
    try {
      const stored = JSON.parse(localStorage.getItem("hiddenPosts") || "[]")
      return Array.isArray(stored) && stored.includes(post._id)
    } catch {
      return false
    }
  })
  const [isReporting, setIsReporting] = useState(false)
  const [reportSent, setReportSent] = useState(false)

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(post.content || "")
      toast({ title: "Texto copiado" })
    } catch {
      toast({ title: "Não foi possível copiar", variant: "destructive" })
    }
  }

  const handleHidePost = () => {
    try {
      const stored = JSON.parse(localStorage.getItem("hiddenPosts") || "[]")
      const next = Array.isArray(stored) ? [...new Set([...stored, post._id])] : [post._id]
      localStorage.setItem("hiddenPosts", JSON.stringify(next))
    } catch {}
    setHidden(true)
    onPostHidden?.(post._id)
  }

  const loadAuthorFollowing = async () => {
    if (authorFollowing !== null || !currentUserId || currentUserId === (post.authorId || post.author._id)) return
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/profile/${post.author._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (response.ok) {
        const data = await response.json()
        setAuthorFollowing(Boolean(data.profile?.isFollowing))
      }
    } catch {}
  }

  const handleUnfollowAuthor = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/follow", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: post.author._id }),
      })
      if (response.ok) {
        setAuthorFollowing(false)
        toast({ title: `Deixou de seguir ${post.author.name}` })
      }
    } catch {}
  }

  const handleReportPost = async () => {
    const selected = REPORT_REASONS.find((r) => r.label === reportReason)
    if (!reportReason || (selected && selected.subreasons.length > 0 && !reportSubreason) || isReporting) return
    setIsReporting(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${post._id}/report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: reportReason, subreason: reportSubreason, details: reportDetails }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok) {
        setReportSent(true)
        setReportReason("")
        setReportSubreason("")
        setReportDetails("")
      } else {
        alert(data.error || "Erro ao enviar denúncia")
      }
    } catch {
      alert("Erro de conexão ao enviar denúncia")
    } finally {
      setIsReporting(false)
    }
  }

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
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

  useEffect(() => {
    if (showCommentsDialog) {
      fetchComments()
    }
  }, [showCommentsDialog])

  const fetchComments = async () => {
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/posts/${post._id}/comments`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      if (res.ok) {
        const data = await res.json()
        setComments(data.comments || [])
      }
    } catch (error) {
      console.error("Erro ao carregar comentários:", error)
    }
  }

  const handleLike = async () => {
    if (isLiking) return

    setIsLiking(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${post._id}/like`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setLiked(data.liked)
        setLikeCount(data.likes)
      }
    } catch (error) {
      console.error("Error liking post:", error)
    } finally {
      setIsLiking(false)
    }
  }

  const handleComment = async () => {
    if (!comment.trim() || isCommenting) return

    setIsCommenting(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${post._id}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          content: replyingTo ? `@${replyingTo.author.username || replyingTo.author.name} ${comment}` : comment,
          parentCommentId: replyingTo?._id 
        }),
      })

      if (response.ok) {
        setComment("")
        setCommentCount((prev) => prev + 1)
        fetchComments()
        setReplyingTo(null)
      }
    } catch (error) {
      console.error("Error commenting:", error)
    } finally {
      setIsCommenting(false)
    }
  }

  const handleShare = async (platform: string) => {
    if (typeof window === "undefined") return

    const postUrl = `${window.location.origin}/post/${post._id}`
    const text = `Confira este post no SocializeNow: ${post.content.substring(0, 100)}...`

    try {
      switch (platform) {
        case "copy":
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(postUrl)
            alert("Link copiado!")
          } else {
            alert("Funcionalidade de copiar não suportada neste navegador.")
          }
          break
        case "whatsapp":
          window.open(`https://wa.me/?text=${encodeURIComponent(text + " " + postUrl)}`)
          break
        case "twitter":
          window.open(
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(postUrl)}`,
          )
          break
        case "facebook":
          window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`)
          break
        case "webshare":
          if (navigator.share) {
            await navigator.share({ title: "SocializeNow", text, url: postUrl })
          } else {
            alert("Compartilhamento não suportado neste navegador.")
          }
          break
      }
    } catch (error) {
      console.error("Erro ao compartilhar:", error)
      alert("Erro ao tentar compartilhar o link.")
    }

    // Regista a partilha externa no contador real (atómico no servidor)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/posts/${post._id}/share-count`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        const data = await res.json()
        if (typeof data.sharesCount === "number") setShareCount(data.sharesCount)
      }
    } catch {
      // o contador atualiza no próximo carregamento
    }

    setShowExternalShareDialog(false)
  }

  const publishShare = async (content: string) => {
    if (isSharing) return false
    setIsSharing(true)
    try {
      const token = localStorage.getItem("token")
      const sharePostId = post.sharedPost ? post.sharedPost._id : post._id
      const response = await fetch(`/api/posts/${sharePostId}/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      })
      if (response.ok) {
        setShareCount((prev) => prev + 1)
        return true
      }
    } catch (error) {
      console.error("Erro ao compartilhar:", error)
    } finally {
      setIsSharing(false)
    }
    return false
  }

  const handleDirectRepost = async () => {
    if (reposted || isSharing) return
    const ok = await publishShare("")
    if (ok) {
      setReposted(true)
      setShowRepostDialog(false)
    }
  }

  const handleInternalShare = async () => {
    const ok = await publishShare(shareText)
    if (ok) {
      setShowRepostDialog(false)
      setShowQuote(false)
      setShareText("")
      setReposted(true)
    }
  }

  const handleDeletePost = async () => {
    setIsDeleting(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${post._id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        setShowDeleteConfirm(false)
        onPostDeleted?.(post._id)
      } else {
        const errorData = await response.json().catch(() => ({ error: "Erro desconhecido" }))
        alert(`Erro ao deletar post: ${errorData.error}`)
      }
    } catch (error) {
      console.error("Erro ao deletar post:", error)
      alert("Erro de conexão ao deletar post")
    } finally {
      setIsDeleting(false)
    }
  }

  if (hidden) return null

  return (
    <Card className="w-full overflow-hidden p-4">
      <CardHeader className="p-0 pb-3">
        <div className="flex items-center gap-3">
          {post.author.isPage ? (
            <Link href={`/page/${post.author.pageCustomUrl || post.author._id}`} aria-label={post.author.name}>
              <Avatar className="h-10 w-10 shrink-0 cursor-pointer rounded-full border border-gray-200 transition-all hover:ring-2 hover:ring-blue-300">
                {post.author.avatar ? (
                  <AvatarImage src={post.author.avatar || "/placeholder.svg"} alt={post.author.name} className="object-cover" />
                ) : null}
                <AvatarFallback className="bg-blue-600 text-white">{getInitials(post.author.name)}</AvatarFallback>
              </Avatar>
            </Link>
          ) : (
            <Avatar
              className="h-10 w-10 shrink-0 cursor-pointer rounded-full border border-gray-200 transition-all hover:ring-2 hover:ring-blue-300"
              onClick={() => setShowProfileModal(true)}
            >
              {post.author.avatar ? (
                <AvatarImage src={post.author.avatar || "/placeholder.svg"} alt={post.author.name} className="object-cover" />
              ) : null}
              <AvatarFallback className="bg-blue-600 text-white">{getInitials(post.author.name)}</AvatarFallback>
            </Avatar>
          )}
          <div className="min-w-0 flex-1">
            <Link
              href={
                post.author.isPage
                  ? `/page/${post.author.pageCustomUrl || post.author._id}`
                  : `/profile/${post.author._id}`
              }
              className="flex items-center gap-1 font-semibold text-[15px] text-gray-900 transition-colors hover:text-blue-600 dark:text-zinc-50"
            >
              <span className="truncate">{post.author.name}</span>
              {post.author.isVerified && <VerifiedBadge type={(post.author.badgeType as any) || "verificado"} size={16} />}
            </Link>
            <p className="text-xs text-gray-400">{formatDate(post.createdAt)}</p>
          </div>
          {/* Menu de opções do post */}
          <DropdownMenu onOpenChange={(open) => { if (open) loadAuthorFollowing() }}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Opções do post">
                <MoreHorizontal className="h-4 w-4" strokeWidth={2} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuItem onClick={handleCopyText}>
                <Copy className="h-4 w-4 mr-2" strokeWidth={2} />
                Copiar texto
              </DropdownMenuItem>
              {currentUserId === (post.authorId || post.author._id) ? (
                <DropdownMenuItem
                  onClick={() => setShowDeleteConfirm(true)}
                  className="text-red-600 focus:text-red-600 border-t border-gray-100 mt-1 pt-2"
                >
                  <Trash2 className="h-4 w-4 mr-2" strokeWidth={2} />
                  Eliminar post
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem onClick={handleHidePost}>
                    <EyeOff className="h-4 w-4 mr-2" strokeWidth={2} />
                    Ocultar publicação
                  </DropdownMenuItem>
                  {authorFollowing && (
                    <DropdownMenuItem onClick={handleUnfollowAuthor}>
                      <UserMinus className="h-4 w-4 mr-2" strokeWidth={2} />
                      Deixar de seguir
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() => { setReportSent(false); setShowReportDialog(true) }}
                    className="text-red-600 focus:text-red-600 border-t border-gray-100 mt-1 pt-2"
                  >
                    <Flag className="h-4 w-4 mr-2" strokeWidth={2} />
                    Denunciar post
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {post.content && <p className="mb-3 whitespace-pre-wrap break-words overflow-wrap-anywhere"><RichText text={post.content} /></p>}

        {post.linkPreview && <LinkPreviewCard preview={post.linkPreview} />}

        {post.image && (
          <div className="mb-3">
            <img
              src={post.image || "/placeholder.svg"}
              alt="Post image"
              className="w-full max-h-96 object-cover rounded-lg max-w-full"
            />
          </div>
        )}

        {post.sharedPost && (
          <div className="mt-2 overflow-hidden rounded-xl border border-gray-200/80 bg-gray-50/60 p-3 dark:border-zinc-700 dark:bg-zinc-800/50">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Avatar className="h-6 w-6 shrink-0 rounded-full border border-gray-200">
                  {post.sharedPost.author?.avatar && (
                    <AvatarImage src={post.sharedPost.author.avatar} alt={post.sharedPost.author.name} className="object-cover" />
                  )}
                  <AvatarFallback className="text-[10px]">{getInitials(post.sharedPost.author?.name || "U")}</AvatarFallback>
                </Avatar>
                <Link
                  href={
                    post.sharedPost.author?.isPage
                      ? `/page/${post.sharedPost.author.pageCustomUrl || post.sharedPost.author._id}`
                      : `/profile/${post.sharedPost.author?._id}`
                  }
                  className="flex min-w-0 items-center gap-1 text-sm font-semibold hover:text-blue-600"
                >
                  <span className="truncate">{post.sharedPost.author?.name}</span>
                  {post.sharedPost.author?.isVerified && <VerifiedBadge type={(post.sharedPost.author.badgeType as any) || "verificado"} size={14} />}
                </Link>
                <span className="shrink-0 text-xs text-gray-400">{formatDate(post.sharedPost.createdAt)}</span>
              </div>
              {post.sharedPost.content && (
                <p className="text-sm whitespace-pre-wrap break-words mb-2"><RichText text={post.sharedPost.content} /></p>
              )}
              {post.sharedPost.image && (
                <img src={post.sharedPost.image} alt="Shared post" className="w-full max-h-60 object-cover rounded-md" />
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-100 text-gray-500 text-sm">
          <button
            type="button"
            aria-label="Curtir"
            className={`flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors ${liked ? "text-red-600" : "hover:text-red-600"}`}
            onClick={handleLike}
            disabled={isLiking}
          >
            <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} strokeWidth={2} />
            {likeCount > 0 && <span>{likeCount}</span>}
          </button>

          <button
            type="button"
            aria-label="Comentar"
            className="flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-blue-600"
            onClick={() => setShowCommentsDialog(true)}
          >
            <MessageCircle className="h-5 w-5" strokeWidth={2} />
            {commentCount > 0 && <span>{commentCount}</span>}
          </button>

          <button
            type="button"
            aria-label="Recompartilhar"
            className={`flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors ${reposted ? "text-green-600" : "hover:text-green-600"}`}
            onClick={() => setShowRepostDialog(true)}
          >
            <Repeat2 className="h-5 w-5" strokeWidth={2} />
            {shareCount > 0 && <span>{shareCount}</span>}
          </button>

          <button
            type="button"
            aria-label="Compartilhar externamente"
            className="flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:text-blue-600"
            onClick={() => setShowExternalShareDialog(true)}
          >
            <Share className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <BottomSheet open={showCommentsDialog} onClose={() => setShowCommentsDialog(false)} title="Comentários">
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
            {comments.length > 0 ? (
              comments
                .filter((c) => !c.parentCommentId)
                .map((c) => (
                  <div key={c._id}>
                    <div className="flex items-start gap-2.5">
                      <Avatar className="h-8 w-8 shrink-0 rounded-full border border-gray-200">
                        {c.author.avatar ? (
                          <AvatarImage src={c.author.avatar || "/placeholder.svg"} alt={c.author.name} className="object-cover" />
                        ) : null}
                        <AvatarFallback>{c.author.name[0]}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-sm font-semibold text-gray-900 dark:text-zinc-50">{c.author.name}</strong>
                          {c.author.username && <span className="text-xs text-gray-400">@{c.author.username}</span>}
                        </div>
                        <p className="mt-0.5 text-sm leading-snug text-gray-800 dark:text-zinc-200"><RichText text={c.content} /></p>
                        <button
                          type="button"
                          className="mt-1 text-xs font-medium text-gray-500 hover:text-gray-800 dark:hover:text-zinc-100"
                          onClick={() => setReplyingTo(c)}
                        >
                          Responder
                        </button>
                      </div>
                    </div>
                    {comments
                      .filter((r) => r.parentCommentId === c._id)
                      .map((reply) => (
                        <div key={reply._id} className="ml-10 mt-3 border-l-2 border-gray-100 pl-3">
                          <div className="flex items-start gap-2.5">
                            <Avatar className="h-6 w-6 shrink-0 rounded-full border border-gray-200">
                              {reply.author.avatar ? (
                                <AvatarImage src={reply.author.avatar || "/placeholder.svg"} alt={reply.author.name} className="object-cover" />
                              ) : null}
                              <AvatarFallback className="text-[10px]">{reply.author.name[0]}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <strong className="text-sm font-semibold text-gray-900 dark:text-zinc-50">{reply.author.name}</strong>
                                {reply.author.username && <span className="text-xs text-gray-400">@{reply.author.username}</span>}
                              </div>
                              <p className="mt-0.5 text-sm leading-snug text-gray-800 dark:text-zinc-200"><RichText text={reply.content} /></p>
                              <button
                                type="button"
                                className="mt-1 text-xs font-medium text-gray-500 hover:text-gray-800 dark:hover:text-zinc-100"
                                onClick={() => setReplyingTo(reply)}
                              >
                                Responder
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                ))
            ) : (
              <p className="py-6 text-center text-sm text-gray-500">Nenhum comentário ainda. Seja o primeiro a comentar.</p>
            )}
          </div>
          <div className="shrink-0 border-t border-gray-100 bg-white dark:bg-zinc-900">
            {replyingTo && (
              <div className="flex items-center gap-2 px-3 pt-2 text-xs text-gray-500">
                <span className="truncate">
                  Respondendo a <strong>@{replyingTo.author.username || replyingTo.author.name}</strong>
                </span>
                <button
                  type="button"
                  aria-label="Cancelar resposta"
                  className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800"
                  onClick={() => setReplyingTo(null)}
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </div>
            )}
            <form
              className="flex items-center gap-2 p-3"
              onSubmit={(e) => {
                e.preventDefault()
                handleComment()
              }}
            >
              <input
                placeholder="Escreva seu comentário..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="flex-1 rounded-full bg-gray-100 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800"
              />
              <button
                type="submit"
                aria-label="Enviar comentário"
                disabled={!comment.trim() || isCommenting}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-opacity disabled:opacity-40"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </button>
            </form>
          </div>
        </BottomSheet>

        <BottomSheet
          open={showRepostDialog}
          onClose={() => {
            setShowRepostDialog(false)
            setShowQuote(false)
          }}
          title="Recompartilhar"
        >
          <div className="space-y-1 px-2 py-3">
            <button
              type="button"
              disabled={reposted || isSharing}
              onClick={handleDirectRepost}
              className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-gray-50 disabled:opacity-60 dark:hover:bg-zinc-800"
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${reposted ? "bg-green-100 text-green-600" : "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-200"}`}>
                <Repeat2 className="h-5 w-5" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 dark:text-zinc-50">
                  {reposted ? "Já recompartilhado" : "Recompartilhar direto"}
                </span>
                <span className="block text-xs text-gray-400">Publica no seu feed agora, sem texto</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowQuote((v) => !v)}
              className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-zinc-800"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-200">
                <Quote className="h-5 w-5" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 dark:text-zinc-50">Citar post</span>
                <span className="block text-xs text-gray-400">Adiciona um comentário e publica no seu feed</span>
              </span>
            </button>

            {showQuote && (
              <div className="space-y-2 px-2 pb-2 pt-1">
                <Textarea
                  placeholder="Escreva seu comentário sobre este post..."
                  value={shareText}
                  onChange={(e) => setShareText(e.target.value)}
                  rows={3}
                  autoFocus
                />
                <Button onClick={handleInternalShare} disabled={isSharing} className="w-full">
                  {isSharing ? "Publicando..." : "Publicar citação"}
                  <Repeat2 className="ml-2 h-4 w-4" strokeWidth={2} />
                </Button>
              </div>
            )}
          </div>
        </BottomSheet>

        <BottomSheet open={showExternalShareDialog} onClose={() => setShowExternalShareDialog(false)} title="Compartilhar">
          <div className="space-y-1 px-2 py-3">
            {[
              { key: "copy", label: "Copiar link", icon: Link2 },
              { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
              { key: "twitter", label: "X / Twitter", icon: AtSign },
              { key: "facebook", label: "Facebook", icon: Globe },
              { key: "webshare", label: "Mais opções...", icon: Share2 },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => handleShare(option.key)}
                className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-zinc-800"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-200">
                  <option.icon className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-sm font-medium text-gray-900 dark:text-zinc-50">{option.label}</span>
              </button>
            ))}
          </div>
        </BottomSheet>
      </CardContent>
      
      {/* Modal da Foto de Perfil */}
      <Dialog open={showProfileModal} onOpenChange={setShowProfileModal}>
        <DialogContent className="max-w-md mx-auto rounded-lg">
          <DialogHeader className="flex flex-row items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              {post.author.name}
              {post.author.isVerified && <VerifiedBadge type={(post.author.badgeType as any) || "verificado"} size={20} />}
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
              {post.author.avatar ? (
                <img 
                  src={post.author.avatar} 
                  alt={post.author.name}
                  className="w-48 h-48 rounded-full object-cover border-4 border-border"
                />
              ) : (
                <div className="w-48 h-48 rounded-full bg-blue-600 flex items-center justify-center text-white text-6xl font-bold border-4 border-border">
                  {getInitials(post.author.name)}
                </div>
              )}
            </div>
            <div className="text-center">
              <h3 className="text-xl font-semibold text-foreground">{post.author.name}</h3>
              <p className="text-muted-foreground">@{post.author.email}</p>
            </div>
            <Link 
              href={`/profile/${post.author._id}`}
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

      {/* Dialog de denúncia */}
      <Dialog open={showReportDialog} onOpenChange={setShowReportDialog}>
        <DialogContent className="sm:max-w-md max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Denunciar post</DialogTitle>
          </DialogHeader>
          {reportSent ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Denúncia enviada. A nossa equipa vai analisar o post e, se não seguir os padrões da comunidade, ele será removido.
              </p>
              <Button className="w-full" onClick={() => setShowReportDialog(false)}>Fechar</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium">Motivo principal</p>
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason.label}
                    type="button"
                    onClick={() => { setReportReason(reason.label); setReportSubreason("") }}
                    className={`block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      reportReason === reason.label
                        ? "border-blue-600 bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/30"
                        : "border-gray-200 hover:bg-gray-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {reason.label}
                  </button>
                ))}
              </div>

              {reportReason && (REPORT_REASONS.find((r) => r.label === reportReason))?.subreasons.length ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Submotivo</p>
                  <div className="flex flex-wrap gap-2">
                    {(REPORT_REASONS.find((r) => r.label === reportReason))?.subreasons.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setReportSubreason(sub)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          reportSubreason === sub
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-gray-200 hover:bg-gray-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {reportReason && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Detalhes adicionais (opcional)</p>
                  <Textarea
                    placeholder="Conta-nos mais, se quiseres..."
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    rows={3}
                  />
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <Button variant="outline" onClick={() => setShowReportDialog(false)} disabled={isReporting}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleReportPost}
                  disabled={
                    !reportReason ||
                    ((REPORT_REASONS.find((r) => r.label === reportReason)?.subreasons.length || 0) > 0 && !reportSubreason) ||
                    isReporting
                  }
                >
                  <Flag className="h-4 w-4 mr-2" strokeWidth={2} />
                  {isReporting ? "Enviando..." : "Enviar denúncia"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog de confirmação de exclusão */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir post</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Tem certeza de que deseja excluir este post? Esta ação não pode ser desfeita.
            </p>
            <div className="flex gap-3 justify-end">
              <Button 
                variant="outline" 
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
              >
                Cancelar
              </Button>
              <Button 
                variant="destructive" 
                onClick={handleDeletePost}
                disabled={isDeleting}
              >
                {isDeleting ? "Excluindo..." : "Excluir"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
