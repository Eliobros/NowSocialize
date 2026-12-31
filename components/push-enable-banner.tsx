"use client"

// Banner discreto na aba Notificações: aparece apenas enquanto o
// utilizador ainda não decidiu (Notification.permission === "default").

import { useEffect, useState } from "react"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { subscribeDevice } from "@/components/push-permission-prompt"

export function PushEnableBanner() {
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return
    if (!localStorage.getItem("token")) return
    setVisible(Notification.permission === "default")
  }, [])

  if (!visible) return null

  async function handleEnable() {
    setLoading(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission === "granted") {
        await subscribeDevice()
      }
      setVisible(false)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-900 dark:bg-blue-950/40">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
        <Bell className="h-4 w-4" strokeWidth={2} />
      </span>
      <p className="min-w-0 flex-1 text-sm text-blue-900 dark:text-blue-100">
        <span className="font-semibold">Notificações no celular</span>
        <span className="block text-xs text-blue-700/80 dark:text-blue-200/80">
          Receba curtidas, comentários e avisos mesmo com o app fechado.
        </span>
      </p>
      <Button
        size="sm"
        onClick={handleEnable}
        disabled={loading}
        className="shrink-0 rounded-full bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
      >
        {loading ? "Ativando..." : "Ativar notificações no celular"}
      </Button>
    </div>
  )
}
