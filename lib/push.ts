import * as webpush from "web-push"
import { type Db, ObjectId } from "mongodb"

let vapidConfigured = false

function ensureVapid(): boolean {
  if (vapidConfigured) return true
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) {
    console.warn("Push: NEXT_PUBLIC_VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY não configuradas, push ignorado")
    return false
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:contato@socializenow.topaziocoin.online",
    publicKey,
    privateKey
  )
  vapidConfigured = true
  return true
}

export interface PushPayload {
  title: string
  body: string
  url?: string
  tag?: string
}

/** Envia push para todos os dispositivos inscritos do usuário. Remove inscrições expiradas. */
export async function sendPushToUser(
  db: Db,
  userId: ObjectId | string,
  payload: PushPayload
): Promise<void> {
  if (!ensureVapid()) return

  const oid = typeof userId === "string" ? new ObjectId(userId) : userId
  const subs = await db.collection("pushSubscriptions").find({ userId: oid }).toArray()
  if (subs.length === 0) return

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(payload)
        )
      } catch (err: any) {
        // 410 Gone / 404: inscrição morta, limpa do banco
        if (err?.statusCode === 410 || err?.statusCode === 404) {
          await db.collection("pushSubscriptions").deleteOne({ _id: sub._id })
        } else {
          console.error("Push send error:", err?.message || err)
        }
      }
    })
  )
}

export interface InAppNotification {
  userId: ObjectId
  fromUserId?: ObjectId
  type: string
  message: string
  postId?: ObjectId
  targetUrl?: string
  read?: boolean
  createdAt?: Date
}

/**
 * Cria a notificação interna (sininho) e dispara o push junto.
 * Falha no push nunca quebra a request.
 */
export async function notifyUser(db: Db, doc: InAppNotification): Promise<void> {
  await db.collection("notifications").insertOne({
    read: false,
    createdAt: new Date(),
    ...doc,
  })

  try {
    await sendPushToUser(db, doc.userId, {
      title: "SocializeNow",
      body: doc.message,
      url: doc.targetUrl ?? (doc.postId ? `/post/${doc.postId.toString()}` : "/notifications"),
      tag: `${doc.type}-${(doc.postId ?? doc.fromUserId)?.toString() ?? "system"}`,
    })
  } catch (err) {
    console.error("Push notify error:", err)
  }
}
