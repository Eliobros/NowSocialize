// app/dashboard/page.tsx
"use client"

import { useCallback, useEffect, useState, type ElementType } from "react"
import Link from "next/link"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  Activity,
  BadgeCheck,
  Clapperboard,
  FileText,
  Heart,
  LifeBuoy,
  Loader2,
  LogOut,
  MessageCircle,
  MessagesSquare,
  RefreshCw,
  Share2,
  ShieldCheck,
  TrendingUp,
  Users,
  UsersRound,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"

interface UserDto {
  _id: string
  name: string
  username: string
  avatar: string
  isVerified: boolean
}

interface PostDto {
  _id: string
  content: string
  image: string | null
  createdAt: string | null
  author: UserDto | null
  likesCount: number
  commentsCount: number
  sharesCount: number
  engagement: number
}

interface DashboardData {
  generatedAt: string
  range: string
  totals: {
    users: number
    posts: number
    comments: number
    likes: number
    shares: number
    messages: number
    conversations: number
    groups: number
    reels: number
    stories: number
    onlineNow: number
    active7d: number
    openTickets: number
    pendingVerifications: number
  }
  period: {
    newUsers: number
    newPosts: number
    usersDeltaPct: number | null
    postsDeltaPct: number | null
  }
  engagement: { interactions: number; perPost: number }
  series: Array<{ date: string; users: number; posts: number }>
  rankings: {
    topAuthors: Array<{ user: UserDto | null; postsCount: number; followersCount: number }>
    mostFollowed: Array<{ user: UserDto | null; followersCount: number; postsCount: number }>
    mostLiked: PostDto[]
    mostCommented: PostDto[]
    mostShared: PostDto[]
  }
}

const RANGES = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "all", label: "Tudo" },
] as const

