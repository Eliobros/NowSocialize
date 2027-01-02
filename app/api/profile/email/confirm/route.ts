import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { verifyAndConsumeEmailChangeCode } from "@/lib/email-change"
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

    const { newEmail, code } = await request.json()
    if (!newEmail || !code) {
      return NextResponse.json({ error: "Novo e-mail e código são obrigatórios." }, { status: 400 })
    }
    const cleanEmail = String(newEmail).toLowerCase().trim()
    const cleanCode = String(code).trim()
    if (!/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json({ error: "Digite o código de 6 dígitos enviado para o novo e-mail." }, { status: 400 })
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

    const verification = await verifyAndConsumeEmailChangeCode(db, userId, cleanEmail, cleanCode)
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: verification.status })
    }

    await users.updateOne(
      { _id: userId },
      { $set: { email: cleanEmail, userEmailVerified: true, updatedAt: new Date() } },
    )

    const displayName = currentUser.name || "Utilizador"
    const htmlContent = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>O seu e-mail foi alterado</title></head>
<body style="background-color:#f4f4f4;font-family:Arial,sans-serif;margin:0;padding:0;">
  <div style="max-width:600px;margin:40px auto;background-color:#ffffff;padding:30px;border-radius:10px;text-align:center;">
    <h2 style="color:#4b4b4b;">E-mail alterado com sucesso</h2>
    <p>Olá ${displayName}! O e-mail da sua conta na <strong>SocializeNow</strong> foi alterado para <strong>${cleanEmail}</strong>.</p>
    <p>A partir de agora, use este endereço para entrar e receber notificações por e-mail.</p>
    <p>Se não reconhece esta alteração, contacte o suporte da SocializeNow imediatamente.</p>
    <div style="text-align:center;font-size:12px;color:#999;margin-top:30px;">&copy; SocializeNow. Todos os direitos reservados.</div>
  </div>
</body></html>`

    const sent = await sendEmail({
      to: cleanEmail,
      toName: displayName,
      subject: "O seu e-mail foi alterado — SocializeNow",
      htmlContent,
      textContent: `Olá ${displayName}! O e-mail da sua conta SocializeNow foi alterado para ${cleanEmail}. Se não reconhece esta alteração, contacte o suporte imediatamente.`,
    })

    if (!sent.ok) {
      console.error("Email change confirmation email failed:", sent.error)
      return NextResponse.json({
        message: "E-mail alterado com sucesso.",
        emailSent: false,
        warning: "O e-mail foi alterado, mas não foi possível enviar o e-mail de confirmação. Guarde o novo endereço.",
      })
    }

    return NextResponse.json({
      message: "E-mail alterado com sucesso! Enviámos um e-mail de confirmação para o novo endereço.",
      emailSent: true,
      email: cleanEmail,
    })
  } catch (error) {
    console.error("Confirm email change error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
