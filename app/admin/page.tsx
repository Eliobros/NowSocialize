"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Textarea } from "@/components/ui/textarea"
import { CheckCircle, XCircle, Shield, MessageSquare, Loader2, Flag, Megaphone, Trash2, Bot, Search } from "lucide-react"

function formatDateSafe(value?: string | null): string {
  if (!value) return "Data não disponível"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Data não disponível" : date.toLocaleString("pt-BR")
}

const BADGE_OPTIONS = [
  { value: "verificado", label: "✅ Verificado" },
  { value: "dev", label: "💻 Desenvolvedor" },
  { value: "dev_sn", label: "🟣 Dev SocializeNow" },
  { value: "empresa", label: "🏢 Empresa Oficial" },
  { value: "escola", label: "🏫 Escola Oficial" },
  { value: "professor", label: "🎓 Professor Verificado" },
  { value: "parceiro", label: "🤝 Parceiro Oficial" },
  { value: "dono", label: "👑 Dono" },
]

interface VerifyRequest {
  _id: string
  userId: string
  category: string
  reason: string
  socialLinks: string[]
  personaInquiryId: string
  identityStatus: string
  verificationStatus: string
  rejectReason?: string
  submittedAt: string
  updatedAt?: string
  user: {
    name: string
    username: string
    email: string
    avatar: string
  }
}

interface PostReport {
  _id: string
  type?: string
  page?: { _id: string; name: string; customUrl: string | null; avatar?: string | null; category: string } | null
  conversationMessages?: { senderId: string; content: string; createdAt: string; verified: boolean }[] | null
  reason: string
  subreason?: string
  details?: string
  status: string
  createdAt: string
  post: {
    _id: string
    content: string
    image?: string | null
    createdAt: string
    moderation?: { status: string; reason: string; category: string; riskScore: number } | null
  } | null
  author: { _id: string; name: string; username: string; avatar: string } | null
  reporter: { _id: string; name: string; username: string } | null
}

interface FlaggedPage {
  _id: string
  name: string
  description: string
  category: string
  customUrl: string | null
  avatar?: string | null
  coverImage?: string | null
  moderationReason: string
  createdAt: string
  ownerId: string
}

interface FlaggedPost {
  _id: string
  content: string
  image?: string | null
  createdAt: string
  moderationReason: string
  moderationCategory: string
  moderationRiskScore: number
  moderatedAt?: string | null
  author: { _id: string; name: string; username: string; avatar: string } | null
}

interface AdminUserResult {
  _id: string
  name: string
  username: string
  email: string
  avatar: string
  isVerified: boolean
  badgeType: string | null
}

interface Announcement {
  _id: string
  title: string
  content: string
  recipientsCount: number
  createdAt: string
}

