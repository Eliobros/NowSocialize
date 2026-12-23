import { type NextRequest, NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import clientPromise from "@/lib/mongodb"
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS, signSessionToken } from "@/lib/auth"
import { isInviteLinkValid } from "@/utils/groupHelpers"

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

    const code = schoolCode.trim()
    const viaEscola = code.toUpperCase() === SCHOOL_ACCESS_CODE.toUpperCase()

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")

    // Opção B: o mesmo campo aceita o código de convite de uma turma.
    // Resolve-se o grupo antes de criar conta/e-mail para não consumir
    // convites inválidos nem provisionar e-mails à toa.
    let inviteGroup: any = null
    if (!viaEscola) {
      inviteGroup = await db.collection("groups").findOne({ "inviteLink.code": code })
      if (!inviteGroup) {
        return NextResponse.json(
          { error: "Código da escola inválido. Acesso exclusivo para alunos." },
          { status: 403 }
        )
      }
      const linkCheck = isInviteLinkValid(inviteGroup)
      if (!linkCheck.valid) {
        return NextResponse.json({ error: linkCheck.reason }, { status: 403 })
      }
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "A senha deve ter pelo menos 6 caracteres" }, { status: 400 })
    }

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

    // Entra na turma do convite como aluno (mesmo espírito de /groups/join).
    // Se falhar, a conta já existe e pode entrar depois pelo link — não se
    // deita fora o registo por causa do join.
    let joinedGroupId: string | null = null
    if (inviteGroup) {
      try {
        const now = new Date()
        const newMember: Record<string, any> = {
          userId: result.insertedId,
          role: "member",
          joinedAt: now,
          joinMethod: "link",
          messageCount: 0,
        }
        if (inviteGroup.school) newMember.schoolRole = "aluno"
        await db.collection("groups").updateOne(
          { _id: inviteGroup._id },
          {
            $push: { members: newMember, "inviteLink.usedBy": result.insertedId.toString() },
            $inc: { "inviteLink.usedCount": 1, "stats.totalMembers": 1 },
            $set: { updatedAt: now },
          } as any
        )
        if (inviteGroup.school?.turma) {
          await users.updateOne(
            { _id: result.insertedId },
            {
              $set: { schoolEdition: true },
              $addToSet: { "schoolProfile.turmas": inviteGroup.school.turma },
            } as any
          )
        }
        await db.collection("messages").insertOne({
          groupId: inviteGroup._id,
          sender: "system",
          content: "",
          type: "system",
          systemEvent: { type: "user_joined_via_link", actor: result.insertedId.toString() },
          readBy: [result.insertedId],
          createdAt: now,
        })
        joinedGroupId = inviteGroup._id.toString()
      } catch (joinError) {
        console.error("Register invite join error:", joinError)
      }
    }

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
      ...(joinedGroupId ? { groupId: joinedGroupId } : {}),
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
