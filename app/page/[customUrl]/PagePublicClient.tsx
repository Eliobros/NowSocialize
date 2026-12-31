"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowLeft, Flag, Heart, Loader2, Lock, MessageCircle, MoreHorizontal, Share2, UserCheck, UserPlus } from "lucide-react"
import { VerifiedBadge } from "@/components/verified-badge"
import { RichText } from "@/components/RichText"
import { toast } from "@/components/ui/use-toast"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { REPORT_REASONS } from "@/components/post-card"

interface PublicPageData {
  _id: string
  name: string
  description: string
  category: string
  customUrl: string | null
  avatar: string | null
  coverImage: string | null
  isPublic: boolean
  isVerified: boolean
  followersCount: number
  isOwner: boolean
  isFollowing: boolean
  restricted?: boolean
}

interface PagePost {
  _id: string
  content: string
  image?: string | null
  linkPreview?: { url: string; hostname: string; title: string; description: string; image?: string | null } | null
  createdAt: string
  likes: number
  commentsCount: number
  sharesCount?: number
}

function initials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "P"
}

function formatDate(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
}

export function PagePublicClient({ slug }: { slug: string }) {
  const router = useRouter()
  const [page, setPage] = useState<PublicPageData | null>(null)
  const [posts, setPosts] = useState<PagePost[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [followBusy, setFollowBusy] = useState(false)
  const [publicHost, setPublicHost] = useState("socializenow-rho.vercel.app")
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [showReportDialog, setShowReportDialog] = useState(false)
  const [reportReason, setReportReason] = useState("")
  const [reportSubreason, setReportSubreason] = useState("")
  const [reportDetails, setReportDetails] = useState("")
  const [reportSent, setReportSent] = useState(false)
  const [reportBusy, setReportBusy] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        setPublicHost(window.location.host)
        const token = localStorage.getItem("token")
        setIsAuthenticated(Boolean(token))
        const res = await fetch(`/api/pages/public/${encodeURIComponent(slug)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json().catch(() => null)
        if (!res.ok) {
          setError(data?.error || "Página não encontrada")
          return
        }
        setPage(data.page)
        setPosts(data.posts || [])
        // Acedeu pelo ID mas a página tem URL própria: canonicaliza
        if (data.page?.customUrl && slug !== data.page.customUrl) {
          router.replace(`/page/${data.page.customUrl}`)
        }
      } catch {
        setError("Erro de conexão")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [slug, router])

  const handleReportPage = async () => {
    if (!page || !reportReason) return
    setReportBusy(true)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/pages/${page._id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: reportReason, subreason: reportSubreason, details: reportDetails }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast({ title: data?.error || "Não foi possível denunciar", variant: "destructive" })
        return
      }
      setReportSent(true)
    } catch {
      toast({ title: "Erro de conexão", variant: "destructive" })
    } finally {
      setReportBusy(false)
    }
  }

  const handleFollow = async () => {
    if (!page) return
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    setFollowBusy(true)
    try {
      const res = await fetch(`/api/pages/${page._id}/follow`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast({ title: data?.error || "Não foi possível atualizar", variant: "destructive" })
        return
      }
      setPage((prev) =>
        prev ? { ...prev, isFollowing: data.following, followersCount: data.followersCount } : prev
      )
    } catch {
      toast({ title: "Erro de conexão", variant: "destructive" })
    } finally {
      setFollowBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    )
  }

  if (error || !page) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="mx-auto max-w-2xl px-4 py-10">
          <Alert variant="destructive">
            <AlertDescription>{error || "Página não encontrada"}</AlertDescription>
          </Alert>
          <Button variant="ghost" className="mt-4" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="relative h-24 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600">
        {page.coverImage && (
          <img src={page.coverImage} alt="" className="h-full w-full object-cover" />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="absolute left-3 top-3 h-9 w-9 rounded-full bg-black/30 p-0 text-white backdrop-blur-sm hover:bg-black/40"
          aria-label="Voltar"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2} />
        </Button>
      </div>

      <div className="mx-auto w-full max-w-2xl px-4">
        <div className="relative -mt-10 mb-3 flex justify-center">
          <Avatar className="h-20 w-20 rounded-full border-4 border-white bg-white shadow-sm">
            {page.avatar && <AvatarImage src={page.avatar} alt={page.name} className="object-cover" />}
            <AvatarFallback className="bg-blue-600 text-xl text-white">{initials(page.name)}</AvatarFallback>
          </Avatar>
        </div>

        <div className="text-center">
          <h1 className="flex items-center justify-center gap-1.5 text-xl font-bold text-gray-900 dark:text-zinc-50">
            <span className="truncate">{page.name}</span>
            {page.isVerified && <VerifiedBadge type="empresa" size={18} />}
          </h1>
          <p className="text-xs text-gray-500">
            {page.customUrl ? `${publicHost}/page/${page.customUrl}` : page.category}
            {page.category && page.customUrl ? ` • ${page.category}` : ""}
          </p>
          {page.description && (
            <p className="mx-auto mt-1.5 max-w-md whitespace-pre-wrap text-sm text-gray-700 dark:text-zinc-300">
              {page.description}
            </p>
          )}
          <div className="flex items-center justify-center gap-6 py-3 text-xs text-gray-600 dark:text-zinc-400">
            <span>
              <span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{posts.length}</span> Posts
            </span>
            <span>
              <span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{page.followersCount}</span>{" "}
              Seguidores
            </span>
          </div>

          <div className="mt-1 flex items-center justify-center gap-2">
          {!page.isOwner && (
            <Button
              onClick={handleFollow}
              disabled={followBusy}
              className={
                page.isFollowing
                  ? "rounded-full border border-gray-200 bg-gray-100 px-5 text-xs font-semibold text-gray-800 hover:bg-gray-200"
                  : "rounded-full bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
              }
            >
              {followBusy ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : page.isFollowing ? (
                <UserCheck className="mr-2 h-3.5 w-3.5" strokeWidth={2} />
              ) : (
                <UserPlus className="mr-2 h-3.5 w-3.5" strokeWidth={2} />
              )}
              {page.isFollowing ? "Seguindo" : "Seguir"}
            </Button>
          )}
          {page.isOwner && (
            <Button
              variant="outline"
              className="rounded-full px-5 text-xs font-semibold"
              onClick={() => router.push("/pages")}
            >
              Gerir as minhas páginas
            </Button>
          )}
          {isAuthenticated && !page.isOwner && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 rounded-full p-0" aria-label="Opções da página">
                  <MoreHorizontal className="h-4 w-4" strokeWidth={2} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem
                  onClick={() => {
                    setReportSent(false)
                    setReportReason("")
                    setReportSubreason("")
                    setReportDetails("")
                    setShowReportDialog(true)
                  }}
                  className="text-red-600 focus:text-red-600"
                >
                  <Flag className="mr-2 h-4 w-4" strokeWidth={2} />
                  Denunciar página
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          </div>

        <Dialog open={showReportDialog} onOpenChange={setShowReportDialog}>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Denunciar página</DialogTitle>
            </DialogHeader>
            {reportSent ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Denúncia enviada. A nossa equipa vai analisar a página. A tua identidade nunca é revelada ao dono da página.
                </p>
                <Button className="w-full" onClick={() => setShowReportDialog(false)}>
                  Fechar
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Por que estás a denunciar esta página?</p>
                {REPORT_REASONS.map((reason) => (
                  <div key={reason.label} className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setReportReason(reason.label)
                        setReportSubreason("")
                      }}
                      className={
                        reportReason === reason.label
                          ? "w-full rounded-xl bg-blue-600 px-3 py-2 text-left text-sm font-semibold text-white"
                          : "w-full rounded-xl border border-gray-200 px-3 py-2 text-left text-sm transition hover:bg-gray-50"
                      }
                    >
                      {reason.label}
                    </button>
                    {reportReason === reason.label && reason.subreasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pl-2">
                        {reason.subreasons.map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => setReportSubreason(sub)}
                            className={
                              reportSubreason === sub
                                ? "rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700"
                                : "rounded-full border border-gray-200 px-2.5 py-1 text-xs hover:bg-gray-50"
                            }
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {reportReason && (
                  <textarea
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Detalhes adicionais (opcional)"
                    rows={2}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                )}
                <Button
                  className="w-full bg-red-600 hover:bg-red-700"
                  disabled={reportBusy || !reportReason || (reportReason !== "Outro motivo" && !reportSubreason)}
                  onClick={handleReportPage}
                >
                  {reportBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Enviar denúncia
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
        </div>

        <div className="mt-4 border-b border-gray-100 dark:border-zinc-800">
          <span className="inline-block border-b-2 border-blue-600 px-2 pb-2 text-xs font-semibold text-blue-600">
            Posts
          </span>
        </div>

        {page.restricted ? (
          <div className="px-4 py-12 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10 text-gray-300" strokeWidth={2} />
            <p className="text-sm text-gray-500">Esta página é privada. Segue a página para veres os posts.</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-gray-500">Ainda não há posts nesta página.</p>
          </div>
        ) : (
          <div className="space-y-3 py-4">
            {posts.map((post) => (
              <Card key={post._id} className="w-full overflow-hidden p-4">
                <CardContent className="p-0">
                  <div className="mb-3 flex items-center gap-3">
                    <Avatar className="h-10 w-10 shrink-0 rounded-full border border-gray-200">
                      {page.avatar && <AvatarImage src={page.avatar} alt={page.name} className="object-cover" />}
                      <AvatarFallback className="bg-blue-600 text-white">{initials(page.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 text-[15px] font-semibold text-gray-900 dark:text-zinc-50">
                        <span className="truncate">{page.name}</span>
                        {page.isVerified && <VerifiedBadge type="empresa" size={15} />}
                      </p>
                      <p className="text-xs text-gray-400">{formatDate(post.createdAt)}</p>
                    </div>
                  </div>
                  {post.content && (
                    <p className="mb-3 whitespace-pre-wrap break-words">
                      <RichText text={post.content} />
                    </p>
                  )}
                  {post.linkPreview && (
                    <a
                      href={post.linkPreview.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mb-3 block overflow-hidden rounded-xl border border-slate-200 transition hover:bg-slate-50"
                    >
                      <span className="block p-3">
                        <span className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                          {post.linkPreview.hostname}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug">{post.linkPreview.title}</span>
                        {post.linkPreview.description && (
                          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-gray-500">{post.linkPreview.description}</span>
                        )}
                      </span>
                    </a>
                  )}
                  {post.image && (
                    <img src={post.image} alt="" className="mb-3 max-h-96 w-full rounded-lg object-cover" />
                  )}
                  <div className="flex items-center gap-5 border-t border-gray-100 pt-3 text-sm text-gray-500">
                    <span className="flex items-center gap-1.5">
                      <Heart className="h-4 w-4" strokeWidth={2} />
                      {post.likes || 0}
                    </span>
                    <Link href={`/post/${post._id}`} className="flex items-center gap-1.5 hover:text-blue-600">
                      <MessageCircle className="h-4 w-4" strokeWidth={2} />
                      {post.commentsCount || 0}
                    </Link>
                    <span className="flex items-center gap-1.5">
                      <Share2 className="h-4 w-4" strokeWidth={2} />
                      {post.sharesCount || 0}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
