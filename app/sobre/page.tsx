"use client"

import { useRouter } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"

export default function SobrePage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <Button variant="ghost" onClick={() => router.back()} className="mb-4 gap-2">
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>Sobre a SocializeNow</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-gray-700">
            <p>
              A SocializeNow é uma plataforma social moçambicana pensada para ligar pessoas,
              turmas e escolas: feed, reels, mensagens em tempo real, chamadas e a Edição
              Escolar, com apontamentos, fichas e calendário de testes.
            </p>
            <p>
              É desenvolvida e mantida pela <strong>Eliobros Tech</strong>, com foco em
              educação, comunicação e inclusão digital em Moçambique.
            </p>
            <p>
              Para apoio, usa a caixa do contato SocializeNow nas Mensagens ou a aba de
              Suporte nas Configurações.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
