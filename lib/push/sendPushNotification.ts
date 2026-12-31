// lib/push/sendPushNotification.ts
// Ponto de entrada simples para disparar Web Push (VAPID) a um utilizador.
// Delega no motor em lib/push.ts (inscrições em "pushSubscriptions",
// limpeza de endpoints 410/404) — este wrapper só abre a ligação ao
// Mongo e nunca lança: falha de push não pode partir a request principal.

import clientPromise from "@/lib/mongodb"
import { sendPushToUser as sendPush } from "@/lib/push"

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string }
): Promise<void> {
  try {
    const client = await clientPromise
    const db = client.db("socializenow")
    await sendPush(db, userId, {
      title: payload.title,
      body: payload.body,
      url: payload.url ?? "/notifications",
    })
  } catch (error) {
    console.error("sendPushToUser error:", error)
  }
}
