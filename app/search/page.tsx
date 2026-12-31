"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Search, X, MessageCircle } from "lucide-react"
import { VerifiedBadge } from "@/components/verified-badge"

interface User {
  _id: string
  name: string
  username: string
  email: string
  bio: string
  avatar: string
  followers: number
  following: number
  isFollowing: boolean
  isVerified?: boolean
  badgeType?: string
}

interface PageResult {
  _id: string
  name: string
  description: string
  category: string
  customUrl: string | null
  avatar: string | null
  isVerified: boolean
  followersCount: number
  isFollowing: boolean
  isOwner: boolean
}

export default function SearchPage() {
  const [users, setUsers] = useState<User[]>([])
  const [pages, setPages] = useState<PageResult[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [followingUsers, setFollowingUsers] = useState<Set<string>>(new Set())
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }

    // Buscar usuários populares inicialmente
    searchUsers("")
  }, [router])

  const searchUsers = async (query: string) => {
    setLoading(true)
    setError("")

    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/search/users?q=${encodeURIComponent(query)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setUsers(data.users)
      } else {
        setError("Erro ao buscar usuários")
      }

      // Páginas públicas (silencioso se falhar)
      try {
        const pagesRes = await fetch(`/api/search/pages?q=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (pagesRes.ok) {
          const pagesData = await pagesRes.json()
          setPages(pagesData.pages || [])
        } else {
          setPages([])
        }
      } catch {
        setPages([])
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    searchUsers(searchTerm)
  }

  const handleFollow = async (userId: string) => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/follow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId }),
      })

      if (response.ok) {
        setFollowingUsers((prev) => new Set(prev).add(userId))
        setUsers((prev) =>
          prev.map((user) =>
            user._id === userId ? { ...user, isFollowing: true, followers: user.followers + 1 } : user,
          ),
        )
      }
    } catch (error) {
      console.error("Erro ao seguir usuário")
    }
  }

  const handleUnfollow = async (userId: string) => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/follow", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId }),
      })

      if (response.ok) {
        setFollowingUsers((prev) => {
          const newSet = new Set(prev)
          newSet.delete(userId)
          return newSet
        })
        setUsers((prev) =>
          prev.map((user) =>
            user._id === userId ? { ...user, isFollowing: false, followers: user.followers - 1 } : user,
          ),
        )
      }
    } catch (error) {
      console.error("Erro ao deixar de seguir usuário")
    }
  }

  const startConversation = async (userId: string) => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/messages/conversations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId }),
      })

      if (response.ok) {
        const data = await response.json()
        router.push(`/messages?conversation=${data.conversationId}`)
      }
    } catch (error) {
      console.error("Erro ao iniciar conversa")
    }
  }

  const getInitials = (name?: string) => {
  if (!name) return "??"
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-background">
      <Navbar />
      <div className="mx-auto w-full max-w-2xl">
        <div className="sticky top-16 z-10 bg-white dark:bg-zinc-900 px-4 py-3 border-b border-gray-100 dark:border-zinc-800">
          <form onSubmit={handleSearch} className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 w-4 h-4 -translate-y-1/2 text-gray-400" strokeWidth={2} />
            <input
              placeholder="Buscar por nome ou @usuário"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-gray-100 text-sm text-gray-900 placeholder-gray-500 rounded-full pl-10 pr-9 py-2.5 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 transition dark:bg-zinc-800 dark:text-zinc-50"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => {
                  setSearchTerm("")
                  searchUsers("")
                }}
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-zinc-700"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
            {loading && (
              <Loader2 className="absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" strokeWidth={2} />
            )}
          </form>
        </div>

        {error && (
          <div className="px-4 pt-4">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        )}

        {pages.length > 0 && (
          <div className="bg-white dark:bg-zinc-900 divide-y divide-gray-100 dark:divide-zinc-800 mb-3">
            <p className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-gray-400">Páginas</p>
            {pages.map((page) => (
              <Link
                key={page._id}
                href={`/page/${page.customUrl || page._id}`}
                className="flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50 dark:hover:bg-zinc-800"
              >
                <Avatar className="h-12 w-12 shrink-0 rounded-full border border-gray-200">
                  <AvatarImage src={page.avatar || "/placeholder.svg"} alt={page.name} className="object-cover" />
                  <AvatarFallback className="bg-indigo-600 text-white">{getInitials(page.name)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-sm font-semibold text-gray-900 dark:text-zinc-50">
                    {page.name}
                    {page.isVerified && <VerifiedBadge type="empresa" size={14} />}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {page.category} • {page.followersCount} seguidores
                  </span>
                  {page.description && (
                    <span className="mt-0.5 block truncate text-xs text-gray-400">{page.description}</span>
                  )}
                </span>
                <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 dark:bg-blue-950">
                  {page.isOwner ? "A tua página" : page.isFollowing ? "Seguindo" : "Ver página"}
                </span>
              </Link>
            ))}
          </div>
        )}

        {users.length === 0 && !loading ? (
          <div className="px-4 py-12 text-center">
            <Search className="h-12 w-12 text-gray-300 mx-auto mb-4" strokeWidth={2} />
            <p className="text-sm text-gray-500">
              {searchTerm ? "Nenhum usuário encontrado" : "Digite algo para pesquisar usuários"}
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-zinc-900 divide-y divide-gray-100 dark:divide-zinc-800">
            {users.map((user) => (
              <div key={user._id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-zinc-800 transition">
                <Link href={`/profile/${user._id}`} aria-label={`Ver perfil de ${user.name}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar className="h-12 w-12 shrink-0 rounded-full border border-gray-200">
                    <AvatarImage src={user.avatar || "/placeholder.svg"} alt={user.name} className="object-cover" />
                    <AvatarFallback className="bg-blue-600 text-white">
                      {getInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <p className="flex items-center gap-1 text-sm font-semibold text-gray-900 dark:text-zinc-50 truncate">
                      <span className="truncate">{user.name}</span>
                      {user.isVerified && <VerifiedBadge type={(user.badgeType as any) || "verificado"} size={14} />}
                    </p>
                    {user.username && <p className="text-xs text-gray-500 truncate">@{user.username}</p>}
                    {user.bio && <p className="text-xs text-gray-400 truncate mt-0.5">{user.bio}</p>}
                  </div>
                </Link>

                <div className="flex items-center gap-2 shrink-0">
                  {user.isFollowing ? (
                    <button
                      type="button"
                      onClick={() => handleUnfollow(user._id)}
                      className="bg-gray-100 text-gray-800 border border-gray-200 hover:bg-gray-200 px-3.5 py-1.5 rounded-full text-xs font-semibold"
                    >
                      Seguindo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleFollow(user._id)}
                      className="bg-blue-600 text-white hover:bg-blue-700 px-4 py-1.5 rounded-full text-xs font-semibold"
                    >
                      Seguir
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Conversar com ${user.name}`}
                    onClick={() => startConversation(user._id)}
                    className="p-2 rounded-full border border-gray-200 text-gray-600 hover:bg-gray-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
