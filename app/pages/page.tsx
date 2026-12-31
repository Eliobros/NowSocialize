"use client"

import React, { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { toast } from "@/components/ui/use-toast"
import { Navbar } from "@/components/navbar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { 
  Loader2, 
  Plus, 
  Edit, 
  Trash2, 
  Globe, 
  Lock, 
  Users, 
  FileText,
  Settings,
  Eye,
  MoreHorizontal,
  Search as SearchIcon,
  TrendingUp
} from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface Page {
  _id: string
  name: string
  description: string
  category: string
  isPublic: boolean
  customUrl?: string
  avatar?: string
  coverImage?: string
  ownerId: string
  followersCount: number
  postsCount: number
  isVerified: boolean
  createdAt: string
  updatedAt: string
}

const CATEGORIES = [
  "Tecnologia",
  "Negócios",
  "Educação",
  "Entretenimento",
  "Esportes",
  "Saúde",
  "Arte",
  "Música",
  "Culinária",
  "Viagem",
  "Moda",
  "Outros"
]

interface DiscoverPage {
  _id: string
  name: string
  description: string
  category: string
  customUrl?: string | null
  avatar?: string
  isVerified?: boolean
  followersCount?: number
  isFollowing?: boolean
}

export default function PagesPage() {
  const [activeTab, setActiveTab] = useState("descobrir")
  const [publicHost, setPublicHost] = useState("socializenow-rho.vercel.app")
  const [pages, setPages] = useState<Page[]>([])
  const [discoverPages, setDiscoverPages] = useState<DiscoverPage[]>([])
  const [followBusyIds, setFollowBusyIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [selectedPage, setSelectedPage] = useState<Page | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category: "",
    isPublic: true,
    customUrl: "",
    avatar: "",
    coverImage: ""
  })
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState("")
  const [coverPreview, setCoverPreview] = useState("")

  const handleImagePick = (kind: "avatar" | "cover", file: File | null) => {
    if (!file) return
    const preview = URL.createObjectURL(file)
    if (kind === "avatar") {
      setAvatarFile(file)
      setAvatarPreview(preview)
    } else {
      setCoverFile(file)
      setCoverPreview(preview)
    }
  }

  const uploadPageImage = async (file: File, kind: "avatar" | "cover"): Promise<string> => {
    const token = localStorage.getItem("token")
    const fd = new FormData()
    fd.append("file", file)
    fd.append("kind", kind)
    const res = await fetch("/api/pages/upload-image", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.url) throw new Error(data?.error || "Falha no upload da imagem")
    return data.url as string
  }

  // Sobe avatar/capa escolhidos e devolve o formData já com as URLs finais
  const withUploadedImages = async () => {
    const next = { ...formData }
    if (avatarFile) next.avatar = await uploadPageImage(avatarFile, "avatar")
    if (coverFile) next.coverImage = await uploadPageImage(coverFile, "cover")
    return next
  }

  const resetImagePicks = () => {
    setAvatarFile(null)
    setCoverFile(null)
    setAvatarPreview("")
    setCoverPreview("")
  }

  useEffect(() => {
    setPublicHost(window.location.host)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    ;(async () => {
      const mine = await fetchPages()
      // Abertura inteligente: com páginas próprias abre em "Minhas Páginas",
      // sem nenhuma abre em "Descobrir"
      setActiveTab(mine > 0 ? "my-pages" : "descobrir")
    })()
    fetchDiscoverPages()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  const fetchDiscoverPages = async () => {
    try {
      const token = localStorage.getItem("token")
      const res = await fetch("/api/pages?discover=1", {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => null)
      if (res.ok) setDiscoverPages(data.pages || [])
    } catch {
      // descobrir é complementar: falha silenciosa
    }
  }

  const handleDiscoverFollow = async (page: DiscoverPage) => {
    const token = localStorage.getItem("token")
    if (!token) return
    setFollowBusyIds((prev) => new Set(prev).add(page._id))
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
      setDiscoverPages((prev) =>
        prev.map((p) =>
          p._id === page._id
            ? { ...p, isFollowing: data.following, followersCount: data.followersCount }
            : p
        )
      )
    } catch {
      toast({ title: "Erro de conexão", variant: "destructive" })
    } finally {
      setFollowBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(page._id)
        return next
      })
    }
  }

  const fetchPages = async (): Promise<number> => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/pages", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setPages(data.pages)
        return Array.isArray(data.pages) ? data.pages.length : 0
      }
      setError("Erro ao carregar páginas")
      return 0
    } catch (error) {
      setError("Erro de conexão")
      return 0
    } finally {
      setLoading(false)
    }
  }

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError("")

    try {
      const token = localStorage.getItem("token")
      const payload = await withUploadedImages()
      const response = await fetch("/api/pages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Página criada com sucesso!")
        setShowCreateDialog(false)
        setFormData({
          name: "",
          description: "",
          category: "",
          isPublic: true,
          customUrl: "",
          avatar: "",
          coverImage: ""
        })
        resetImagePicks()
        fetchPages()
      } else {
        setError(data.error || "Erro ao criar página")
      }
    } catch (error: any) {
      setError(error?.message || "Erro de conexão")
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditPage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPage) return

    setSubmitting(true)
    setError("")

    try {
      const token = localStorage.getItem("token")
      const payload = await withUploadedImages()
      const response = await fetch(`/api/pages/${selectedPage._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Página atualizada com sucesso!")
        setShowEditDialog(false)
        setSelectedPage(null)
        resetImagePicks()
        fetchPages()
      } else {
        setError(data.error || "Erro ao atualizar página")
      }
    } catch (error: any) {
      setError(error?.message || "Erro de conexão")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeletePage = async () => {
    if (!selectedPage) return

    setSubmitting(true)
    setError("")

    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/pages/${selectedPage._id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Página deletada com sucesso!")
        setShowDeleteDialog(false)
        setSelectedPage(null)
        fetchPages()
      } else {
        setError(data.error || "Erro ao deletar página")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setSubmitting(false)
    }
  }

  const openEditDialog = (page: Page) => {
    setSelectedPage(page)
    resetImagePicks()
    setFormData({
      name: page.name,
      description: page.description,
      category: page.category,
      isPublic: page.isPublic,
      customUrl: page.customUrl || "",
      avatar: page.avatar || "",
      coverImage: page.coverImage || ""
    })
    setShowEditDialog(true)
  }

  const openDeleteDialog = (page: Page) => {
    setSelectedPage(page)
    setShowDeleteDialog(true)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold">Páginas</h1>
            <p className="text-muted-foreground mt-2">Descobre páginas e gere as tuas comunidades</p>
          </div>
          <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Criar Página
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl overflow-x-hidden">
              <DialogHeader>
                <DialogTitle>Criar Nova Página</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreatePage} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="name">Nome da Página *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Nome da sua página"
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="category">Categoria *</Label>
                    <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione uma categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map((cat) => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="description">Descrição *</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Descreva sua página..."
                    rows={3}
                    required
                  />
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor="pageAvatar">Foto da página (avatar)</Label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <Avatar className="h-12 w-12 shrink-0 border border-gray-200">
                        <AvatarImage src={avatarPreview || formData.avatar || undefined} className="object-cover" />
                        <AvatarFallback className="bg-blue-600 text-white">P</AvatarFallback>
                      </Avatar>
                      <Input
                        id="pageAvatar"
                        type="file"
                        accept="image/*"
                        className="w-full min-w-0 text-xs"
                        onChange={(e) => handleImagePick("avatar", e.target.files?.[0] || null)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="pageCover">Foto de capa</Label>
                    <div className="mt-1.5 space-y-2">
                      {(coverPreview || formData.coverImage) && (
                        <img src={coverPreview || formData.coverImage} alt="" className="h-16 w-full rounded-lg object-cover" />
                      )}
                      <Input
                        id="pageCover"
                        type="file"
                        accept="image/*"
                        className="w-full min-w-0 text-xs"
                        onChange={(e) => handleImagePick("cover", e.target.files?.[0] || null)}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="customUrl">URL Personalizada</Label>
                  <Input
                    id="customUrl"
                    value={formData.customUrl}
                    onChange={(e) => setFormData({ ...formData, customUrl: e.target.value })}
                    placeholder="minha-pagina-legal"
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Sua página ficará em: {publicHost}/page/{formData.customUrl || "url-personalizada"}
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    checked={formData.isPublic}
                    onCheckedChange={(checked) => setFormData({ ...formData, isPublic: checked })}
                  />
                  <Label>Página pública</Label>
                  <p className="text-sm text-muted-foreground">
                    {formData.isPublic ? "Qualquer pessoa pode ver" : "Apenas seguidores podem ver"}
                  </p>
                </div>

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Criar Página
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="mb-6 border-green-200 bg-green-50">
            <AlertDescription className="text-green-800">{success}</AlertDescription>
          </Alert>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="discover">Descobrir</TabsTrigger>
            <TabsTrigger value="my-pages">Minhas Páginas</TabsTrigger>
          </TabsList>

          <TabsContent value="my-pages">
            {pages.length === 0 ? (
              <Card>
                <CardContent className="text-center py-12">
                  <FileText className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold mb-2">Nenhuma página ainda</h3>
                  <p className="text-muted-foreground mb-6">
                    Crie sua primeira página para começar a construir sua comunidade
                  </p>
                  <Button onClick={() => setShowCreateDialog(true)} className="gap-2">
                    <Plus className="h-4 w-4" />
                    Criar Primeira Página
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {pages.map((page) => (
                  <Card key={page._id} className="overflow-hidden hover:shadow-lg transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-12 w-12">
                            <AvatarImage src={page.avatar} />
                            <AvatarFallback className="bg-blue-600 text-white">
                              {page.name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <h3 className="font-semibold text-lg flex items-center gap-2">
                              {page.name}
                              {page.isVerified && <Badge variant="secondary">✓</Badge>}
                            </h3>
                            <p className="text-sm text-muted-foreground">{page.category}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1.5 px-2 text-xs"
                            onClick={() => router.push(`/page/${page.customUrl || page._id}`)}
                            title="Abrir perfil público"
                          >
                            <Eye className="h-4 w-4" />
                            <span className="hidden sm:inline">Ver página</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1.5 px-2 text-xs"
                            onClick={() => openEditDialog(page)}
                            title="Editar página"
                          >
                            <Edit className="h-4 w-4" />
                            <span className="hidden sm:inline">Editar</span>
                          </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => router.push(`/page/${page.customUrl || page._id}`)}>
                              <Eye className="h-4 w-4 mr-2" />
                              Ver Página
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEditDialog(page)}>
                              <Edit className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openDeleteDialog(page)}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Deletar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-foreground text-sm mb-4 line-clamp-2">{page.description}</p>
                      
                      <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
                        <div className="flex items-center gap-1">
                          <Users className="h-4 w-4" />
                          {page.followersCount} seguidores
                        </div>
                        <div className="flex items-center gap-1">
                          <FileText className="h-4 w-4" />
                          {page.postsCount} posts
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {page.isPublic ? (
                            <Badge variant="secondary" className="gap-1">
                              <Globe className="h-3 w-3" />
                              Pública
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1">
                              <Lock className="h-3 w-3" />
                              Privada
                            </Badge>
                          )}
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => router.push(`/page/${page._id}`)}
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          Ver
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="discover">
            <div className="space-y-3">
              {discoverPages.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-12 text-center">
                    <TrendingUp className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
                    <h3 className="mb-2 text-lg font-semibold text-foreground">Ainda não há páginas para descobrir</h3>
                    <p className="text-sm text-muted-foreground">
                      Sê a primeira pessoa a criar uma página na SocializeNow.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                discoverPages.map((page) => (
                  <Card key={page._id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center gap-3">
                        <Link href={`/page/${page.customUrl || page._id}`} className="shrink-0">
                          <Avatar className="h-12 w-12 border border-gray-200">
                            <AvatarImage src={page.avatar} className="object-cover" />
                            <AvatarFallback className="bg-indigo-600 text-white">
                              {page.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/page/${page.customUrl || page._id}`}
                            className="block truncate font-semibold hover:text-blue-600"
                          >
                            {page.name}
                            {page.isVerified && <span className="ml-1 text-blue-500">✓</span>}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">
                            {page.category} • {page.followersCount || 0} seguidores
                          </p>
                          {page.description && (
                            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{page.description}</p>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant={page.isFollowing ? "outline" : "default"}
                          className="shrink-0 rounded-full px-4 text-xs font-semibold"
                          disabled={followBusyIds.has(page._id)}
                          onClick={() => handleDiscoverFollow(page)}
                        >
                          {followBusyIds.has(page._id) ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : page.isFollowing ? (
                            "Seguindo"
                          ) : (
                            "Seguir"
                          )}
                        </Button>
                      </div>
                    </CardHeader>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>

        {/* Edit Dialog */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl overflow-x-hidden">
            <DialogHeader>
              <DialogTitle>Editar Página</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleEditPage} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="editName">Nome da Página *</Label>
                  <Input
                    id="editName"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="editCategory">Categoria *</Label>
                  <Select value={formData.category} onValueChange={(value) => setFormData({ ...formData, category: value })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="editDescription">Descrição *</Label>
                <Textarea
                  id="editDescription"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                  required
                />
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="editPageAvatar">Foto da página (avatar)</Label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <Avatar className="h-12 w-12 shrink-0 border border-gray-200">
                      <AvatarImage src={avatarPreview || formData.avatar || undefined} className="object-cover" />
                      <AvatarFallback className="bg-blue-600 text-white">P</AvatarFallback>
                    </Avatar>
                    <Input
                      id="editPageAvatar"
                      type="file"
                      accept="image/*"
                      className="w-full min-w-0 text-xs"
                      onChange={(e) => handleImagePick("avatar", e.target.files?.[0] || null)}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="editPageCover">Foto de capa</Label>
                  <div className="mt-1.5 space-y-2">
                    {(coverPreview || formData.coverImage) && (
                      <img src={coverPreview || formData.coverImage} alt="" className="h-16 w-full rounded-lg object-cover" />
                    )}
                    <Input
                      id="editPageCover"
                      type="file"
                      accept="image/*"
                      className="w-full min-w-0 text-xs"
                      onChange={(e) => handleImagePick("cover", e.target.files?.[0] || null)}
                    />
                  </div>
                </div>
              </div>

              <div>
                <Label htmlFor="editCustomUrl">URL Personalizada</Label>
                <Input
                  id="editCustomUrl"
                  value={formData.customUrl}
                  onChange={(e) => setFormData({ ...formData, customUrl: e.target.value })}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  checked={formData.isPublic}
                  onCheckedChange={(checked) => setFormData({ ...formData, isPublic: checked })}
                />
                <Label>Página pública</Label>
              </div>

              <div className="flex gap-3 justify-end">
                <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Salvar Alterações
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete Dialog */}
        <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="text-red-600">Deletar Página</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-muted-foreground">
                Tem certeza de que deseja deletar a página "{selectedPage?.name}"? 
                Esta ação não pode ser desfeita.
              </p>
              <div className="flex gap-3 justify-end">
                <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
                  Cancelar
                </Button>
                <Button variant="destructive" onClick={handleDeletePage} disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Deletar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}