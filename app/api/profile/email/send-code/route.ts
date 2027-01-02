import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { issueEmailChangeCode } from "@/lib/email-change"
import { getClientIp } from "@/lib/email-verification"
import { sendEmail } from "@/lib/email"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

function verifyToken(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null
  }

  const token = authHeader.substring(7)
  try {
    return jwt.verify(token, JWT_SECRET) as any
  } catch (error) {
    return null
  }
}

export const maxDuration = 30

export async function POST(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { newEmail } = await request.json()
    if (!newEmail) {
      return NextResponse.json({ error: "Informe o novo e-mail." }, { status: 400 })
    }
    const cleanEmail = String(newEmail).toLowerCase().trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")
    const userId = new ObjectId(user.userId)

    const currentUser = await users.findOne({ _id: userId })
    if (!currentUser) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 })
    }
    if ((currentUser.email || "").toLowerCase() === cleanEmail) {
      return NextResponse.json({ error: "O novo e-mail é igual ao e-mail atual." }, { status: 400 })
    }
    const existing = await users.findOne({ email: cleanEmail, _id: { $ne: userId } })
    if (existing) {
      return NextResponse.json({ error: "Este e-mail já está em uso." }, { status: 409 })
    }

    const { result, code } = await issueEmailChangeCode(db, userId, cleanEmail, getClientIp(request))
    if (!result.ok || !code) {
      return NextResponse.json(
        {
          error: result.ok ? "Erro ao gerar código." : result.error,
          ...(result.ok ? {} : { retryAfterSeconds: result.retryAfterSeconds }),
        },
        { status: result.ok ? 500 : result.status },
      )
    }

    const displayName = currentUser.name || "Utilizador"
    const htmlContent = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Confirme o seu novo e-mail</title></head>
<body style="background-color:#f4f4f4;font-family:Arial,sans-serif;margin:0;padding:0;">
  <div style="max-width:600px;margin:40px auto;background-color:#ffffff;padding:30px;border-radius:10px;text-align:center;">
    <h2 style="color:#4b4b4b;">Confirme o seu novo e-mail</h2>
    <p>Olá ${displayName}! Recebemos um pedido para alterar o e-mail da sua conta na <strong>SocializeNow</strong> para este endereço.</p>
    <p>Use o código abaixo para confirmar a alteração:</p>
    <div style="font-size:36px;font-weight:bold;color:#007bff;margin:30px 0;letter-spacing:4px;">${code}</div>
    <p>Este código expira em 10 minutos.</p>
    <p>Se não foi você que pediu esta alteração, ignore este e-mail. O seu e-mail atual continua igual.</p>
    <div style="text-align:center;font-size:12px;color:#999;margin-top:30px;">&copy; SocializeNow. Todos os direitos reservados.</div>
  </div>
</body></html>`

    const sent = await sendEmail({
      to: cleanEmail,
      toName: displayName,
      subject: "Confirme o seu novo e-mail — SocializeNow",
      htmlContent,
      textContent: `Olá ${displayName}! Use o código ${code} para confirmar o novo e-mail da sua conta SocializeNow. O código expira em 10 minutos. Se não pediu esta alteração, ignore este e-mail.`,
    })

    if (!sent.ok) {
      return NextResponse.json(
        { error: sent.error || "Não foi possível enviar o código. Tente novamente." },
        { status: sent.status && sent.status >= 400 && sent.status < 500 ? 502 : 500 },
      )
    }

    return NextResponse.json({
      message: `Código enviado para ${cleanEmail}. Verifique a caixa de entrada.`,
      expiresInSeconds: 600,
      resendAfterSeconds: 60,
    })
  } catch (error) {
    console.error("Send email change code error:", error)
    return NextResponse.json({ error: "Erro interno ao enviar código." }, { status: 500 })
  }
}
