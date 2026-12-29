"use client"

import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Navbar } from "@/components/navbar"
import { Shield, Home } from "lucide-react"

export default function VerificaContent() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <Card>
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="rounded-full bg-blue-100 p-3">
                <Shield className="h-10 w-10 text-blue-600" />
              </div>
            </div>
            <CardTitle className="text-xl">Verificação gratuita</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-center text-sm text-gray-700">
              O selo de verificação já não precisa de pagamento. Faz o pedido gratuito nas
              Configurações e a nossa equipa analisa manualmente.
            </p>
            <div className="flex gap-4">
              <Button onClick={() => router.push("/settings")} className="flex-1">
                Pedir verificação
              </Button>
              <Button onClick={() => router.push("/")} variant="outline" className="flex-1">
                <Home className="h-4 w-4 mr-2" />
                Ir para o Feed
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
