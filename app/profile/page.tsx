"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { PostCard } from "@/components/post-card"
import { RichText } from "@/components/RichText"
import { ProfileMeta } from "@/components/profile-meta"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Edit, MessageSquare, Settings, Menu, LogOut, Palette, Award, GraduationCap, Info, Flag } from "lucide-react"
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
  birthDate?: string
  showBirthDate?: boolean
  bioLinkTitle?: string
  bioLinkUrl?: string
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
  const [error, setError] = useState("")
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchProfile()
    fetchUserPosts()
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
        setProfile(data.profile)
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
            <AlertDescription>{error || "Perfil não encontrado"}</AlertDescription>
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

          <Avatar className="-mt-10 mx-auto relative w-20 h-20 rounded-full border-4 border-white bg-white shadow-sm">
            <AvatarImage src={profile.avatar || "/placeholder.svg"} alt={profile.name} className="object-cover" />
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

            <div className="flex items-center justify-center gap-6 py-3 text-xs text-gray-600 dark:text-zinc-400">
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.postsCount}</span> Posts</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.followers}</span> Seguidores</span>
              <span><span className="text-sm font-bold text-gray-900 dark:text-zinc-50">{profile.following}</span> Seguindo</span>
            </div>

            <Button asChild size="sm" className="rounded-full">
              <Link href="/profile/edit">
                <Edit className="mr-1.5 h-4 w-4" strokeWidth={2} />
                Editar perfil
              </Link>
            </Button>
          </div>
        </div>

        {/* Posts */}
        <div className="mb-3 border-b border-gray-200 dark:border-zinc-800">
          <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 border-blue-600 text-blue-600">
            <MessageSquare className="h-4 w-4" strokeWidth={2} />
            Posts
          </span>
        </div>
        <div className="space-y-3">
          {posts.length === 0 ? (
            <Card>
              <CardContent className="text-center py-12">
                <p className="text-gray-500">Você ainda não fez nenhum post.</p>
              </CardContent>
            </Card>
          ) : (
            posts.map((post) => <PostCard key={post._id} post={post as any} currentUserId={profile._id} />)
          )}
        </div>
      </div>
    </div>
  )
}
