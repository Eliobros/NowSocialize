// app/profile/[userId]/ProfilePageClient.tsx
"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { PostCard } from "@/components/post-card"
import { RichText } from "@/components/RichText"
import { ProfileMeta } from "@/components/profile-meta"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowLeft, Loader2, MessageCircle, UserPlus, UserCheck } from "lucide-react"
import { VerifiedBadge } from "@/components/verified-badge"

interface UserProfile {
  _id: string
  name: string
  username: string
  email: string
  bio: string
  avatar?: string
  followers: number
  following: number
  postsCount: number
  cover?: string
  isFollowing?: boolean
  isVerified?: boolean
  badgeType?: string
  createdAt?: string
  birthDate?: string
  showBirthDate?: boolean
  bioLinkTitle?: string
  bioLinkUrl?: string
  isBirthdayToday?: boolean
}

interface Post {
  _id: string
  content: string
  likedByUser: boolean;
  commentsCount: number;
  image?: string
  author: {
    _id: string
    name: string
    email: string
    avatar?: string
  }
  createdAt: string
  likes: number
}

export default function ProfilePageClient({ params }: { params: { userId: string } }) {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [following, setFollowing] = useState(false)
  const [error, setError] = useState("")
  const [wishText, setWishText] = useState("")
  const [sendingWish, setSendingWish] = useState(false)
  const [wishSent, setWishSent] = useState(false)
  const [wishError, setWishError] = useState("")
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchUserProfile()
    fetchUserPosts()
  }, [params.userId, router])

  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem("token")
      console.log(`Buscando perfil para userId: ${params.userId}`)

      const response = await fetch(`/api/profile/${params.userId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        console.log("Perfil carregado com sucesso:", data.profile)
        setProfile(data.profile)
        setFollowing(data.profile.isFollowing || false)
      } else {
        const errorData = await response.json()
        console.error("Erro na resposta da API:", response.status, errorData)
        setError(errorData.error || "Erro ao carregar perfil")
      }
    } catch (error) {
      console.error("Erro ao buscar perfil:", error)
      setError("Erro de conexão")
    }
  }

  const fetchUserPosts = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/profile/${params.userId}/posts`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setPosts(data.posts)
      }
    } catch (error) {
      console.error("Error fetching posts:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleFollow = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/follow", {
        method: following ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: params.userId }),
      })

      if (response.ok) {
        const data = await response.json()
        setFollowing(data.following)
        if (profile) {
          setProfile({
            ...profile,
            followers: data.followers,
          })
        }
      } else {
        const data = await response.json()
        setError(data.error || "Erro ao seguir usuário")
      }
    } catch (error) {
      console.error("Erro ao seguir usuário:", error)
      setError("Erro ao seguir usuário")
    }
  }

  const handleMessage = () => {
    router.push(`/messages?user=${params.userId}`)
  }

  const handleSendWish = async () => {
    setWishError("")
    const text = wishText.trim()
    if (!text) {
      setWishError("Escreva uma mensagem de parabéns.")
      return
    }
    setSendingWish(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/profile/${params.userId}/birthday-wish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: text }),
      })
      const data = await response.json()
      if (response.ok) {
        setWishSent(true)
        setWishText("")
      } else {
        setWishError(data.error || "Erro ao enviar parabéns")
      }
    } catch {
      setWishError("Erro de conexão")
    } finally {
      setSendingWish(false)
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
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-8 max-w-2xl">
          <Alert variant="destructive">
            <AlertDescription>Usuário não encontrado</AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="mb-6">
          <div className="h-24 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 relative overflow-hidden">
            {profile.cover && (
              <img src={profile.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => router.back()}
              className="absolute top-3 left-3 p-2 rounded-full bg-black/30 text-white backdrop-blur-sm"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>

          <Avatar className="-mt-10 mx-auto relative w-20 h-20 rounded-full border-4 border-white bg-white shadow-sm">
            {profile.avatar ? (
              <AvatarImage src={profile.avatar} alt={profile.name} className="object-cover" />
            ) : null}
            <AvatarFallback className="bg-blue-600 text-white text-xl">
              {getInitials(profile.name)}
            </AvatarFallback>
          </Avatar>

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

            <ProfileMeta
              createdAt={profile.createdAt}
              birthDate={profile.birthDate}
              showBirthDate={profile.showBirthDate}
              bioLinkTitle={profile.bioLinkTitle}
              bioLinkUrl={profile.bioLinkUrl}
            />

            {profile.isBirthdayToday && (
              <div className="mt-3 mx-auto max-w-md rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
                <p className="text-sm font-semibold text-amber-900">🎂 Hoje é o aniversário de {profile.name}!</p>
                {wishSent ? (
                  <p className="mt-1 text-xs text-amber-800">Parabéns enviados! 🎉</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      value={wishText}
                      onChange={(e) => setWishText(e.target.value)}
                      placeholder="Escreva uma mensagem de parabéns..."
                      rows={2}
                      maxLength={300}
                      className="bg-white"
                    />
                    {wishError && <p className="text-xs text-red-600">{wishError}</p>}
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSendWish}
                      disabled={sendingWish || !wishText.trim()}
                      className="rounded-full"
                    >
                      {sendingWish && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                      Desejar feliz aniversário
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-6 py-3 text-xs text-gray-600 dark:text-zinc-400">
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.postsCount}</span> Posts</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.followers}</span> Seguidores</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.following}</span> Seguindo</span>
            </div>

            <div className="flex justify-center gap-2">
              {following ? (
                <button
                  type="button"
                  onClick={handleFollow}
                  className="flex items-center gap-1.5 bg-gray-100 text-gray-800 border border-gray-200 hover:bg-gray-200 px-4 py-2 rounded-full text-xs font-semibold"
                >
                  <UserCheck className="h-4 w-4" strokeWidth={2} />
                  Seguindo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFollow}
                  className="flex items-center gap-1.5 bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 rounded-full text-xs font-semibold"
                >
                  <UserPlus className="h-4 w-4" strokeWidth={2} />
                  Seguir
                </button>
              )}
              <Button onClick={handleMessage} variant="outline" className="rounded-full text-xs font-semibold">
                <MessageCircle className="mr-2 h-4 w-4" strokeWidth={2} />
                Mensagem
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="border-b border-gray-200 dark:border-zinc-800">
            <span className="inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold border-b-2 border-blue-600 text-blue-600">
              Posts
            </span>
          </div>
          {posts.length === 0 ? (
            <Card>
              <CardContent className="text-center py-12">
                <p className="text-muted-foreground">Nenhum post encontrado.</p>
              </CardContent>
            </Card>
          ) : (
            posts.map((post) => <PostCard key={post._id} post={post} />)
          )}
        </div>
      </div>
    </div>
  )

}