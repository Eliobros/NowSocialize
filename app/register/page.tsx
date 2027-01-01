"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { GraduationCap, Loader2, MailCheck, User } from "lucide-react"

export default function RegisterPage() {
  const [accountType, setAccountType] = useState<"personal" | "school">("personal")
  const [formData, setFormData] = useState({
    name: "",
    username: "",
    email: "",
    emailCode: "",
    schoolCode: "",
    password: "",
    confirmPassword: "",
  })
  const [sendingCode, setSendingCode] = useState(false)
  const [codeSentTo, setCodeSentTo] = useState("")
  const [resendIn, setResendIn] = useState(0)
  const [codeInfo, setCodeInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [createdEmail, setCreatedEmail] = useState("")
  const [joinedGroupId, setJoinedGroupId] = useState("")

  const router = useRouter()

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  const handleSendCode = async () => {
    setError("")
    setCodeInfo("")
    const email = formData.email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Informe um e-mail válido para receber o código")
      return
    }
    setSendingCode(true)
    try {
      const response = await fetch("/api/auth/register/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: formData.name }),
      })
      const data = await response.json()
      if (response.ok) {
        setCodeSentTo(email)
        setResendIn(typeof data.resendAfterSeconds === "number" ? data.resendAfterSeconds : 60)
        setCodeInfo(`Código de 6 dígitos enviado para ${email}. Expira em 10 minutos.`)
      } else {
        if (typeof data.retryAfterSeconds === "number") setResendIn(data.retryAfterSeconds)
        setError(data.error || "Erro ao enviar código")
      }
    } catch {
      setError("Erro de conexão. Tente novamente.")
    } finally {
      setSendingCode(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (formData.password !== formData.confirmPassword) {
      setError("As senhas não coincidem")
      return
    }
    if (formData.password.length < 6) {
      setError("A senha deve ter pelo menos 6 caracteres")
      return
    }
    if (accountType === "personal") {
      if (!codeSentTo || codeSentTo !== formData.email.trim()) {
        setError("Envie o código para o seu e-mail e digite-o para concluir o cadastro")
        return
      }
      if (!/^\d{6}$/.test(formData.emailCode.trim())) {
        setError("Digite o código de 6 dígitos enviado para o seu e-mail")
        return
      }
    }

    setLoading(true)
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountType,
          name: formData.name,
          username: formData.username,
          email: formData.email,
          emailCode: formData.emailCode,
          schoolCode: formData.schoolCode,
          password: formData.password,
        }),
      })
      const data = await response.json()
      if (response.ok) {
        localStorage.setItem("token", data.token)
        if (data.groupId) setJoinedGroupId(String(data.groupId))
        // Mostra o e-mail escolar gerado antes de redirecionar
        if (data.generatedEmail) {
          setCreatedEmail(data.generatedEmail)
        } else if (data.groupId) {
          router.push(`/messages?group=${data.groupId}`)
        } else {
          router.push("/register/interests")
        }
      } else {
        setError(data.error || "Erro ao criar conta")
      }
    } catch (error) {
      setError("Erro de conexão. Tente novamente.")
    } finally {
      setLoading(false)
    }
  }

  // Tela de confirmação exibindo o e-mail escolar criado na VPS
  if (createdEmail) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-600">
              <MailCheck className="h-6 w-6" />
            </div>
            <CardTitle className="text-2xl">Conta Escolar Criada!</CardTitle>
            <CardDescription>
              Seu acesso exclusivo ao <span className="font-semibold text-blue-600">SocializeNow</span> está pronto.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
              <p className="text-xs text-gray-600 mb-1">Seu e-mail institucional gerado automaticamente:</p>
              <p className="font-mono text-sm font-semibold text-blue-800 break-all">{createdEmail}</p>
              <p className="text-xs text-gray-500 mt-2">
                Você também pode acessar sua caixa de entrada no webmail usando este e-mail e a mesma senha.
              </p>
            </div>
            <Button
              className="w-full"
              onClick={() =>
                router.push(joinedGroupId ? `/messages?group=${joinedGroupId}` : "/register/interests")
              }
            >
              {joinedGroupId ? "Entrar na turma" : "Continuar para o SocializeNow"}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">
            Criar Conta no <span className="text-blue-600">SocializeNow</span>
          </CardTitle>
          <CardDescription>
            {accountType === "school"
              ? "Edição Escolar — Preencha seus dados para gerar seu acesso"
              : "Conta Pessoal — Crie sua conta grátis em segundos"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-gray-100 p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={accountType === "personal"}
              onClick={() => { setAccountType("personal"); setError("") }}
              className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition ${
                accountType === "personal" ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <User className="h-4 w-4" /> Conta Pessoal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={accountType === "school"}
              onClick={() => { setAccountType("school"); setError("") }}
              className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition ${
                accountType === "school" ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <GraduationCap className="h-4 w-4" /> Edição Escolar
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Nome Completo</Label>
              <Input
                id="name"
                type="text"
                placeholder="Ex: João Carlos Macamo"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="username">Nome de usuário</Label>
              <Input
                id="username"
                type="text"
                placeholder="ex: joao_macamo"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                required
              />
            </div>

            {accountType === "personal" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <div className="flex gap-2">
                    <Input
                      id="email"
                      type="email"
                      placeholder="voce@email.com"
                      className="flex-1"
                      value={formData.email}
                      onChange={(e) => {
                        const email = e.target.value
                        setFormData((prev) => ({
                          ...prev,
                          email,
                          emailCode: codeSentTo && email.trim() !== codeSentTo ? "" : prev.emailCode,
                        }))
                        if (codeSentTo && email.trim() !== codeSentTo) {
                          setCodeSentTo("")
                          setCodeInfo("")
                        }
                      }}
                      required
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSendCode}
                      disabled={sendingCode || resendIn > 0}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {sendingCode && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {resendIn > 0 ? `Reenviar em ${resendIn}s` : codeSentTo ? "Reenviar código" : "Enviar código"}
                    </Button>
                  </div>
                </div>

                {codeSentTo && (
                  <div className="space-y-2">
                    <Label htmlFor="emailCode">Código de verificação</Label>
                    <Input
                      id="emailCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      className="text-center text-lg tracking-[0.5em]"
                      value={formData.emailCode}
                      onChange={(e) =>
                        setFormData({ ...formData, emailCode: e.target.value.replace(/\D/g, "").slice(0, 6) })
                      }
                      required
                    />
                    {codeInfo && <p className="text-xs text-green-600">{codeInfo}</p>}
                  </div>
                )}
              </>
            )}

            {accountType === "school" && (
            <div className="space-y-2">
              <Label htmlFor="schoolCode" className="leading-tight break-words">Código da Escola ou Turma</Label>
              <Input
                id="schoolCode"
                type="text"
                placeholder="Ex: código da escola ou da turma"
                value={formData.schoolCode}
                onChange={(e) => setFormData({ ...formData, schoolCode: e.target.value })}
                required
              />
            </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar Senha</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Confirme sua senha"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {accountType === "school" ? "Criar Conta Escolar" : "Criar Conta"}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-600">
              Já tem uma conta?{" "}
              <Link href="/login" className="text-blue-600 hover:underline">
                Fazer login
              </Link>
            </p>
            <p className="text-xs text-gray-500 mt-3">
              Ao criar sua conta, você concorda com os{" "}
              <Link href="/terms" className="text-blue-600 hover:underline">
                Termos de Uso
              </Link>{" "}
              e a{" "}
              <Link href="/privacy" className="text-blue-600 hover:underline">
                Política de Privacidade
              </Link>
              .
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
