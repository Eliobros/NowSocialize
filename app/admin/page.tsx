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
import { CheckCircle, XCircle, Shield, MessageSquare, Loader2, Flag, Megaphone, Trash2 } from "lucide-react"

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
  reason: string
  subreason?: string
  details?: string
  status: string
  createdAt: string
  post: { _id: string; content: string; image?: string | null; createdAt: string } | null
  author: { _id: string; name: string; username: string; avatar: string } | null
  reporter: { _id: string; name: string; username: string } | null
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
      load("reports", "/api/admin/reports", (d) => setPostReports(d.reports || [])),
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

  const handleReport = async (reportId: string, action: "remove_post" | "reject") => {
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
          <TabsList className="flex w-full flex-col h-auto sm:flex-row">
  <TabsTrigger value="verify" className="w-full gap-2">
    <Shield className="h-4 w-4" />
    Verificações ({verifyRequests.filter((r) => r.verificationStatus === "awaiting_team_review").length})
  </TabsTrigger>
  <TabsTrigger value="support" className="w-full gap-2">
    <MessageSquare className="h-4 w-4" />
    Suporte ({supportTickets.filter((t) => t.status === "open").length})
  </TabsTrigger>
  <TabsTrigger value="badges" className="w-full gap-2">
    <Shield className="h-4 w-4" />
    Selos
  </TabsTrigger>
  <TabsTrigger value="reports" className="w-full gap-2">
    <Flag className="h-4 w-4" />
    Denúncias ({postReports.filter((r) => r.status === "pending").length})
  </TabsTrigger>
  <TabsTrigger value="announcements" className="w-full gap-2">
    <Megaphone className="h-4 w-4" />
    Avisos
  </TabsTrigger>
</TabsList>
          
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
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarImage src={request.user.avatar || "/placeholder.svg"} />
                  <AvatarFallback>{request.user.name[0]}</AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="font-semibold">{request.user.name}</h3>
                  <p className="text-sm text-gray-500">@{request.user.username} • {request.user.email}</p>
                </div>
              </div>
              <div className="flex flex-col gap-1 items-end">
                <Badge variant={
                  request.verificationStatus === "awaiting_team_review" ? "default" :
                  request.verificationStatus === "approved" ? "secondary" :
                  request.verificationStatus === "rejected" ? "destructive" : "outline"
                }>
                  {request.verificationStatus === "pending_identity" && "⏳ Verificando identidade"}
                  {request.verificationStatus === "awaiting_team_review" && "🔍 Aguardando equipe"}
                  {request.verificationStatus === "approved" && "✅ Aprovado"}
                  {request.verificationStatus === "rejected" && "❌ Rejeitado"}
                </Badge>
                <Badge variant="outline" className="text-xs">
                  {request.identityStatus === "identity_verified" ? "🪪 Identidade verificada" : "⏳ Identidade pendente"}
                </Badge>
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
                <p className="text-sm">{new Date(request.submittedAt).toLocaleString("pt-BR")}</p>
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
                        <p>{new Date(ticket.createdAt).toLocaleString("pt-BR")}</p>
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
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarImage src={report.author?.avatar || "/placeholder.svg"} />
                            <AvatarFallback>{report.author?.name?.[0] || "?"}</AvatarFallback>
                          </Avatar>
                          <div>
                            <h3 className="font-semibold">{report.author?.name || "Autor desconhecido"}</h3>
                            <p className="text-sm text-gray-500">
                              Denunciado por {report.reporter?.name || "usuário"} • {new Date(report.createdAt).toLocaleString("pt-BR")}
                            </p>
                          </div>
                        </div>
                        <Badge variant={report.status === "pending" ? "default" : report.status === "post_removed" ? "destructive" : "secondary"}>
                          {report.status === "pending" ? "Pendente" : report.status === "post_removed" ? "Post removido" : "Rejeitada"}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <label className="text-sm font-medium">Motivo da denúncia:</label>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge>{report.reason}</Badge>
                          {report.subreason && <Badge variant="outline">{report.subreason}</Badge>}
                        </div>
                        {report.details && <p className="mt-2 text-sm text-gray-600">{report.details}</p>}
                      </div>
                      {report.post ? (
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
                      <span className="text-xs text-gray-500">{new Date(announcement.createdAt).toLocaleString("pt-BR")}</span>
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
                <div>
                  <label className="text-sm font-medium">ID do Usuário</label>
                  <Input
                    placeholder="Cole o ID do usuário aqui"
                    value={manualBadgeUserId}
                    onChange={(e) => setManualBadgeUserId(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Tipo de Selo</label>
                  <select
                    value={manualBadgeType}
                    onChange={(e) => setManualBadgeType(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                <Button onClick={handleSetManualBadge} disabled={!manualBadgeUserId}>
                  <Shield className="h-4 w-4 mr-2" />
                  Atribuir Selo
                </Button>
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
