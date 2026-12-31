"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Search, Bell, MessageSquare, User, Menu, Plus, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { useState, useEffect } from "react"
import { toast } from "@/components/ui/use-toast"
import { CreateMenuDialog } from "@/components/create-menu-dialog"

interface UserData {
  _id?: string
  name: string
  email: string
  username: string
  avatar?: string
}

interface NavItem {
  href?: string
  icon: LucideIcon
  label: string
  isCreate?: boolean
}

export function Navbar({ variant = "default" }: { variant?: "default" | "immersive" }) {
  const immersive = variant === "immersive"
  const pathname = usePathname()
  const [user, setUser] = useState<UserData | null>(null)
  const [loadingUser, setLoadingUser] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [unreadMessages, setUnreadMessages] = useState(0)

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const token = localStorage.getItem("token")
        if (!token) return

        const response = await fetch("/api/me", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })
        if (response.ok) {
          const data: UserData = await response.json()
          setUser(data)
        } else {
          console.error("Failed to fetch user data:", response.statusText)
        }
      } catch (error) {
        console.error("Error fetching user data:", error)
      } finally {
        setLoadingUser(false)
      }
    }
    fetchUserData()
  }, [])

  // Mini badges: notificações e mensagens não lidas (carga inicial,
  // a cada navegação e polling de 30s)
  useEffect(() => {
    if (!user) return
    let cancelled = false
    const loadCounts = async () => {
      try {
        const token = localStorage.getItem("token")
        if (!token) return
        const headers = { Authorization: `Bearer ${token}` }
        const [notifRes, msgRes] = await Promise.all([
          fetch("/api/notifications/unread-count", { headers }),
          fetch("/api/messages/unread-count", { headers }),
        ])
        if (cancelled) return
        if (notifRes.ok) {
          const d = await notifRes.json()
          setUnreadNotifications(Number(d.count) || 0)
        }
        if (msgRes.ok) {
          const d = await msgRes.json()
          setUnreadMessages(Number(d.count) || 0)
        }
      } catch {
        // badges são complementares: falha silenciosa
      }
    }
    loadCounts()
    const timer = setInterval(loadCounts, 30000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [user, pathname])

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
    toast({
      title: "Desconectado",
      description: "Você foi desconectado com sucesso.",
    })
  }

  const navItems: NavItem[] = [
    { href: "/feed", icon: Home, label: "Início" },
    { href: "/notifications", icon: Bell, label: "Notificações" },
    { icon: Plus, label: "Criar", isCreate: true },
    { href: "/search", icon: Search, label: "Buscar" },
    { href: "/profile", icon: User, label: "Perfil" },
  ]

  const isCreateActive = pathname === "/reels" || pathname?.startsWith("/live")

  const formatBadge = (n: number) => (n > 99 ? "99+" : String(n))

  const CountBadge = ({ count }: { count: number }) =>
    count > 0 ? (
      <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-background">
        {formatBadge(count)}
      </span>
    ) : null

  const isBottomActive = (item: NavItem) => {
    if (item.isCreate) return isCreateActive
    if (item.href === "/feed") return pathname === "/feed" || pathname === "/"
    // Perfil só destaca no próprio perfil (/profile ou /profile/<meu id>)
    if (item.href === "/profile") return pathname === "/profile" || (!!user?._id && pathname === `/profile/${user._id}`)
    return pathname === item.href || pathname?.startsWith(`${item.href}/`)
  }

  return (
    <>
      <header className={immersive ? "fixed top-0 left-0 right-0 z-20 w-full bg-transparent" : "sticky top-0 z-40 w-full bg-background border-b border-border shadow-sm"}>
        <div className="container mx-auto h-16 flex items-center justify-between px-4 md:px-6">
          <Link href="/feed" className={`flex items-center gap-2.5 font-bold text-xl ${immersive ? "text-white drop-shadow-lg" : ""}`}>
            <img src="/soocializenow.png" alt="SocializeNow Logo" className={`${immersive ? "h-9 w-9" : "h-10 w-10"} rounded-full object-cover`} />
            <span className={immersive ? "text-white" : "text-blue-600"}>SocializeNow</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) =>
              item.isCreate ? (
                <button
                  key={item.label}
                  onClick={() => setMenuOpen(true)}
                  className={`flex items-center gap-2 text-sm font-medium transition-colors ${
                    immersive
                      ? isCreateActive
                        ? "text-white drop-shadow-lg"
                        : "text-white/70 hover:text-white"
                      : `hover:text-primary ${isCreateActive ? "text-primary" : "text-muted-foreground"}`
                  }`}
                >
                  <item.icon className="h-5 w-5" strokeWidth={2} />
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.href}
                  href={item.href as string}
                  className={`flex items-center gap-2 text-sm font-medium transition-colors ${
                    immersive
                      ? pathname === item.href
                        ? "text-white drop-shadow-lg"
                        : "text-white/70 hover:text-white"
                      : `hover:text-primary ${pathname === item.href ? "text-primary" : "text-muted-foreground"}`
                  }`}
                >
                  <item.icon className="h-5 w-5" strokeWidth={2} />
                  {item.label}
                </Link>
              )
            )}
          </nav>

          {/* User Actions / Mobile Menu */}
          <div className="flex items-center gap-4">
            {user && (
              <Link href="/profile" className="hidden md:block">
                <Avatar className="h-8 w-8">
                  {user.avatar ? <AvatarImage src={user.avatar || "/placeholder.svg"} alt={user.name} /> : null}
                  <AvatarFallback className="bg-blue-600 text-white">{getInitials(user.name)}</AvatarFallback>
                </Avatar>
              </Link>
            )}
            
            {/* Link direto para mensagens no mobile */}
            <Link href="/messages" className="relative md:hidden" aria-label="Mensagens">
              <Button variant="ghost" size="icon" className={immersive ? "text-white drop-shadow-lg hover:bg-white/10 hover:text-white" : pathname === "/messages" ? "text-blue-600" : ""}>
                <MessageSquare className="h-6 w-6" strokeWidth={2} />
              </Button>
              <CountBadge count={unreadMessages} />
            </Link>

            {/* Menu hambúrguer apenas no desktop */}
            <Sheet>
              <SheetTrigger asChild className="hidden md:block">
                <Button variant="ghost" size="icon" className={immersive ? "text-white drop-shadow-lg hover:bg-white/10 hover:text-white" : ""}>
                  <Menu className="h-6 w-6" strokeWidth={2} />
                  <span className="sr-only">Toggle navigation menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[250px] sm:w-[300px]">
                <nav className="flex flex-col gap-4 pt-6">
                  <Link
                    href="/messages"
                    className={`flex items-center gap-3 text-lg font-medium transition-colors hover:text-primary ${
                      pathname === "/messages" ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    <span className="relative inline-flex">
                      <MessageSquare className="h-6 w-6" strokeWidth={2} />
                      <CountBadge count={unreadMessages} />
                    </span>
                    Mensagens
                  </Link>
                  <Button
                    variant="ghost"
                    onClick={handleLogout}
                    className="justify-start gap-3 text-lg font-medium text-muted-foreground hover:text-destructive"
                  >
                    Sair
                  </Button>
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      {/* Bottom Navigation for Mobile - hidden on messages page */}
      <div className={`fixed bottom-0 left-0 right-0 md:hidden z-50 ${immersive ? "bg-black/95 backdrop-blur-md border-t border-white/10 text-white" : "bg-background border-t border-border shadow-lg"} ${pathname === "/messages" ? "hidden" : ""}`}>
        <nav className={`flex justify-around items-center px-2 ${immersive ? "h-16" : "h-12"}`}>
          {navItems.map((item) =>
            item.isCreate ? (
              <button
                key={item.label}
                onClick={() => setMenuOpen(true)}
                aria-current={isCreateActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center text-xs font-medium transition-colors p-1 ${
                  immersive
                    ? isCreateActive
                      ? "text-white"
                      : "text-white/60 hover:text-white"
                    : isCreateActive
                      ? "text-blue-600"
                      : "text-gray-500 hover:text-blue-600"
                }`}
              >
                <item.icon className={immersive ? "h-5 w-5" : "h-4 w-4"} strokeWidth={2} />
                <span className="mt-0.5 text-[10px]">{item.label}</span>
              </button>
            ) : (
              <Link
                key={item.href}
                href={item.href as string}
                aria-current={isBottomActive(item) ? "page" : undefined}
                className={`flex flex-col items-center justify-center text-xs font-medium transition-colors p-1 ${
                  immersive
                    ? isBottomActive(item)
                      ? "text-white"
                      : "text-white/60 hover:text-white"
                    : isBottomActive(item)
                      ? "text-blue-600"
                      : "text-gray-500 hover:text-blue-600"
                }`}
              >
                <span className="relative inline-flex">
                  <item.icon className={immersive ? "h-5 w-5" : "h-4 w-4"} strokeWidth={2} />
                  {item.href === "/notifications" && <CountBadge count={unreadNotifications} />}
                </span>
                <span className="mt-0.5 text-[10px]">{item.label}</span>
              </Link>
            )
          )}
        </nav>
      </div>

      <CreateMenuDialog open={menuOpen} onOpenChange={setMenuOpen} />
    </>
  )
}