interface SupportTicket {
  _id: string
  userId: string
  name: string
  username: string
  email: string
  subject: string
  message: string
  status: "open" | "closed"
  createdAt: string
}

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [password, setPassword] = useState("")
  const [verifyRequests, setVerifyRequests] = useState<VerifyRequest[]>([])
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({})
  const [badgeTypes, setBadgeTypes] = useState<Record<string, string>>({})
  const [manualBadgeUserId, setManualBadgeUserId] = useState("")
  const [manualBadgeType, setManualBadgeType] = useState("verificado")
  const [badgeSuccess, setBadgeSuccess] = useState("")
  const [postReports, setPostReports] = useState<PostReport[]>([])
  const [reportsPendingCount, setReportsPendingCount] = useState<number | null>(null)
  const [flaggedPosts, setFlaggedPosts] = useState<FlaggedPost[]>([])
  const [flaggedPages, setFlaggedPages] = useState<FlaggedPage[]>([])
  const [badgeQuery, setBadgeQuery] = useState("")
  const [badgeResults, setBadgeResults] = useState<AdminUserResult[]>([])
  const [badgeSearching, setBadgeSearching] = useState(false)
  const [selectedBadgeUser, setSelectedBadgeUser] = useState<AdminUserResult | null>(null)
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [announcementForm, setAnnouncementForm] = useState({ title: "", content: "" })
  const [announcementSuccess, setAnnouncementSuccess] = useState("")
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({})

  const handleLogin = async () => {
  try {
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    })

    const data = await res.json()

    if (res.ok) {
      sessionStorage.setItem("admin_token", data.token)
      setIsAuthenticated(true)
      fetchData()
    } else {
      setError(data.error || "Senha incorreta")
    }
  } catch {
    setError("Erro ao conectar ao servidor")
  }
}

  const fetchData = async () => {
    setLoading(true)
    const token = sessionStorage.getItem("admin_token")
    const headers = { "x-admin-token": token || "" }
    const errors: Record<string, string> = {}

    const load = async (key: string, url: string, apply: (data: any) => void) => {
      try {
        const res = await fetch(url, { headers })
        if (!res.ok) {
          errors[key] = `Erro ${res.status} ao carregar`
          return
        }
        apply(await res.json())
      } catch {
        errors[key] = "Erro de conexão"
      }
    }

    await Promise.all([
      load("verify", "/api/admin/verify-requests", (d) => setVerifyRequests(d.requests || [])),
      load("support", "/api/admin/support-tickets", (d) => setSupportTickets(d.tickets || [])),
      load("reports", "/api/admin/reports", (d) => {
        setPostReports(d.reports || [])
        setReportsPendingCount(typeof d.pendingCount === "number" ? d.pendingCount : null)
      }),
      load("moderation", "/api/admin/moderation", (d) => {
        setFlaggedPosts(d.posts || [])
        setFlaggedPages(d.pages || [])
      }),
      load("announcements", "/api/admin/announcements", (d) => setAnnouncements(d.announcements || [])),
    ])

    setSectionErrors(errors)
    setLoading(false)
  }

  const handleVerifyRequest = async (requestId: string, action: "approve" | "reject") => {
  try {
    const token = sessionStorage.getItem("admin_token")
    const response = await fetch(`/api/admin/verify-requests/${requestId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": token || ""
      },
      body: JSON.stringify({ action, reason: rejectReasons[requestId] || "", badgeType: badgeTypes[requestId] || "verificado" }),
    })

    if (response.ok) {
      fetchData()
    }
  } catch (error) {
    setError("Erro ao processar solicitação")
  }
}

  const handleReport = async (reportId: string, action: "remove_post" | "reject" | "punish_page") => {
    try {
      const token = sessionStorage.getItem("admin_token")
      const response = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token || "",
        },
        body: JSON.stringify({ action }),
      })
      if (response.ok) fetchData()
      else setError("Erro ao processar denúncia")
    } catch {
      setError("Erro ao processar denúncia")
    }
  }

  const handleModeration = async (postId: string, action: "approve" | "reject") => {
    try {
      const token = sessionStorage.getItem("admin_token")
      const response = await fetch(`/api/admin/moderation/${postId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token || "",
        },
        body: JSON.stringify({ action }),
      })
      if (response.ok) fetchData()
      else setError("Erro ao rever o post sinalizado")
    } catch {
      setError("Erro ao rever o post sinalizado")
    }
  }

  const handlePageModeration = async (pageId: string, action: "approve" | "reject") => {
    try {
      const token = sessionStorage.getItem("admin_token")
      const response = await fetch(`/api/admin/moderation/page/${pageId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token || "",
        },
        body: JSON.stringify({ action }),
      })
      if (response.ok) fetchData()
      else setError("Erro ao rever a página sinalizada")
    } catch {
      setError("Erro ao rever a página sinalizada")
    }
  }

  const handleBadgeSearch = async (value: string) => {
    setBadgeQuery(value)
    setSelectedBadgeUser(null)
    if (value.trim().length < 2) {
      setBadgeResults([])
      return
    }
    setBadgeSearching(true)
    try {
      const token = sessionStorage.getItem("admin_token")
      const res = await fetch(`/api/admin/users/search?q=${encodeURIComponent(value.trim())}`, {
        headers: { "x-admin-token": token || "" },
      })
      const data = await res.json()
      setBadgeResults(res.ok ? data.users || [] : [])
    } catch {
      setBadgeResults([])
    } finally {
      setBadgeSearching(false)
    }
  }

  const handleSelectBadgeUser = (user: AdminUserResult) => {
    setSelectedBadgeUser(user)
    setManualBadgeUserId(user._id)
    setManualBadgeType(user.badgeType || "verificado")
    setBadgeResults([])
    setBadgeQuery(`${user.name} (@${user.username || user.email})`)
  }

  const handleRemoveBadge = async () => {
    if (!manualBadgeUserId) return
    try {
      const token = sessionStorage.getItem("admin_token")
      const response = await fetch("/api/admin/set-badge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token || "",
        },
        body: JSON.stringify({ userId: manualBadgeUserId, badgeType: "none" }),
      })
      const data = await response.json()
      if (response.ok) {
        setBadgeSuccess(data.message)
        setSelectedBadgeUser((prev) => (prev ? { ...prev, isVerified: false, badgeType: null } : prev))
        setTimeout(() => setBadgeSuccess(""), 3000)
      } else {
        setError(data.error)
      }
    } catch {
      setError("Erro ao remover selo")
    }
  }

  const handleAnnouncement = async () => {
    if (!announcementForm.title.trim() || !announcementForm.content.trim()) return
    try {
      const token = sessionStorage.getItem("admin_token")
      const response = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token || "",
        },
        body: JSON.stringify(announcementForm),
      })
      const data = await response.json()
      if (response.ok) {
        setAnnouncementSuccess(data.message)
        setAnnouncementForm({ title: "", content: "" })
        setTimeout(() => setAnnouncementSuccess(""), 4000)
        fetchData()
      } else {
        setError(data.error || "Erro ao enviar aviso")
      }
    } catch {
      setError("Erro ao enviar aviso")
    }
  }

  const handleSetManualBadge = async () => {
    try {
      const token = sessionStorage.getItem("admin_token")

      const response = await fetch("/api/admin/set-badge", {
        method: "POST",
        headers: { 
  "Content-Type": "application/json",
  "x-admin-token": token || ""
},
body: JSON.stringify({ userId: manualBadgeUserId, badgeType: manualBadgeType }),
      })
      const data = await response.json()
      if (response.ok) {
        setBadgeSuccess(data.message)
        setManualBadgeUserId("")
        setSelectedBadgeUser(null)
        setBadgeQuery("")
        setTimeout(() => setBadgeSuccess(""), 3000)
      } else {
        setError(data.error)
      }
    } catch {
      setError("Erro ao atribuir selo")
    }
  }

  const handleSupportTicket = async (ticketId: string, action: "close") => {
  try {
    const token = sessionStorage.getItem("admin_token")
    const response = await fetch(`/api/admin/support-tickets/${ticketId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": token || ""
      },
      body: JSON.stringify({ action }),
    })

    if (response.ok) {
      fetchData()
    }
  } catch (error) {
    setError("Erro ao processar ticket")
  }
}

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-center">Painel de Administração</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Input
              type="password"
              placeholder="Digite a senha de administrador"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && handleLogin()}
            />
            <Button onClick={handleLogin} className="w-full">
              Entrar
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex justify-between items-center mb-8">
          <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Painel de Administração</h1><p className="mt-1 text-sm text-gray-500">Moderação, verificações, suporte, selos e avisos da SocializeNow</p></div>
          <Button variant="outline" onClick={() => router.push("/feed")}>
            Voltar ao Feed
          </Button>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Tabs defaultValue="verify" className="space-y-6">
          <TabsList className="flex h-auto w-full flex-row flex-nowrap justify-start gap-1 overflow-x-auto border-b bg-transparent p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
  <TabsTrigger value="verify" className="shrink-0 gap-2 whitespace-nowrap">
    <Shield className="h-4 w-4" />
    Verificações ({verifyRequests.filter((r) => r.verificationStatus === "awaiting_team_review").length})
  </TabsTrigger>
  <TabsTrigger value="moderation" className="shrink-0 gap-2 whitespace-nowrap">
    <Bot className="h-4 w-4" />
    Moderação IA ({flaggedPosts.length + flaggedPages.length})
  </TabsTrigger>
  <TabsTrigger value="reports" className="shrink-0 gap-2 whitespace-nowrap">
    <Flag className="h-4 w-4" />
    Denúncias ({reportsPendingCount ?? postReports.filter((r) => r.status === "pending").length})
  </TabsTrigger>
  <TabsTrigger value="support" className="shrink-0 gap-2 whitespace-nowrap">
    <MessageSquare className="h-4 w-4" />
    Suporte ({supportTickets.filter((t) => t.status === "open").length})
  </TabsTrigger>
  <TabsTrigger value="badges" className="shrink-0 gap-2 whitespace-nowrap">
    <Shield className="h-4 w-4" />
    Selos
  </TabsTrigger>
  <TabsTrigger value="announcements" className="shrink-0 gap-2 whitespace-nowrap">
    <Megaphone className="h-4 w-4" />
    Avisos
  </TabsTrigger>
