// app/groups/join/[code]/page.tsx - Entrar na turma via link de convite
"use client"

import { use, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { GraduationCap, Loader2, Users } from "lucide-react"

interface Preview {
  _id: string
  name: string
  description?: string
  avatar?: string
  memberCount: number
  maxMembers: number
  school?: { turma?: string; ano?: string } | null
}

export default function JoinGroupPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params)
  const router = useRouter()
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      const token = localStorage.getItem("token")
      if (!token) {
        router.replace(`/login?next=${encodeURIComponent(`/groups/join/${code}`)}`)
        return
      }
      try {
        const res = await fetch(`/api/groups/join/${code}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data?.error || "Convite inválido")
          return
        }
        setPreview(data.group)
      } catch {
        setError("Falha de conexão")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [code, router])

  const join = async () => {
    setJoining(true)
    setError(null)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/groups/join/${code}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || "Não foi possível entrar")
        return
      }
      router.replace(`/messages?group=${data.groupId}`)
    } catch {
      setError("Falha de conexão")
    } finally {
      setJoining(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/30">
      <Card className="w-full max-w-sm">
        <CardContent className="p-6 text-center space-y-4">
          {error && !preview ? (
            <>
              <p className="font-semibold">Convite inválido</p>
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" className="w-full" onClick={() => router.replace("/feed")}>
                Ir para o início
              </Button>
            </>
          ) : preview ? (
            <>
              <Avatar className="h-20 w-20 mx-auto">
                <AvatarImage src={preview.avatar} alt={preview.name} />
                <AvatarFallback className="bg-emerald-600 text-white text-2xl">
                  {preview.name.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-bold text-lg">{preview.name}</p>
                {preview.description && (
                  <p className="text-sm text-muted-foreground mt-1">{preview.description}</p>
                )}
                <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {preview.memberCount} membros
                </p>
              </div>
              {preview.school && (
                <p className="text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-md px-3 py-2 flex items-center justify-center gap-1.5">
                  <GraduationCap className="h-4 w-4" />
                  Turma {preview.school.turma || "escolar"} · tu entras como aluno
                </p>
              )}
              {error && <p className="text-xs text-destructive">{error}</p>}
              <Button className="w-full" disabled={joining} onClick={join}>
                {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar na turma"}
              </Button>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
