import { type NextRequest, NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { parseBirthDate } from "@/lib/birthdays"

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

export async function GET(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")
    const posts = db.collection("posts")

    const userProfile = await users.findOne({ _id: new ObjectId(user.userId) }, { projection: { password: 0 } })

    if (!userProfile) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 })
    }

    const postsCount = await posts.countDocuments({ authorId: new ObjectId(user.userId) })

    const profile = {
      ...userProfile,
      username: userProfile.username || "",
      bio: userProfile.bio || "",
      avatar: userProfile.avatar || "",
      followers: userProfile.followers || 0,
      following: userProfile.following || 0,
      isVerified: userProfile.isVerified || false,
      badgeType: userProfile.badgeType || "verificado",
      preferredLanguage: userProfile.preferredLanguage || "",
      createdAt: userProfile.createdAt || new ObjectId(user.userId).getTimestamp(),
      birthDate: parseBirthDate(userProfile.birthDate) || "",
      showBirthDate: !!userProfile.showBirthDate,
      bioLinkTitle: userProfile.bioLinkTitle || "",
      bioLinkUrl: userProfile.bioLinkUrl || "",
      postsCount,
    }

    return NextResponse.json({ profile })
  } catch (error) {
    console.error("Get profile error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = verifyToken(request)
    if (!user) {
      return NextResponse.json({ error: "Token inválido" }, { status: 401 })
    }

    const { name, username, bio, avatar, preferredLanguage, birthDate, showBirthDate, bioLinkTitle, bioLinkUrl } =
      await request.json()

    if (!name) {
      return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("socializenow")
    const users = db.collection("users")
    const notifications = db.collection("notifications")

    const userId = new ObjectId(user.userId)

    if (username) {
      const existingUser = await users.findOne({
        username,
        _id: { $ne: userId },
      })
      if (existingUser) {
        return NextResponse.json({ error: "Nome de usuário já está em uso" }, { status: 400 })
      }
    }

    const currentUser = await users.findOne({ _id: userId })

    let cleanBirthDate: string | null | undefined
    if (birthDate !== undefined) {
      if (birthDate === null || birthDate === "") {
        cleanBirthDate = null
      } else {
        cleanBirthDate = parseBirthDate(birthDate)
        if (!cleanBirthDate) {
          return NextResponse.json({ error: "Data de nascimento inválida." }, { status: 400 })
        }
      }
    }

    const updateData: any = {
      name,
      updatedAt: new Date(),
    }

    if (username) updateData.username = username
    if (bio !== undefined) updateData.bio = bio
    if (avatar !== undefined) updateData.avatar = avatar
    if (preferredLanguage !== undefined) updateData.preferredLanguage = preferredLanguage

    if (birthDate !== undefined) {
      updateData.birthDate = cleanBirthDate
      if (!cleanBirthDate) updateData.showBirthDate = false
    }
    if (showBirthDate !== undefined) {
      const effectiveBirthDate = cleanBirthDate !== undefined ? cleanBirthDate : parseBirthDate(currentUser?.birthDate)
      updateData.showBirthDate = !!showBirthDate && !!effectiveBirthDate
    }

    if (bioLinkTitle !== undefined) {
      updateData.bioLinkTitle = String(bioLinkTitle || "").trim().slice(0, 80)
    }
    if (bioLinkUrl !== undefined) {
      let url = String(bioLinkUrl || "").trim()
      if (!url) {
        updateData.bioLinkUrl = ""
        if (bioLinkTitle === undefined) updateData.bioLinkTitle = ""
      } else {
        if (!/^https?:\/\//i.test(url)) url = `https://${url}`
        try {
          const parsedUrl = new URL(url)
          if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            return NextResponse.json({ error: "O link deve começar por http:// ou https://." }, { status: 400 })
          }
          url = parsedUrl.toString()
        } catch {
          return NextResponse.json({ error: "Link inválido." }, { status: 400 })
        }
        updateData.bioLinkUrl = url
      }
    }

    await users.updateOne({ _id: userId }, { $set: updateData })

    if (bio !== undefined) {
      const extractMentions = (text: string) => {
        const matches = text.match(/@(\w+)/g) || []
        return [...new Set(matches.map((m: string) => m.slice(1)))]
      }

      const oldMentions = extractMentions(currentUser?.bio || "")
      const newMentions = extractMentions(bio)

      const newlyMentioned = newMentions.filter((u) => !oldMentions.includes(u))

      if (newlyMentioned.length > 0) {
        const mentionedUsers = await users
          .find({ username: { $in: newlyMentioned } })
          .toArray()

        for (const mentionedUser of mentionedUsers) {
          if (!mentionedUser._id.equals(userId)) {
            await notifications.insertOne({
              userId: mentionedUser._id,
              fromUserId: userId,
              type: "mention",
              message: `${name} mencionou você na própria bio`,
              targetUrl: `/profile/${userId.toString()}`,
              read: false,
              createdAt: new Date(),
            })
          }
        }
      }
    }

    return NextResponse.json({ message: "Perfil atualizado com sucesso" })
  } catch (error) {
    console.error("Update profile error:", error)
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 })
  }
}
