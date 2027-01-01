import { type NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { getClientIp, issueVerificationCode } from "@/lib/email-verification"

export const maxDuration = 30

// Envia o código de verificação de 6 dígitos (Brevo) para o registo pessoal.
// Limites/cooldown/hash vivem em lib/email-verification.ts.
export async function POST(request: NextRequest) {
  try {
    const { email, name } = await request.json()
    if (!email) {
      return NextResponse.json({ error: "E-mail é obrigatório." }, { status: 400 })
    }
    const cleanEmail = String(email).toLowerCase().trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Informe um e-mail válido" }, { status: 400 })
    }

    const brevoApiKey = process.env.BREVO_API_KEY
    if (!brevoApiKey) {
      console.error("BREVO_API_KEY não está configurada.")
      return NextResponse.json({ error: "Erro de configuração do servidor." }, { status: 500 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")

    if (await db.collection("users").findOne({ email: cleanEmail })) {
      return NextResponse.json({ error: "Este e-mail já está em uso" }, { status: 409 })
    }

    const { result, code } = await issueVerificationCode(db, cleanEmail, getClientIp(request))
    if (!result.ok || !code) {
      return NextResponse.json(
        { error: result.ok ? "Erro ao gerar código." : result.error, ...(result.ok ? {} : { retryAfterSeconds: result.retryAfterSeconds }) },
        { status: result.ok ? 500 : result.status },
      )
    }

    const displayName = typeof name === "string" && name.trim() ? name.trim() : "Utilizador"
    const htmlContent = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Código de Verificação</title></head>
<body style="background-color:#f4f4f4;font-family:Arial,sans-serif;margin:0;padding:0;">
  <div style="max-width:600px;margin:40px auto;background-color:#ffffff;padding:30px;border-radius:10px;text-align:center;">
    <h2 style="color:#4b4b4b;">Verifique seu e-mail</h2>
    <p>Olá ${displayName}! Para concluir seu cadastro na <strong>SocializeNow</strong>, use o código abaixo:</p>
    <div style="font-size:36px;font-weight:bold;color:#007bff;margin:30px 0;letter-spacing:4px;">${code}</div>
    <p>Este código expira em 10 minutos.</p>
    <p>Se você não solicitou este código, ignore este e-mail.</p>
    <div style="text-align:center;font-size:12px;color:#999;margin-top:30px;">&copy; SocializeNow. Todos os direitos reservados.</div>
  </div>
</body></html>`

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: "SocializeNow", email: "eliobrostech@topaziocoin.online" },
        to: [{ email: cleanEmail, name: displayName }],
        subject: "Seu Código de Verificação SocializeNow",
        htmlContent,
        textContent: `Olá ${displayName}! Para concluir seu cadastro na SocializeNow, use o código: ${code}. Este código expira em 10 minutos.`,
      }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error("Erro da Brevo:", errorData)
      return NextResponse.json(
        { error: (errorData as any).message || "Erro ao enviar código." },
        { status: response.status },
      )
    }

    return NextResponse.json({
      message: "Código enviado com sucesso!",
      expiresInSeconds: 600,
      resendAfterSeconds: 60,
    })
  } catch (error) {
    console.error("Send register code error:", error)
    return NextResponse.json({ error: "Erro interno ao enviar código." }, { status: 500 })
  }
}
