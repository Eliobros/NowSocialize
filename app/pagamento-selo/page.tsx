"use client"

import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Navbar } from "@/components/navbar"
import { Shield } from "lucide-react"

export default function PagamentoSelo() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Shield className="h-8 w-8 text-blue-500" />
            <h1 className="text-2xl font-bold">Selo de Verificação</h1>
          </div>
          <p className="text-gray-600">
            A verificação passou a ser gratuita, com análise manual pela nossa equipa.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Como pedir o selo agora</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="text-sm text-gray-700 space-y-1">
              <li>• Mostra que a conta é autêntica e reconhecida pela SocializeNow</li>
              <li>• Aumenta a confiança de seguidores, alunos e parceiros</li>
              <li>• Análise manual e gratuita, sem M-Pesa nem pagamento</li>
            </ul>
            <Button className="w-full" onClick={() => router.push("/settings")}>
              Pedir verificação gratuita nas Configurações
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