const chartConfig = {
  users: { label: "Usuários", color: "hsl(var(--chart-1))" },
  posts: { label: "Posts", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig

const fmt = (value: number) => new Intl.NumberFormat("pt-BR").format(value || 0)

function fmtDate(value: string | null) {
  if (!value) return ""
  return new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
}

function initials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "?"
}

function DeltaBadge({ value }: { value: number | null }) {
  if (value === null) return <Badge variant="outline">sem base anterior</Badge>
  const up = value >= 0
  return (
    <Badge variant="secondary" className={up ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
      {up ? "+" : ""}
      {value}% vs. período anterior
    </Badge>
  )
}

function KpiCard({
  title,
  value,
  icon: Icon,
  subtitle,
  delta,
}: {
  title: string
  value: string
  icon: ElementType
  subtitle?: string
  delta?: number | null
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-bold tracking-tight">{value}</p>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
        {delta !== undefined && (
          <div className="mt-2">
            <DeltaBadge value={delta} />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function UserRankList({
  rows,
  metric,
  metricLabel,
}: {
  rows: Array<{ user: UserDto | null; followersCount?: number; postsCount?: number }>
  metric: "followersCount" | "postsCount"
  metricLabel: string
}) {
  if (rows.length === 0) return <p className="py-6 text-sm text-muted-foreground">Sem dados ainda.</p>
  return (
    <ol className="divide-y divide-border">
      {rows.map((row, index) => {
        if (!row.user) return null
        const value = metric === "followersCount" ? row.followersCount || 0 : row.postsCount || 0
        return (
          <li key={row.user._id}>
            <Link href={`/profile/${row.user._id}`} className="flex items-center gap-3 py-3 hover:bg-muted/50 -mx-2 px-2 rounded-md">
              <span className="w-5 text-sm font-semibold text-muted-foreground">{index + 1}</span>
              <Avatar className="h-9 w-9">
                <AvatarImage src={row.user.avatar} alt={row.user.name} />
                <AvatarFallback>{initials(row.user.name)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-sm font-medium">
                  <span className="truncate">{row.user.name}</span>
                  {row.user.isVerified && <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />}
                </span>
                {row.user.username && <span className="block truncate text-xs text-muted-foreground">@{row.user.username}</span>}
              </span>
              <span className="text-right">
                <span className="block text-sm font-semibold">{fmt(value)}</span>
                <span className="block text-[11px] text-muted-foreground">{metricLabel}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

function PostRankList({ posts, metric }: { posts: PostDto[]; metric: "likesCount" | "commentsCount" | "sharesCount" }) {
  const labels = { likesCount: "curtidas", commentsCount: "comentários", sharesCount: "partilhas" } as const
  if (posts.length === 0) return <p className="py-6 text-sm text-muted-foreground">Sem posts ainda.</p>
  return (
    <ol className="divide-y divide-border">
      {posts.map((post, index) => (
        <li key={post._id}>
          <Link href={`/post/${post._id}`} className="flex gap-3 py-3 hover:bg-muted/50 -mx-2 px-2 rounded-md">
            <span className="w-5 shrink-0 text-sm font-semibold text-muted-foreground">{index + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{post.content || "Post com imagem"}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {post.author?.name || "Usuário"} · {fmtDate(post.createdAt)} · {fmt(post.likesCount)} curtidas · {fmt(post.commentsCount)} comentários · {fmt(post.sharesCount)} partilhas
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-sm font-semibold">{fmt(post[metric])}</span>
              <span className="block text-[11px] text-muted-foreground">{labels[metric]}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [range, setRange] = useState<string>("30d")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [password, setPassword] = useState("")
  const [loginError, setLoginError] = useState("")
  const [loginLoading, setLoginLoading] = useState(false)

  const load = useCallback(async (selectedRange: string) => {
    const token = sessionStorage.getItem("admin_token")
    if (!token) {
      setIsAuthenticated(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/dashboard?range=${selectedRange}`, {
        headers: { "x-admin-token": token },
      })
      if (res.status === 401) {
        sessionStorage.removeItem("admin_token")
        setIsAuthenticated(false)
        setLoginError("Sessão expirada. Entre de novo.")
        return
      }
      if (!res.ok) throw new Error("Erro ao carregar dados")
      setData(await res.json())
      setIsAuthenticated(true)
    } catch {
      setError("Não foi possível carregar o dashboard. Tente de novo.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (sessionStorage.getItem("admin_token")) {
      setIsAuthenticated(true)
      load(range)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleLogin = async () => {
    setLoginLoading(true)
    setLoginError("")
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      const body = await res.json()
      if (!res.ok) {
        setLoginError(body.error || "Senha incorreta")
        return
      }
      sessionStorage.setItem("admin_token", body.token)
      setIsAuthenticated(true)
      await load(range)
    } catch {
      setLoginError("Erro ao conectar ao servidor")
    } finally {
      setLoginLoading(false)
    }
  }

  const handleLogout = () => {
    sessionStorage.removeItem("admin_token")
    setIsAuthenticated(false)
    setData(null)
    setPassword("")
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Dashboard</CardTitle>
            <CardDescription>Área interna. Entre com a senha de administrador.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loginError && (
              <Alert variant="destructive">
                <AlertDescription>{loginError}</AlertDescription>
              </Alert>
            )}
            <Input
              type="password"
              placeholder="Senha de administrador"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            />
            <Button className="w-full" onClick={handleLogin} disabled={loginLoading || !password}>
              {loginLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Entrar
            </Button>
            <Button variant="ghost" className="w-full" asChild>
              <Link href="/admin">Ir para o painel de administração</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const platformStats = data
    ? [
        { label: "Comentários", value: data.totals.comments, icon: MessageCircle },
        { label: "Curtidas", value: data.totals.likes, icon: Heart },
        { label: "Partilhas", value: data.totals.shares, icon: Share2 },
        { label: "Mensagens", value: data.totals.messages, icon: MessagesSquare },
        { label: "Conversas", value: data.totals.conversations, icon: MessagesSquare },
        { label: "Grupos / turmas", value: data.totals.groups, icon: UsersRound },
        { label: "Reels", value: data.totals.reels, icon: Clapperboard },
        { label: "Online agora", value: data.totals.onlineNow, icon: Activity },
      ]
    : []

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Visão geral da plataforma
              {data && ` · Atualizado em ${new Date(data.generatedAt).toLocaleString("pt-BR")}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-border p-0.5">
              {RANGES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setRange(item.key)
                    load(item.key)
                  }}
                  className={`rounded px-2.5 py-1.5 text-sm ${range === item.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => load(range)} disabled={loading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={() => load(range)}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {loading && !data ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
            <Skeleton className="h-72" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Skeleton className="h-64" />
              <Skeleton className="h-64" />
            </div>
          </div>
        ) : data ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard title="Usuários totais" value={fmt(data.totals.users)} icon={Users} subtitle={`${fmt(data.period.newUsers)} novos no período`} delta={data.period.usersDeltaPct} />
              <KpiCard title="Posts publicados" value={fmt(data.totals.posts)} icon={FileText} subtitle={`${fmt(data.period.newPosts)} novos no período`} delta={data.period.postsDeltaPct} />
              <KpiCard title="Usuários ativos (7 dias)" value={fmt(data.totals.active7d)} icon={Activity} subtitle={`${fmt(data.totals.onlineNow)} online agora`} />
              <KpiCard title="Engajamento por post" value={String(data.engagement.perPost)} icon={TrendingUp} subtitle={`${fmt(data.engagement.interactions)} interações no total`} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader>
                  <CardTitle>Crescimento</CardTitle>
                  <CardDescription>Novos usuários e posts por dia — últimos 30 dias</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
                    <AreaChart data={data.series} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(v: string) => fmtDate(`${v}T12:00:00`)} />
                      <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={32} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Area dataKey="users" type="monotone" stroke="var(--color-users)" fill="var(--color-users)" fillOpacity={0.15} strokeWidth={2} />
                      <Area dataKey="posts" type="monotone" stroke="var(--color-posts)" fill="var(--color-posts)" fillOpacity={0.15} strokeWidth={2} />
                    </AreaChart>
                  </ChartContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Plataforma</CardTitle>
                  <CardDescription>Totais contados das coleções</CardDescription>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {platformStats.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-2 border-b border-border pb-2">
                        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <item.icon className="h-3.5 w-3.5" />
                          {item.label}
                        </dt>
                        <dd className="text-sm font-semibold">{fmt(item.value)}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-4 space-y-2 text-sm">
                    <Link href="/admin" className="flex items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-muted/50">
                      <span className="flex items-center gap-2"><LifeBuoy className="h-4 w-4" /> Tickets abertos</span>
                      <Badge variant="secondary">{fmt(data.totals.openTickets)}</Badge>
                    </Link>
                    <Link href="/admin" className="flex items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-muted/50">
                      <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verificações pendentes</span>
                      <Badge variant="secondary">{fmt(data.totals.pendingVerifications)}</Badge>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Usuários com mais posts</CardTitle>
                  <CardDescription>Contagem direta da coleção de posts</CardDescription>
                </CardHeader>
                <CardContent>
                  <UserRankList rows={data.rankings.topAuthors} metric="postsCount" metricLabel="posts" />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Usuários mais seguidos</CardTitle>
                  <CardDescription>Contagem direta da coleção de follows</CardDescription>
                </CardHeader>
                <CardContent>
                  <UserRankList rows={data.rankings.mostFollowed} metric="followersCount" metricLabel="seguidores" />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Posts em destaque</CardTitle>
                <CardDescription>Curtidas e comentários recontados das coleções; partilhas de sharesCount</CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="liked">
                  <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-flex">
                    <TabsTrigger value="liked">Mais curtidos</TabsTrigger>
                    <TabsTrigger value="commented">Mais comentados</TabsTrigger>
                    <TabsTrigger value="shared">Mais partilhados</TabsTrigger>
                  </TabsList>
                  <TabsContent value="liked">
                    <PostRankList posts={data.rankings.mostLiked} metric="likesCount" />
                  </TabsContent>
                  <TabsContent value="commented">
                    <PostRankList posts={data.rankings.mostCommented} metric="commentsCount" />
                  </TabsContent>
                  <TabsContent value="shared">
                    <PostRankList posts={data.rankings.mostShared} metric="sharesCount" />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">Sem dados para mostrar.</CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
