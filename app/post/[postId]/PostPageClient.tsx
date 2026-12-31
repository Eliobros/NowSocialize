// app/post/[postId]/PostPageClient.tsx
"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { PostCard } from "@/components/post-card"
import { RichText } from "@/components/RichText"
import { Card, CardContent } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, ArrowLeft, Send, X } from "lucide-react"
import Link from "next/link"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"

interface PostComment {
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

interface Post {
  _id: string
  content: string
  image?: string
  author: {
    name: string
    email: string
    _id: string
    avatar?: string
    isVerified?: boolean
  }
  createdAt: string
  likes: number
  likedByUser: boolean
  commentsCount: number
}

export default function PostPageClient({ postId }: { postId: string }) {
  const [post, setPost] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [comments, setComments] = useState<PostComment[]>([])
  const [comment, setComment] = useState("")
  const [isCommenting, setIsCommenting] = useState(false)
  const [replyingTo, setReplyingTo] = useState<PostComment | null>(null)
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchPost()
    fetchCurrentUser()
    fetchComments()
  }, [postId, router])

  // Vindo de uma notificação de menção (?comment=<id>): rola até ao
  // comentário e destaca-o durante alguns segundos
  useEffect(() => {
    if (comments.length === 0) return
    const targetId = new URLSearchParams(window.location.search).get("comment")
    if (!targetId) return
    const timer = setTimeout(() => {
      const el = document.getElementById(`comment-${targetId}`)
      if (!el) return
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      setHighlightedCommentId(targetId)
      setTimeout(() => setHighlightedCommentId(null), 3500)
    }, 150)
    return () => clearTimeout(timer)
  }, [comments])

  const fetchCurrentUser = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      if (response.ok) {
        const userData = await response.json()
        setCurrentUserId(userData._id)
      }
    } catch (error) {
      console.error("Erro ao buscar usuário atual:", error)
    }
  }

  const fetchPost = async () => {
    try {
      const token = localStorage.getItem("token")
      console.log(`Buscando post: ${postId}`)

      const response = await fetch(`/api/posts/${postId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        console.log("Post carregado com sucesso:", data.post)
        setPost(data.post)
      } else if (response.status === 404) {
        setError("Post não encontrado")
      } else {
        const errorData = await response.json().catch(() => ({ error: `Erro HTTP ${response.status}` }))
        console.error("Erro na resposta da API:", response.status, errorData)
        setError(errorData.error || `Erro ao carregar post (${response.status})`)
      }
    } catch (error) {
      console.error("Erro ao buscar post:", error)
      setError("Erro de conexão")
    } finally {
      setLoading(false)
    }
  }

  const fetchComments = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${postId}/comments`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      if (response.ok) {
        const data = await response.json()
        setComments(data.comments || [])
      }
    } catch (error) {
      console.error("Erro ao carregar comentários:", error)
    }
  }

  const handleComment = async () => {
    if (!comment.trim() || isCommenting) return
    setIsCommenting(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: replyingTo
            ? `@${replyingTo.author.username || replyingTo.author.name} ${comment}`
            : comment,
          parentCommentId: replyingTo?._id,
        }),
      })
      if (response.ok) {
        setComment("")
        setReplyingTo(null)
        fetchComments()
      }
    } catch (error) {
      console.error("Erro ao comentar:", error)
    } finally {
      setIsCommenting(false)
    }
  }

  const getInitials = (name: string) => {
    return (name || "?")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
  }

  const handlePostDeleted = () => {
    // Redirecionar para o feed quando o post for deletado
    router.push('/feed')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    )
  }

  if (error || !post) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="container mx-auto px-4 py-8 max-w-2xl">
          <div className="mb-6">
            <Button 
              variant="ghost" 
              onClick={() => router.back()}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Button>
          </div>
          <Alert variant="destructive">
            <AlertDescription>
              {error || "Post não encontrado"}
            </AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Botão Voltar */}
        <div className="mb-6">
          <Button 
            variant="ghost" 
            onClick={() => router.back()}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Button>
        </div>

        {/* Post Principal */}
        <div className="mb-8">
          <PostCard 
            post={post} 
            currentUserId={currentUserId || undefined}
            onPostDeleted={handlePostDeleted}
          />
        </div>

        {/* Comentários abertos na página */}
        <section className="rounded-2xl border border-border bg-card">
          <h2 className="border-b border-gray-100 px-4 py-3 text-base font-semibold dark:border-zinc-800">
            Comentários <span className="text-sm font-normal text-gray-400">({comments.length})</span>
          </h2>

          <div className="space-y-4 px-4 py-3">
            {comments.length === 0 ? (
              <p className="py-4 text-center text-sm text-gray-500">
                Nenhum comentário ainda. Seja o primeiro a comentar.
              </p>
            ) : (
              comments
                .filter((c) => !c.parentCommentId)
                .map((c) => (
                  <div
                    key={c._id}
                    id={`comment-${c._id}`}
                    className={
                      highlightedCommentId === c._id
                        ? "rounded-xl bg-amber-50 p-2 ring-2 ring-amber-300 transition-colors dark:bg-amber-950/40"
                        : "rounded-xl p-2 transition-colors"
                    }
                  >
                    <div className="flex items-start gap-2.5">
                      <Avatar className="h-8 w-8 shrink-0 rounded-full border border-gray-200">
                        {c.author.avatar ? (
                          <AvatarImage src={c.author.avatar} alt={c.author.name} className="object-cover" />
                        ) : null}
                        <AvatarFallback>{getInitials(c.author.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-sm font-semibold">{c.author.name}</strong>
                          {c.author.username && <span className="text-xs text-gray-400">@{c.author.username}</span>}
                        </div>
                        <p className="mt-0.5 text-sm leading-snug"><RichText text={c.content} /></p>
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
                        <div
                          key={reply._id}
                          id={`comment-${reply._id}`}
                          className={`ml-10 mt-3 border-l-2 border-gray-100 pl-3 dark:border-zinc-800 ${
                            highlightedCommentId === reply._id
                              ? "rounded-xl bg-amber-50 p-2 ring-2 ring-amber-300 transition-colors dark:bg-amber-950/40"
                              : ""
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Avatar className="h-6 w-6 shrink-0 rounded-full border border-gray-200">
                              {reply.author.avatar ? (
                                <AvatarImage src={reply.author.avatar} alt={reply.author.name} className="object-cover" />
                              ) : null}
                              <AvatarFallback className="text-[10px]">{getInitials(reply.author.name)}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <strong className="text-sm font-semibold">{reply.author.name}</strong>
                                {reply.author.username && <span className="text-xs text-gray-400">@{reply.author.username}</span>}
                              </div>
                              <p className="mt-0.5 text-sm leading-snug"><RichText text={reply.content} /></p>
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
            )}
          </div>

          <div className="border-t border-gray-100 dark:border-zinc-800">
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
        </section>
      </div>
    </div>
  )
}