"use client"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Bell, Heart, MessageCircle, UserPlus, CheckCheck, Share2, AtSign, Shield, Gift } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { io } from "socket.io-client"
import { PushEnableBanner } from "@/components/push-enable-banner"

interface Notification {
  _id: string
  type: "like" | "comment" | "follow" | "mention" | "share" | "moderation" | "system" | "birthday" | "birthday_wish"
  message: string
  fullText?: string
  from: {
    _id: string
    name: string
    username: string
    avatar: string
  }
  read: boolean
  createdAt: string
  postId?: string
  targetUrl?: string
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [selectedModeration, setSelectedModeration] = useState<Notification | null>(null)
  const router = useRouter()

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }
    fetchNotifications()

    // Notificações em tempo real via Socket.IO
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'https://socket.mozhost.shop', {
      transports: ['websocket', 'polling'],
      auth: { token }
    })

    socket.on('connect', () => {
      const payload = JSON.parse(atob(token.split('.')[1]))
      socket.emit('join', payload.userId)
    })

    socket.on('new_notification', (notification: Notification) => {
      setNotifications(prev => {
        if (prev.some(n => n._id === notification._id)) return prev
        return [notification, ...prev]
      })
    })

    return () => {
      socket.disconnect()
    }
  }, [router])

  const fetchNotifications = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/notifications", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.ok) {
        const data = await response.json()
        setNotifications(data.notifications)
      } else {
        setError("Erro ao carregar notificações")
      }
    } catch (error) {
      setError("Erro de conexão")
    } finally {
      setLoading(false)
    }
  }

  const markAsRead = async (notificationId: string) => {
    try {
      const token = localStorage.getItem("token")
      await fetch(`/api/notifications/${notificationId}/read`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      setNotifications((prev) => prev.map((notif) => (notif._id === notificationId ? { ...notif, read: true } : notif)))
    } catch (error) {
      console.error("Erro ao marcar como lida")
    }
  }

  const markAllAsRead = async () => {
    try {
      const token = localStorage.getItem("token")
      await fetch("/api/notifications/read-all", {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      setNotifications((prev) => prev.map((notif) => ({ ...notif, read: true })))
    } catch (error) {
      console.error("Erro ao marcar todas como lidas")
    }
  }

  const handleNotificationClick = async (notification: Notification) => {
    console.log('Notificação clicada:', notification) // Debug
    
    // Marcar como lida se não estiver
    if (!notification.read) {
      await markAsRead(notification._id)
    }

    if (notification.type === "moderation") {
      setSelectedModeration(notification)
      return
    }
    // Navegar baseado no tipo de notificação
    switch (notification.type) {
      case "follow":
        console.log('Navegando para perfil:', notification.from._id) // Debug
        if (notification.from && notification.from._id) {
          router.push(`/profile/${notification.from._id}`)
        } else {
          console.error('ID do usuário não encontrado na notificação')
          setError('Não foi possível encontrar o perfil do usuário')
        }
        break
      case "like":
      case "comment":
      case "share":
        console.log('Navegando para post:', notification.postId) // Debug
        if (notification.postId) {
          router.push(`/post/${notification.postId}`)
        } else {
          console.error('ID do post não encontrado na notificação')
          setError('Não foi possível encontrar o post')
        }
        break
      case "mention":
      case "birthday":
      case "birthday_wish":
      default:
        if (notification.targetUrl) {
          router.push(notification.targetUrl)
        }
        break
    }
  }

  const getTypeBadge = (type: string) => {
    switch (type) {
      case "like":
        return { className: "bg-red-500", Icon: Heart, filled: true }
      case "comment":
        return { className: "bg-blue-500", Icon: MessageCircle, filled: false }
      case "follow":
        return { className: "bg-emerald-500", Icon: UserPlus, filled: false }
      case "share":
        return { className: "bg-emerald-500", Icon: Share2, filled: false }
      case "mention":
        return { className: "bg-amber-500", Icon: AtSign, filled: false }
      case "moderation":
        return { className: "bg-blue-600", Icon: Shield, filled: false }
      case "birthday":
      case "birthday_wish":
        return { className: "bg-pink-500", Icon: Gift, filled: false }
      default:
        return { className: "bg-amber-500", Icon: Bell, filled: false }
    }
  }

  const getActionText = (notification: Notification) => {
    const name = notification.from?.name || ""
    const message = notification.message || ""
    if (name && message.toLowerCase().startsWith(name.toLowerCase())) {
      return message.slice(name.length).trim()
    }
    if (message) return message
    switch (notification.type) {
      case "like":
        return "curtiu seu post"
      case "comment":
        return "comentou no seu post"
      case "follow":
        return "começou a seguir você"
      case "share":
        return "compartilhou seu post"
      case "mention":
        return "mencionou você"
      default:
        return "enviou uma notificação"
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

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))

    if (diffInHours < 1) {
      return "agora"
    } else if (diffInHours < 24) {
      return `${diffInHours}h`
    } else {
      const diffInDays = Math.floor(diffInHours / 24)
      return `${diffInDays}d`
    }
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

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-zinc-900 border-b border-gray-100 dark:border-zinc-800">
          <h1 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-zinc-50">
            Notificações
            {unreadCount > 0 && (
              <span className="bg-red-500 text-white text-xs font-semibold px-2 py-0.5 rounded-full">{unreadCount}</span>
            )}
          </h1>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" strokeWidth={2} />
              Marcar como lidas
            </button>
          )}
        </div>

        <PushEnableBanner />

        {error && (
          <div className="px-4 pt-4">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Bell className="h-12 w-12 text-gray-300 mx-auto mb-4" strokeWidth={2} />
            <p className="text-sm text-gray-500">Nenhuma notificação encontrada</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-zinc-900 divide-y divide-gray-100 dark:divide-zinc-800">
            {notifications.map((notification) => {
              const badge = getTypeBadge(notification.type)
              return (
                <button
                  key={notification._id}
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                    !notification.read ? "bg-blue-50/50 dark:bg-blue-950/20" : "bg-white dark:bg-zinc-900 hover:bg-gray-50 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="relative shrink-0">
                    {notification.type === "moderation" ? (
                      <img src="/soocializenow.png" alt="SocializeNow" className="h-11 w-11 rounded-full border border-gray-200 object-cover" />
                    ) : (
                    <Avatar className="h-11 w-11 rounded-full border border-gray-200">
                      {notification.from.avatar ? (
                        <AvatarImage
                          src={notification.from.avatar || "/placeholder.svg"}
                          alt={notification.from.name}
                          className="object-cover"
                        />
                      ) : null}
                      <AvatarFallback className="bg-blue-600 text-white">
                        {getInitials(notification.from.name)}
                      </AvatarFallback>
                    </Avatar>
                    )}
                    <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center text-white ${badge.className}`}>
                      <badge.Icon className="w-3 h-3" strokeWidth={2} fill={badge.filled ? "currentColor" : "none"} />
                    </span>
                  </span>

                  {notification.type === "moderation" ? (
                    <span className="min-w-0 flex-1 text-sm text-gray-800 dark:text-zinc-200 leading-snug">
                      <span className="line-clamp-2">{notification.message}</span>
                      <span className="text-xs text-gray-400">· {formatDate(notification.createdAt)}</span>
                    </span>
                  ) : (
                    <span className="min-w-0 flex-1 text-sm text-gray-800 dark:text-zinc-200 leading-snug">
                      <span className="font-semibold text-gray-900 dark:text-zinc-50">{notification.from.name}</span>{" "}
                      {getActionText(notification)}
                      <span className="text-xs text-gray-400 ml-1">· {formatDate(notification.createdAt)}</span>
                    </span>
                  )}

                  {!notification.read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <Dialog open={!!selectedModeration} onOpenChange={(open) => { if (!open) setSelectedModeration(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <img src="/soocializenow.png" alt="" className="h-6 w-6 rounded-full object-cover" />
              Atualização da Moderação
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-gray-800 dark:text-zinc-200">
              {selectedModeration?.fullText || selectedModeration?.message}
            </p>
            {selectedModeration && (
              <p className="text-xs text-gray-400">
                {new Date(selectedModeration.createdAt).toLocaleString("pt-BR")}
              </p>
            )}
            <Button className="w-full" onClick={() => setSelectedModeration(null)}>
              Entendi
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
