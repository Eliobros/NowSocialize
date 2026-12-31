import { NextResponse } from "next/server"

/** Expõe a chave pública VAPID para o front assinar o push. Não precisa de auth. */
export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY
  if (!publicKey) {
    return NextResponse.json({ error: "Push não configurado" }, { status: 503 })
  }
  return NextResponse.json({ publicKey })
}
