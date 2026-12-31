"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { PostCard } from "@/components/post-card"
import { RichText } from "@/components/RichText"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Edit, MessageSquare, Settings, Shield, Camera, Menu, LogOut, Palette, Award, GraduationCap, Info, Flag } from "lucide-react"
import { VerifiedBadge } from "@/components/verified-badge"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"

interface UserProfile {
  _id: string
  name: string
  username: string
  email: string
  bio: string
  avatar: string
  followers: number
  following: number
  postsCount: number
  createdAt: string
  cover?: string
  isVerified: boolean
  badgeType?: string
}

interface Post {
  _id: string
  content: string
  author: {
    name: string
    email: string
  }
  createdAt: string
  likes: number
}

export default function ProfilePage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [activeTab, setActiveTab] = useState("posts")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const [uploadingCover, setUploadingCover] = useState(false)
  const router = useRouter()
  const [mentionQuery, setMentionQuery] = useState("")
  const [mentionUsers, setMentionUsers] = useState<{ _id: string; name: string; username: string }[]>([])
  const [showMentionDropdown, setShowMentionDropdown] = useState(false)
  const [mentionCursorPos, setMentionCursorPos] = useState(0)
  const [mentionedUserIds, setMentionedUserIds] = useState<Record<string, string>>({})
  const [profileForm, setProfileForm] = useState({
    name: "",
    username: "",
    bio: "",
  })

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  })

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchProfile()
    fetchUserPosts()
  }, [router])

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setProfile(data.profile)
        setProfileForm({
          name: data.profile.name,
          username: data.profile.username || "",
          bio: data.profile.bio || "",
        })
	if (data.profile.bio) {
    resolveMentions(data.profile.bio)
  }
      } else {
        setError("Erro ao carregar perfil")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setLoading(false)
    }
  }

  const fetchUserPosts = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/posts", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setPosts(data.posts)
      }
    } catch (error) {
      console.error("Erro ao carregar posts do usuário")
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Validar tipo de arquivo
    if (!file.type.startsWith("image/")) {
      setError("Por favor, selecione apenas arquivos de imagem")
      return
    }

    // Validar tamanho (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5MB")
      return
    }

    setUploading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("avatar", file)

      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Foto de perfil atualizada com sucesso!")
        fetchProfile()
	fetchUserPosts()
      } else {
        setError(data.error || "Erro ao fazer upload da imagem")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setUploading(false)
    }
  }

  const handleCoverUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setError("Por favor, selecione apenas arquivos de imagem")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5MB")
      return
    }
    setUploadingCover(true)
    setError("")
    try {
      const formData = new FormData()
      formData.append("cover", file)
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/cover", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })
      const data = await response.json()
      if (response.ok) {
        setSuccess("Foto de capa atualizada com sucesso!")
        fetchProfile()
      } else {
        setError(data.error || "Erro ao fazer upload da capa")
      }
    } catch {
      setError("Erro de conexão")
    } finally {
      setUploadingCover(false)
    }
  }

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setUpdating(true)
    setError("")
    setSuccess("")

    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(profileForm),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Perfil atualizado com sucesso!")
        fetchProfile()
      } else {
        setError(data.error || "Erro ao atualizar perfil")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setUpdating(false)
    }
  }

  const resolveMentions = async (bio: string) => {
  const matches = bio.match(/@(\w+)/g) || []
  const usernames = [...new Set(matches.map((m) => m.slice(1)))]
  if (usernames.length === 0) return

  const token = localStorage.getItem("token")
  const map: Record<string, string> = {}

  await Promise.all(
    usernames.map(async (username) => {
      try {
        const res = await fetch(`/api/search/users?q=${encodeURIComponent(username)}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (res.ok) {
          const data = await res.json()
          const exactMatch = (data.users || []).find((u: any) => u.username === username)
          if (exactMatch) {
            map[username] = exactMatch._id
          }
        }
      } catch {}
    })
  )

  setMentionedUserIds(map)
}

  const searchMentionUsers = async (query: string) => {
  if (query.length < 1) {
    setMentionUsers([])
    setShowMentionDropdown(false)
    return
  }
  try {
    const token = localStorage.getItem("token")
    const response = await fetch(`/api/search/users?q=${encodeURIComponent(query)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (response.ok) {
      const data = await response.json()
      setMentionUsers(data.users || [])
      setShowMentionDropdown((data.users || []).length > 0)
    }
  } catch {
    setShowMentionDropdown(false)
  }
}

const renderMentions = (text: string) => {
  const parts = text.split(/(@\w+)/g)
  return parts.map((part, i) => {
    if (part.startsWith("@")) {
      const username = part.slice(1)
      const userId = mentionedUserIds[username]
      if (userId) {
        return (
          <Link key={i} href={`/profile/${userId}`} className="text-primary font-semibold hover:underline">
            {part}
          </Link>
        )
      }
      return <span key={i} className="text-primary font-semibold">{part}</span>
    }
    return part
  })
}

const handleBioChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
  const value = e.target.value
  const cursorPos = e.target.selectionStart || 0
  setProfileForm({ ...profileForm, bio: value })
  setMentionCursorPos(cursorPos)

  const textBeforeCursor = value.slice(0, cursorPos)
  const mentionMatch = textBeforeCursor.match(/@(\w*)$/)
  if (mentionMatch) {
    const query = mentionMatch[1]
    setMentionQuery(query)
    searchMentionUsers(query)
  } else {
    setShowMentionDropdown(false)
    setMentionQuery("")
  }
}

const insertBioMention = (username: string) => {
  const bio = profileForm.bio
  const textBeforeCursor = bio.slice(0, mentionCursorPos)
  const textAfterCursor = bio.slice(mentionCursorPos)
  const beforeMention = textBeforeCursor.replace(/@\w*$/, "")
  setProfileForm({ ...profileForm, bio: `${beforeMention}@${username} ${textAfterCursor}` })
  setShowMentionDropdown(false)
  setMentionQuery("")
}

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setUpdating(true)
    setError("")
    setSuccess("")

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError("As senhas não coincidem")
      setUpdating(false)
      return
    }

    if (passwordForm.newPassword.length < 6) {
      setError("A nova senha deve ter pelo menos 6 caracteres")
      setUpdating(false)
      return
    }

    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Senha alterada com sucesso!")
        setPasswordForm({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        })
      } else {
        setError(data.error || "Erro ao alterar senha")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setUpdating(false)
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

  const handleLogout = () => {
    localStorage.removeItem("token")
    window.location.href = "/login"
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

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="container mx-auto px-4 py-8">
          <Alert variant="destructive">
            <AlertDescription>Perfil não encontrado</AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Header do Perfil */}
        <div className="mb-6">
          <div className="h-24 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 relative overflow-hidden">
            {profile.cover && (
              <img src={profile.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <button
              type="button"
              aria-label="Alterar foto de capa"
              className="absolute bottom-3 right-3 p-2 rounded-full bg-black/30 text-white backdrop-blur-sm disabled:opacity-60"
              onClick={() => coverInputRef.current?.click()}
              disabled={uploadingCover}
            >
              {uploadingCover ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Camera className="h-4 w-4" strokeWidth={2} />}
            </button>
            <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            <div className="absolute top-3 right-3">
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <button
                    type="button"
                    aria-label="Abrir menu"
                    className="p-2 rounded-full bg-black/30 text-white backdrop-blur-sm"
                  >
                    <Menu className="h-5 w-5" strokeWidth={2} />
                  </button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[250px] flex flex-col">
                  <div className="flex flex-1 flex-col gap-1 pt-6">
                    <h3 className="text-lg font-semibold mb-3 px-2">Menu</h3>
                    <Button variant="ghost" className="justify-start gap-3" onClick={() => router.push("/messages")}>
                      <GraduationCap className="h-5 w-5" />
                      Edição Escolar
                    </Button>
                    <Button
                      variant="ghost"
                      className="justify-start gap-3"
                      onClick={() => {
                        setMenuOpen(false)
                        router.push("/pages")
                      }}
                    >
                      <Flag className="h-5 w-5" />
                      Páginas
                    </Button>
                    <Button variant="ghost" className="justify-start gap-3" onClick={() => router.push("/settings")}>
                      <Award className="h-5 w-5" />
                      Verificado
                    </Button>
                    <Button variant="ghost" className="justify-start gap-3" onClick={() => alert("Funcionalidade em breve!")}>
                      <Palette className="h-5 w-5" />
                      Mudar Tema
                    </Button>
                    <Button variant="ghost" className="justify-start gap-3" onClick={() => router.push("/settings")}>
                      <Settings className="h-5 w-5" />
                      Configurações
                    </Button>
                    <Button variant="ghost" className="justify-start gap-3" onClick={() => router.push("/sobre")}>
                      <Info className="h-5 w-5" />
                      Sobre a SocializeNow
                    </Button>
                  </div>
                  <div className="border-t border-border pt-3 pb-2">
                    <Button
                      variant="ghost"
                      onClick={handleLogout}
                      className="w-full justify-start gap-3 text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-5 w-5" />
                      Sair
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          <div className="relative -mt-10 mx-auto w-20">
            <Avatar className="w-20 h-20 rounded-full border-4 border-white bg-white shadow-sm">
              <AvatarImage src={profile.avatar || "/placeholder.svg"} alt={profile.name} className="object-cover" />
              <AvatarFallback className="bg-blue-600 text-white text-xl">
                {getInitials(profile.name)}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              aria-label="Alterar foto de perfil"
              className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-blue-600 text-white border-2 border-white flex items-center justify-center shadow disabled:opacity-60"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} /> : <Camera className="h-3.5 w-3.5" strokeWidth={2} />}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </div>

          <div className="text-center px-4">
            <h1 className="text-xl font-bold text-gray-900 dark:text-zinc-50 mt-2 flex items-center justify-center gap-1.5">
              {profile.name}
              {profile.isVerified && <VerifiedBadge type={(profile.badgeType as any) || "verificado"} size={18} />}
            </h1>
            {profile.username && <p className="text-xs text-gray-500">@{profile.username}</p>}
            {profile.bio && (
              <p className="text-sm text-gray-700 dark:text-zinc-300 mt-1.5 max-w-md mx-auto whitespace-pre-line break-words">
                <RichText text={profile.bio} />
              </p>
            )}

            <div className="flex items-center justify-center gap-6 py-3 text-xs text-gray-600 dark:text-zinc-400">
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.postsCount}</span> Posts</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.followers}</span> Seguidores</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.following}</span> Seguindo</span>
            </div>
          </div>
        </div>

        {/* Tabs de Conteúdo */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3 h-auto rounded-none border-b border-gray-200 bg-transparent p-0 dark:border-zinc-800">
            <TabsTrigger
              value="posts"
              className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-500 border-b-2 border-transparent rounded-none bg-transparent shadow-none data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 data-[state=active]:font-semibold data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              <MessageSquare className="h-4 w-4" strokeWidth={2} />
              Posts
            </TabsTrigger>
            <TabsTrigger
              value="profile"
              className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-500 border-b-2 border-transparent rounded-none bg-transparent shadow-none data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 data-[state=active]:font-semibold data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              <Edit className="h-4 w-4" strokeWidth={2} />
              Editar Perfil
            </TabsTrigger>
            <TabsTrigger
              value="security"
              className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-gray-500 border-b-2 border-transparent rounded-none bg-transparent shadow-none data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 data-[state=active]:font-semibold data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              <Shield className="h-4 w-4" strokeWidth={2} />
              Segurança
            </TabsTrigger>
          </TabsList>

          {/* Aba Posts */}
          <TabsContent value="posts" className="space-y-3">
            {posts.length === 0 ? (
              <Card>
                <CardContent className="text-center py-12">
                  <p className="text-gray-500">Você ainda não fez nenhum post.</p>
                </CardContent>
              </Card>
            ) : (
              posts.map((post) => <PostCard key={post._id} post={post as any} currentUserId={profile._id} />)
            )}
          </TabsContent>

          {/* Aba Perfil */}
          <TabsContent value="profile">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Edit className="h-5 w-5" />
                  Editar Perfil
                </CardTitle>
              </CardHeader>
              <CardContent>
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

                <form onSubmit={handleProfileUpdate} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nome Completo</Label>
                    <Input
                      id="name"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="username">Nome de Usuário</Label>
                    <Input
                      id="username"
                      value={profileForm.username}
                      onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
                      placeholder="@seuusername"
                    />
                  </div>

                  <div className="space-y-2">
  <Label htmlFor="bio">Biografia</Label>
  <div className="relative">
    <Textarea
      id="bio"
      value={profileForm.bio}
      onChange={handleBioChange}
      placeholder="Conte um pouco sobre você... (use @ para mencionar alguém)"
      rows={3}
    />
    {showMentionDropdown && mentionUsers.length > 0 && (
      <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-card border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
        {mentionUsers.map((u) => (
          <button
            key={u._id}
            type="button"
            className="w-full text-left px-3 py-2 hover:bg-muted flex items-center gap-2 transition-colors"
            onClick={() => insertBioMention(u.username || u.name)}
          >
            <span className="font-medium text-sm">{u.name}</span>
            {u.username && (
              <span className="text-xs text-muted-foreground">@{u.username}</span>
            )}
          </button>
        ))}
      </div>
    )}
  </div>
</div>

                  <Button type="submit" disabled={updating}>
                    {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Salvar Alterações
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Aba Segurança */}
          <TabsContent value="security">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Alterar Senha
                </CardTitle>
              </CardHeader>
              <CardContent>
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

                <form onSubmit={handlePasswordUpdate} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="currentPassword">Senha Atual</Label>
                    <Input
                      id="currentPassword"
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="newPassword">Nova Senha</Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      placeholder="Mínimo 6 caracteres"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirmar Nova Senha</Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      required
                    />
                  </div>

                  <Button type="submit" disabled={updating}>
                    {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Alterar Senha
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
