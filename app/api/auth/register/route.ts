import { type NextRequest, NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import clientPromise from "@/lib/mongodb"
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS, signSessionToken } from "@/lib/auth"

const SCHOOL_DOMAIN = process.env.SCHOOL_DOMAIN || "escola-albazine.eliobrostech.site"
const SCHOOL_ACCESS_CODE = process.env.SCHOOL_ACCESS_CODE || "ALBAZINE2027"
const EMAIL_BRIDGE_URL = process.env.EMAIL_BRIDGE_URL || ""
const SCHOOL_BRIDGE_SECRET = process.env.SCHOOL_BRIDGE_SECRET || ""

function gerarUsernameEmailBase(nomeCompleto: string): string {
  const partes = nomeCompleto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .trim()
    .split(/\s+/)

  if (partes.length === 1) return partes[0]
  return `${partes[0]}.${partes[partes.length - 1]}`
}

async function criarEmailEscolarNaVps(nomeCompleto: string, password: string): Promise<string> {
  const baseUser = gerarUsernameEmailBase(nomeCompleto)
  let tentativa = 1

  while (tentativa <= 50) {
    const emailUser = tentativa === 1 ? baseUser : `${baseUser}${tentativa}`

    const response = await fetch(EMAIL_BRIDGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": SCHOOL_BRIDGE_SECRET,
      },
      body: JSON.stringify({
        username: emailUser,
        domain: SCHOOL_DOMAIN,
        password,
        quotaGb: 1,
      }),
    })

    const data = await response.json()

    if (response.ok && data.success) {
      return data.email
    }

    if (response.status === 409 && data.code === "EMAIL_EXISTS") {
      tentativa++
      continue
    }

    throw new Error(data.error || "Falha ao provisionar e-mail escolar")
  }

  throw new Error("Limite de tentativas atingido para gerar o e-mail escolar.")
}

export async function POST(request: NextRequest) {
  try {
    const { name, username, password, schoolCode } = await request.json()

    if (!name || !username || !password || !schoolCode) {
      return NextResponse.json({ error: "Todos os campos são obrigatórios" }, { status: 400 })
    }

    if (schoolCode.trim().toUpperCase() !== SCHOOL_ACCESS_CODE.toUpperCase()) {
      return NextResponse.json(
        { error: "Código da escola inválido. Acesso exclusivo para alunos." },
        { status: 403 }
      )
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "A senha deve ter pelo menos 6 caracteres" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")

    const cleanUsername = username.toLowerCase().trim()

    const existingUsername = await users.findOne({ username: cleanUsername })
    if (existingUsername) {
      return NextResponse.json({ error: "Este nome de usuário (@) já está em uso" }, { status: 400 })
    }

    const generatedEmail = await criarEmailEscolarNaVps(name, password)

    const hashedPassword = await bcrypt.hash(password, 12)

    const result = await users.insertOne({
      name: name.trim(),
      email: generatedEmail,
      username: cleanUsername,
      password: hashedPassword,
      userEmailVerified: true,
      schoolEdition: true,
      createdAt: new Date(),
    })

    const authToken = signSessionToken({
      userId: result.insertedId,
      email: generatedEmail,
      name: name.trim(),
      username: cleanUsername,
    })

    // Cookie persistente: conta nova já reabre logada no PWA
    const res = NextResponse.json({
      message: "Conta escolar criada com sucesso!",
      generatedEmail,
      token: authToken,
      user: {
        id: result.insertedId,
        name: name.trim(),
        email: generatedEmail,
        username: cleanUsername,
      },
    })
    res.cookies.set(SESSION_COOKIE_NAME, authToken, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    })
    return res
  } catch (error) {
    console.error("School Registration error:", error)
    return NextResponse.json({ error: "Erro interno ao criar conta escolar" }, { status: 500 })
  }
}
