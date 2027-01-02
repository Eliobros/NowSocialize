"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowLeft, Camera, Loader2, Mail, User, Save, Cake, Link2 } from "lucide-react"

interface UserProfile {
  _id: string
  name: string
  username: string
  email: string
  bio: string
  avatar: string
  cover?: string
  birthDate?: string
  showBirthDate?: boolean
  bioLinkTitle?: string
  bioLinkUrl?: string
}

export default function EditProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  const [profileForm, setProfileForm] = useState({
    name: "",
    username: "",
    bio: "",
    bioLinkTitle: "",
    bioLinkUrl: "",
    birthDate: "",
    showBirthDate: false,
  })

  const [mentionQuery, setMentionQuery] = useState("")
  const [mentionUsers, setMentionUsers] = useState<{ _id: string; name: string; username: string }[]>([])
  const [showMentionDropdown, setShowMentionDropdown] = useState(false)
  const [mentionCursorPos, setMentionCursorPos] = useState(0)

  // Alteração de e-mail
  const [newEmail, setNewEmail] = useState("")
  const [emailCode, setEmailCode] = useState("")
  const [emailStep, setEmailStep] = useState<"idle" | "code">("idle")
  const [sendingCode, setSendingCode] = useState(false)
  const [confirmingEmail, setConfirmingEmail] = useState(false)
  const [emailError, setEmailError] = useState("")
  const [emailInfo, setEmailInfo] = useState("")

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        const p = data.profile
        setProfile(p)
        setProfileForm({
          name: p.name || "",
          username: p.username || "",
          bio: p.bio || "",
          bioLinkTitle: p.bioLinkTitle || "",
          bioLinkUrl: p.bioLinkUrl || "",
          birthDate: p.birthDate || "",
          showBirthDate: !!p.showBirthDate,
        })
      } else {
        setError("Erro ao carregar perfil")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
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

    setUploading(true)
    setError("")
    setSuccess("")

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
      } else {
        setError(data.error || "Erro ao fazer upload da imagem")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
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
    setSuccess("")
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
      if (coverInputRef.current) coverInputRef.current.value = ""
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
        await fetchProfile()
      } else {
        setError(data.error || "Erro ao atualizar perfil")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setUpdating(false)
    }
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

  const handleSendEmailCode = async () => {
    setEmailError("")
    setEmailInfo("")
    const cleanEmail = newEmail.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailError("Informe um novo e-mail válido.")
      return
    }
    setSendingCode(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/email/send-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newEmail: cleanEmail }),
      })
      const data = await response.json()
      if (response.ok) {
        setEmailStep("code")
        setEmailCode("")
        setEmailInfo(data.message || "Código enviado para o novo e-mail.")
      } else {
        setEmailError(data.error || "Erro ao enviar código.")
      }
    } catch {
      setEmailError("Erro de conexão.")
    } finally {
      setSendingCode(false)
    }
  }

  const handleConfirmEmail = async () => {
    setEmailError("")
    setEmailInfo("")
    if (!/^\d{6}$/.test(emailCode.trim())) {
      setEmailError("Digite o código de 6 dígitos enviado para o novo e-mail.")
      return
    }
    setConfirmingEmail(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/profile/email/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newEmail: newEmail.trim(), code: emailCode.trim() }),
      })
      const data = await response.json()
      if (response.ok) {
        setEmailInfo(data.warning ? `${data.message} ${data.warning}` : data.message || "E-mail alterado com sucesso!")
        setEmailStep("idle")
        setNewEmail("")
        setEmailCode("")
        setProfile((prev) => (prev ? { ...prev, email: data.email || newEmail.trim().toLowerCase() } : prev))
      } else {
        setEmailError(data.error || "Erro ao confirmar o código.")
      }
    } catch {
      setEmailError("Erro de conexão.")
    } finally {
      setConfirmingEmail(false)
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
        <div className="container mx-auto px-4 py-8 max-w-2xl">
          <Alert variant="destructive">
            <AlertDescription>{error || "Perfil não encontrado"}</AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/profile" aria-label="Voltar ao perfil">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <h1 className="text-xl font-bold">Editar perfil</h1>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {success && (
          <Alert className="border-green-200 bg-green-50">
            <AlertDescription className="text-green-800">{success}</AlertDescription>
          </Alert>
        )}

        {/* Fotos */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Camera className="h-5 w-5" />
              Fotos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-28 w-full rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 relative overflow-hidden">
              {profile.cover && (
                <img src={profile.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <button
                type="button"
                aria-label="Alterar foto de capa"
                className="absolute bottom-3 right-3 p-2 rounded-full bg-black/40 text-white backdrop-blur-sm disabled:opacity-60"
                onClick={() => coverInputRef.current?.click()}
                disabled={uploadingCover}
              >
                {uploadingCover ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </button>
              <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            </div>

            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="w-20 h-20 rounded-full border border-gray-200 bg-white">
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
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </div>
              <p className="text-xs text-gray-500">
                Toque no ícone da câmara para alterar a foto de perfil ou a capa. Máximo 5MB por imagem.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Dados do perfil */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-5 w-5" />
              Dados do perfil
            </CardTitle>
          </CardHeader>
          <CardContent>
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
                          {u.username && <span className="text-xs text-muted-foreground">@{u.username}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Link2 className="h-4 w-4" />
                  Link na bio (opcional)
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bioLinkTitle">Título do link</Label>
                  <Input
                    id="bioLinkTitle"
                    value={profileForm.bioLinkTitle}
                    onChange={(e) => setProfileForm({ ...profileForm, bioLinkTitle: e.target.value })}
                    placeholder="Ex.: O meu portfólio"
                    maxLength={80}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bioLinkUrl">Endereço do link</Label>
                  <Input
                    id="bioLinkUrl"
                    value={profileForm.bioLinkUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, bioLinkUrl: e.target.value })}
                    placeholder="exemplo.com/meu-link"
                  />
                  <p className="text-xs text-gray-500">
                    O título aparece no perfil e abre o link numa nova aba. Deixe vazio para remover o link.
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Cake className="h-4 w-4" />
                  Data de nascimento (opcional)
                </div>
                <div className="space-y-2">
                  <Label htmlFor="birthDate">Data de nascimento</Label>
                  <Input
                    id="birthDate"
                    type="date"
                    value={profileForm.birthDate}
                    onChange={(e) => setProfileForm({ ...profileForm, birthDate: e.target.value })}
                    max={new Date().toISOString().split("T")[0]}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label htmlFor="showBirthDate" className="text-sm font-normal">
                      Mostrar data de nascimento no perfil
                    </Label>
                    <p className="text-xs text-gray-500">
                      Se desligado, a data não aparece no perfil e os seus seguidores não recebem aviso de aniversário.
                    </p>
                  </div>
                  <Switch
                    id="showBirthDate"
                    checked={profileForm.showBirthDate}
                    onCheckedChange={(checked) => setProfileForm({ ...profileForm, showBirthDate: checked })}
                    disabled={!profileForm.birthDate}
                  />
                </div>
              </div>

              <Button type="submit" disabled={updating}>
                {updating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Salvar Alterações
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* E-mail */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-5 w-5" />
              E-mail da conta
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm">
              <span className="text-gray-500">E-mail atual: </span>
              <span className="font-medium break-all">{profile.email}</span>
            </div>

            {emailError && (
              <Alert variant="destructive">
                <AlertDescription>{emailError}</AlertDescription>
              </Alert>
            )}
            {emailInfo && (
              <Alert className="border-green-200 bg-green-50">
                <AlertDescription className="text-green-800">{emailInfo}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="newEmail">Novo e-mail</Label>
              <Input
                id="newEmail"
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value)
                  if (emailStep === "code") {
                    setEmailStep("idle")
                    setEmailCode("")
                  }
                }}
                placeholder="novo@email.com"
              />
            </div>

            {emailStep === "idle" ? (
              <Button type="button" onClick={handleSendEmailCode} disabled={sendingCode || !newEmail.trim()}>
                {sendingCode ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Enviar código de confirmação
              </Button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-gray-600">
                  Enviámos um código de 6 dígitos para <span className="font-medium break-all">{newEmail.trim()}</span>.
                  Digite-o abaixo para confirmar a alteração.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="emailCode">Código de confirmação</Label>
                  <Input
                    id="emailCode"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={emailCode}
                    onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    maxLength={6}
                    className="tracking-[0.3em] text-center text-lg font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={handleConfirmEmail} disabled={confirmingEmail || emailCode.length !== 6}>
                    {confirmingEmail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Confirmar novo e-mail
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSendEmailCode}
                    disabled={sendingCode}
                  >
                    {sendingCode ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Reenviar código
                  </Button>
                </div>
              </div>
            )}
            <p className="text-xs text-gray-500">
              O novo e-mail só é alterado depois de confirmar o código. Enviaremos um e-mail de confirmação para o novo
              endereço.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