</TabsList>
          
          <TabsContent value="moderation">
            <div className="space-y-6">
              {sectionErrors.moderation && (
                <Alert variant="destructive">
                  <AlertDescription>Não foi possível carregar os posts sinalizados: {sectionErrors.moderation}</AlertDescription>
                </Alert>
              )}
              {loading ? (
                <div className="flex justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>
              ) : flaggedPosts.length === 0 && flaggedPages.length === 0 ? (
                <Card><CardContent className="text-center py-12"><p className="text-gray-500">Nenhum post ou página sinalizados pela IA aguardando revisão</p></CardContent></Card>
              ) : (
                <>
                {flaggedPages.map((page) => (
                  <Card key={page._id}>
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <Avatar className="shrink-0">
                          <AvatarImage src={page.avatar || "/placeholder.svg"} />
                          <AvatarFallback>{page.name?.[0] || "P"}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{page.name}</h3>
                          <p className="truncate text-sm text-gray-500">
                            Página • {page.category} • {formatDateSafe(page.createdAt)}
                          </p>
                        </div>
                        <Badge variant="destructive" className="ml-auto shrink-0 whitespace-nowrap">
                          Página sinalizada
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <Bot className="h-3.5 w-3.5" /> Parecer da IA
                        </p>
                        <p className="mt-1 text-sm text-slate-700">{page.moderationReason || "Nome/descrição sinalizados"}</p>
                      </div>
                      {page.coverImage && (
                        <img src={page.coverImage} alt="" className="max-h-36 w-full rounded-lg object-cover" />
                      )}
                      <p className="whitespace-pre-wrap break-words text-sm">{page.description}</p>
                      <div className="flex w-full gap-2">
                        <Button className="flex-1 py-2.5 text-sm" onClick={() => handlePageModeration(page._id, "approve")}>
                          <CheckCircle className="mr-2 h-4 w-4" />
                          Aprovar página
                        </Button>
                        <Button variant="destructive" className="flex-1 py-2.5 text-sm" onClick={() => handlePageModeration(page._id, "reject")}>
                          <Trash2 className="mr-2 h-4 w-4" />
                          Ocultar página
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {flaggedPosts.map((post) => (
                  <Card key={post._id}>
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <Avatar className="shrink-0">
                          <AvatarImage src={post.author?.avatar || "/placeholder.svg"} />
                          <AvatarFallback>{post.author?.name?.[0] || "?"}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{post.author?.name || "Autor desconhecido"}</h3>
                          <p className="truncate text-sm text-gray-500">
                            @{post.author?.username || "—"} • {formatDateSafe(post.createdAt)}
                          </p>
                        </div>
                        <Badge variant="destructive" className="ml-auto shrink-0 whitespace-nowrap">
                          Risco {post.moderationRiskScore}/100
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <Bot className="h-3.5 w-3.5" /> Parecer da IA
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          <span className="font-medium">{post.moderationCategory}</span>
                          {post.moderationReason ? ` — ${post.moderationReason}` : ""}
                        </p>
                      </div>
                      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                        <p className="whitespace-pre-wrap break-words text-sm">{post.content || "Post com imagem"}</p>
                        {post.image && (
                          <img src={post.image} alt="" className="mt-2 max-h-52 w-full rounded-lg object-cover" />
                        )}
                      </div>
                      <div className="flex w-full gap-2">
                        <Button className="flex-1 py-2.5 text-sm" onClick={() => handleModeration(post._id, "approve")}>
                          <CheckCircle className="mr-2 h-4 w-4" />
                          Manter no Feed
                        </Button>
                        <Button variant="destructive" className="flex-1 py-2.5 text-sm" onClick={() => handleModeration(post._id, "reject")}>
                          <Trash2 className="mr-2 h-4 w-4" />
                          Remover Post
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                </>
              )}
            </div>
          </TabsContent>

          <TabsContent value="verify">
  <div className="space-y-6">
    {loading ? (
      <div className="flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    ) : verifyRequests.length === 0 ? (
      <Card>
        <CardContent className="text-center py-12">
          <p className="text-gray-500">Nenhuma solicitação de verificação encontrada</p>
        </CardContent>
      </Card>
    ) : (
      verifyRequests.map((request) => (
        <Card key={request._id}>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="shrink-0">
                  <AvatarImage src={request.user.avatar || "/placeholder.svg"} />
                  <AvatarFallback>{request.user.name?.[0] || "?"}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{request.user.name}</h3>
                  <p className="truncate text-sm text-gray-500">@{request.user.username}</p>
                  <p className="truncate text-xs text-gray-400">{request.user.email}</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge variant={
                  request.verificationStatus === "awaiting_team_review" ? "default" :
                  request.verificationStatus === "approved" ? "secondary" :
                  request.verificationStatus === "rejected" ? "destructive" : "outline"
                } className="whitespace-nowrap">
                  {request.verificationStatus === "pending_identity" ? "⏳ Verificando identidade" :
                  request.verificationStatus === "awaiting_team_review" ? "🔍 Aguardando equipe" :
                  request.verificationStatus === "approved" ? "✅ Aprovado" :
                  request.verificationStatus === "rejected" ? "❌ Rejeitado" : "⏳ Pendente"}
                </Badge>
                {request.identityStatus === "identity_verified" && (
                  <Badge variant="outline" className="whitespace-nowrap text-xs">
                    🪪 Identidade verificada
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Categoria:</label>
                <p className="capitalize">{
                  request.category === "criador" ? "🎨 Criador de Conteúdo" :
                  request.category === "artista" ? "🎵 Artista" :
                  request.category === "empresa" ? "🏢 Empresa" :
                  request.category === "figura_publica" ? "🌟 Figura Pública" :
                  request.category === "influenciador" ? "📱 Influenciador" :
                  request.category === "jornalista" ? "📰 Jornalista" :
                  "✨ Outro"
                }</p>
              </div>
              <div>
                <label className="text-sm font-medium">Submetido em:</label>
                <p className="text-sm">{formatDateSafe(request.submittedAt)}</p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium">Motivo:</label>
              <p className="mt-1 text-gray-700">{request.reason}</p>
            </div>

            {request.socialLinks?.length > 0 && (
              <div>
                <label className="text-sm font-medium">Links sociais:</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {request.socialLinks.map((link: string, i: number) => (
                    <a
                      key={i}
                      href={link.startsWith("http") ? link : `https://${link}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 underline"
                    >
                      {link}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {request.verificationStatus === "awaiting_team_review" && (
              <div className="space-y-3 pt-4 border-t">
                <div>
                  <label className="text-sm font-medium mb-1 block">Tipo de Selo</label>
                  <select
                    value={badgeTypes[request._id] || "verificado"}
                    onChange={(e) => setBadgeTypes(prev => ({ ...prev, [request._id]: e.target.value }))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="verificado">✅ Verificado (Azul Claro)</option>
                    <option value="dev">💻 Desenvolvedor (Verde)</option>
                    <option value="dev_sn">🟣 Dev SocializeNow (Roxo)</option>
                    <option value="empresa">🏢 Empresa Oficial (Azul)</option>
                    <option value="escola">🏫 Escola Oficial (Verde-Água)</option>
                    <option value="professor">🎓 Professor Verificado (Índigo)</option>
                    <option value="parceiro">🤝 Parceiro Oficial (Carmesim)</option>
                    <option value="dono">👑 Dono (Dourado)</option>
                  </select>
                </div>
                <Textarea
                  placeholder="Motivo da recusa (obrigatório para rejeitar)..."
                  value={rejectReasons[request._id] || ""}
                  onChange={(e) => setRejectReasons(prev => ({ ...prev, [request._id]: e.target.value }))}
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleVerifyRequest(request._id, "approve")}
                    className="flex-1"
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Aprovar
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      if (!rejectReasons[request._id]?.trim()) {
                        alert("Escreva o motivo da recusa antes de rejeitar")
                        return
                      }
                      handleVerifyRequest(request._id, "reject")
                    }}
                    className="flex-1"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Rejeitar
                  </Button>
                </div>
              </div>
            )}

            {request.verificationStatus === "rejected" && request.rejectReason && (
              <div className="mt-2 p-3 bg-red-50 rounded-lg">
                <p className="text-sm font-medium text-red-800">Motivo da recusa:</p>
                <p className="text-sm text-red-700">{request.rejectReason}</p>
              </div>
            )}
          </CardContent>
        </Card>
      ))
    )}
  </div>
</TabsContent>

          <TabsContent value="support">
            <div className="space-y-6">
              {sectionErrors.support && (
                <Alert variant="destructive">
                  <AlertDescription>
                    Não foi possível carregar os tickets: {sectionErrors.support}. Verifique a sessão/token de admin e tente recarregar.
                  </AlertDescription>
                </Alert>
              )}
              {loading ? (
                <div className="flex justify-center">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : supportTickets.length === 0 ? (
                <Card>
                  <CardContent className="text-center py-12">
                    <p className="text-gray-500">Nenhum ticket de suporte encontrado</p>
                  </CardContent>
                </Card>
              ) : (
                supportTickets.map((ticket) => (
                  <Card key={ticket._id}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-semibold">{ticket.name}</h3>
                          <p className="text-sm text-gray-600">
                            @{ticket.username} • {ticket.email}
                          </p>
                        </div>
                        <Badge variant={ticket.status === "open" ? "default" : "secondary"}>
                          {ticket.status === "open" ? "Aberto" : "Fechado"}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <label className="text-sm font-medium">Assunto:</label>
                        <p>{ticket.subject}</p>
                      </div>

                      <div>
                        <label className="text-sm font-medium">Mensagem:</label>
                        <p className="mt-1 whitespace-pre-wrap">{ticket.message}</p>
                      </div>

                      <div>
                        <label className="text-sm font-medium">Data:</label>
                        <p>{formatDateSafe(ticket.createdAt)}</p>
                      </div>

                      {ticket.status === "open" && (
                        <Button onClick={() => handleSupportTicket(ticket._id, "close")} variant="outline">
                          Fechar Ticket
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="reports">
            <div className="space-y-6">
              {sectionErrors.reports && (
                <Alert variant="destructive">
                  <AlertDescription>Não foi possível carregar as denúncias: {sectionErrors.reports}</AlertDescription>
                </Alert>
              )}
              {loading ? (
                <div className="flex justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>
              ) : postReports.length === 0 ? (
                <Card><CardContent className="text-center py-12"><p className="text-gray-500">Nenhuma denúncia de post encontrada</p></CardContent></Card>
              ) : (
                postReports.map((report) => (
                  <Card key={report._id}>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="shrink-0">
                            <AvatarImage src={report.author?.avatar || "/placeholder.svg"} />
                            <AvatarFallback>{report.author?.name?.[0] || "?"}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <h3 className="truncate font-semibold">{report.author?.name || "Autor desconhecido"}</h3>
                            <p className="truncate text-sm text-gray-500">
                              Denunciado por {report.reporter?.name || "usuário"} • {formatDateSafe(report.createdAt)}
                            </p>
                          </div>
                        </div>
                        <Badge className="shrink-0 whitespace-nowrap" variant={report.status === "pending" ? "default" : report.status === "post_removed" || report.status === "page_removed" ? "destructive" : "secondary"}>
                          {report.status === "pending" ? "Pendente" : report.status === "post_removed" ? "Post removido" : report.status === "page_removed" ? "Página removida" : "Rejeitada"}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Motivo da denúncia</label>
                        <p className="mt-1 text-sm font-medium text-slate-800">
                          {report.reason}
                          {report.subreason ? <span className="font-normal text-slate-600"> — {report.subreason}</span> : null}
                        </p>
                        {report.details && <p className="mt-1 text-sm text-slate-600">{report.details}</p>}
                      </div>
                      {report.post?.moderation && (
                        <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
                          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-violet-600">
                            <Bot className="h-3.5 w-3.5" /> Parecer da IA
                          </p>
                          <p className="mt-1 text-sm text-violet-900">
                            <span className="font-medium">{report.post.moderation.category}</span>
                            {" · "}risco {report.post.moderation.riskScore}/100
                            {" · "}{report.post.moderation.status}
                            {report.post.moderation.reason ? ` — ${report.post.moderation.reason}` : ""}
                          </p>
                        </div>
                      )}
                      {report.page ? (
                        <div className="space-y-3">
                          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                            <Avatar className="h-10 w-10 shrink-0 border border-gray-200">
                              <AvatarImage src={report.page.avatar || "/placeholder.svg"} />
                              <AvatarFallback>{report.page.name?.[0] || "P"}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{report.page.name}</p>
                              <p className="truncate text-xs text-gray-500">
                                {report.page.category}
                                {report.page.customUrl ? ` • /page/${report.page.customUrl}` : ""}
                              </p>
                            </div>
                            <Badge variant="outline" className="ml-auto shrink-0 whitespace-nowrap">Página</Badge>
                          </div>
                          <p className="text-xs text-gray-400">
                            Denunciante confidencial: a identidade de quem denunciou nunca é exibida nem enviada ao dono.
                          </p>
                          {report.status === "pending" && (
                            <div className="flex w-full gap-2">
                              <Button variant="destructive" className="flex-1 py-2.5 text-sm" onClick={() => handleReport(report._id, "punish_page")}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                Punir e remover página
                              </Button>
                              <Button variant="outline" className="flex-1 py-2.5 text-sm" onClick={() => handleReport(report._id, "reject")}>
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Rejeitar
                              </Button>
                            </div>
                          )}
                          {report.status === "page_removed" && (
                            <Badge variant="destructive" className="whitespace-nowrap">Página removida</Badge>
                          )}
                        </div>
                      ) : report.conversationMessages ? (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Mensagens partilhadas por quem denunciou (conversa cifrada)
                          </p>
                          {report.conversationMessages.map((m, i) => (
                            <div key={i} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                              <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>
                              <p className="mt-1 text-[11px] text-gray-400">
                                {m.senderId === report.author?._id ? report.author?.name : report.reporter?.name} • {formatDateSafe(m.createdAt)} •{" "}
                                {m.verified ? (
                                  <span className="font-medium text-emerald-600">assinatura verificada</span>
                                ) : (
                                  <span className="font-medium text-amber-600">sem assinatura válida</span>
                                )}
                              </p>
                            </div>
                          ))}
                          {report.status === "pending" && (
                            <Button variant="outline" className="w-full py-2.5 text-sm" onClick={() => handleReport(report._id, "reject")}>
                              <CheckCircle className="mr-2 h-4 w-4" />
                              Rejeitar denúncia
                            </Button>
                          )}
                        </div>
                      ) : report.post ? (
                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                          <p className="text-sm whitespace-pre-wrap break-words">{report.post.content || "Post com imagem"}</p>
                          {report.post.image && (
                            <img src={report.post.image} alt="" className="mt-2 max-h-52 w-full rounded-lg object-cover" />
                          )}
                          <a href={`/post/${report.post._id}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-blue-600 underline">
                            Abrir o post
                          </a>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500">O post já não existe.</p>
                      )}
                      {report.status === "pending" && report.post && (
                        <div className="flex gap-2 w-full">
                          <Button variant="destructive" className="flex-1 text-sm py-2.5" onClick={() => handleReport(report._id, "remove_post")}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Remover post
                          </Button>
                          <Button variant="outline" className="flex-1 text-sm py-2.5" onClick={() => handleReport(report._id, "reject")}>
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Rejeitar
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="announcements">
            <div className="space-y-6">
              <Card>
                <CardHeader><CardTitle>Novo aviso / anúncio</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Título</label>
                    <Input
                      placeholder="Ex.: Nova funcionalidade na SocializeNow"
                      value={announcementForm.title}
                      onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Mensagem</label>
                    <Textarea
                      placeholder="Escreva o aviso que vai cair na caixa do contato SocializeNow de todos os usuários..."
                      rows={4}
                      value={announcementForm.content}
                      onChange={(e) => setAnnouncementForm({ ...announcementForm, content: e.target.value })}
                    />
                  </div>
                  <Button onClick={handleAnnouncement} disabled={!announcementForm.title.trim() || !announcementForm.content.trim()}>
                    <Megaphone className="h-4 w-4 mr-2" />
                    Enviar para todos
                  </Button>
                  {announcementSuccess && (
                    <Alert><AlertDescription>{announcementSuccess}</AlertDescription></Alert>
                  )}
                </CardContent>
              </Card>

              {announcements.map((announcement) => (
                <Card key={announcement._id}>
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold">{announcement.title}</h3>
                      <span className="shrink-0 text-xs text-gray-500">{formatDateSafe(announcement.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm whitespace-pre-wrap">{announcement.content}</p>
                    <p className="mt-2 text-xs text-gray-500">Enviado para {announcement.recipientsCount} usuários</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="badges">
            <Card>
              <CardHeader>
                <CardTitle>Atribuir Selo Manualmente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <label className="text-sm font-medium">Buscar utilizador</label>
                  <div className="relative mt-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      placeholder="Buscar por nome, @usuário ou e-mail..."
                      value={badgeQuery}
                      onChange={(e) => handleBadgeSearch(e.target.value)}
                      className="pl-9"
                    />
                    {badgeSearching && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" />
                    )}
                  </div>
                  {badgeResults.length > 0 && (
                    <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                      {badgeResults.map((user) => (
                        <button
                          key={user._id}
                          type="button"
                          onClick={() => handleSelectBadgeUser(user)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-gray-50"
                        >
                          <Avatar className="h-9 w-9 shrink-0">
                            <AvatarImage src={user.avatar || "/placeholder.svg"} />
                            <AvatarFallback>{user.name?.[0] || "?"}</AvatarFallback>
                          </Avatar>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{user.name}</span>
                            <span className="block truncate text-xs text-gray-500">
                              @{user.username || "—"} • {user.email}
                            </span>
                          </span>
                          {user.badgeType && (
                            <Badge variant="outline" className="shrink-0 text-xs">{user.badgeType}</Badge>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {selectedBadgeUser && (
                  <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <Avatar className="shrink-0">
                      <AvatarImage src={selectedBadgeUser.avatar || "/placeholder.svg"} />
                      <AvatarFallback>{selectedBadgeUser.name?.[0] || "?"}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{selectedBadgeUser.name}</p>
                      <p className="truncate text-xs text-gray-500">
                        @{selectedBadgeUser.username || "—"} • {selectedBadgeUser.email}
                      </p>
                    </div>
                    <Badge variant={selectedBadgeUser.isVerified ? "default" : "outline"} className="shrink-0 whitespace-nowrap">
                      {selectedBadgeUser.isVerified ? selectedBadgeUser.badgeType || "verificado" : "Sem selo"}
                    </Badge>
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium">Tipo de Selo</label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {BADGE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setManualBadgeType(option.value)}
                        className={
                          manualBadgeType === option.value
                            ? "rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                            : "rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
                        }
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex w-full flex-wrap gap-2">
                  <Button onClick={handleSetManualBadge} disabled={!manualBadgeUserId} className="flex-1">
                    <Shield className="h-4 w-4 mr-2" />
                    Atribuir Selo
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleRemoveBadge}
                    disabled={!manualBadgeUserId || !selectedBadgeUser?.isVerified}
                    className="flex-1 text-red-600 hover:text-red-700"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Remover Selo
                  </Button>
                </div>
                {badgeSuccess && (
                  <Alert>
                    <AlertDescription>{badgeSuccess}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
