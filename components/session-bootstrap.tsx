// components/session-bootstrap.tsx - Repõe o token ao abrir o app (PWA)
"use client"

import { useEffect } from "react"
import { getStoredToken, restoreSession } from "@/lib/session-client"

export function SessionBootstrap() {
  useEffect(() => {
    if (!getStoredToken()) {
      restoreSession()
    }
  }, [])

  return null
}
