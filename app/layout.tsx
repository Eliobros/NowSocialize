import type React from "react"
import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { ServiceWorkerRegister } from "@/components/sw-register"
import { PushPermissionPrompt } from "@/components/push-permission-prompt"
import { SessionBootstrap } from "@/components/session-bootstrap"

const inter = Inter({ subsets: ["latin"] })

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
}

export const metadata: Metadata = {
  title: "SocializeNow - Conecte-se com o mundo",
  description: "A rede social que conecta pessoas ao redor do mundo.",
  manifest: "/manifest.json",
  openGraph: {
    title: "SocializeNow - Conecte-se com o mundo",
    description: "A rede social que conecta pessoas ao redor do mundo.",
    url: "https://socializenow.onrender.com", // troque pelo seu domínio
    siteName: "SocializeNow",
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SocializeNow - Conecte-se com o mundo",
    description: "A rede social que conecta pessoas ao redor do mundo.",
    creator: "@seuuser", // se tiver Twitter
  },
  icons: {
    icon: "/soocializenow.png",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SocializeNow",
  },
    generator: 'v0.dev'
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={`${inter.className} pb-20 md:pb-0`} suppressHydrationWarning>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
        </ThemeProvider>
        <ServiceWorkerRegister />
        <PushPermissionPrompt />
        <SessionBootstrap />
      </body>
    </html>
  )
}
