// components/messages/MessageInput.tsx - Barra de digitação compacta (mobile-first)
"use client"

import React, { useState, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Camera, Check, FileText, Languages, Loader2, Mic, Plus, Send, Smile, X } from "lucide-react"
import { AudioRecorder } from "@/components/audio-recorder"

const QUICK_EMOJIS = ["😀", "😂", "😍", "👍", "🙏", "😮", "😢", "🎉", "❤️", "🔥", "👏", "🤔"]

const TRANSLATE_LANGS = [
  { code: "", label: "Desativado" },
  { code: "pt", label: "Português" },
  { code: "en", label: "Inglês" },
  { code: "es", label: "Espanhol" },
  { code: "fr", label: "Francês" },
]

interface MessageInputProps {
  onSendMessage: (content: string, image?: File, targetLang?: string) => Promise<boolean>
  onAudioSent?: (audioUrl: string) => void
  conversationId?: string
  preferredLanguage?: string
  disabled?: boolean
  placeholder?: string
  replyingTo?: {
    _id: string
    content: string
    sender: { _id: string; name: string }
  } | null
  onCancelReply?: () => void
  onTypingStart?: () => void
  onTypingStop?: () => void
  // Grupo escolar: esconde a tradução automática (mesmo idioma)
  isSchoolGroup?: boolean
  onLanguageChange?: (lang: string) => void
  // Chat direto: id do outro participante (ativa voz E2EE)
  directRecipientId?: string
}

export function MessageInput({
  onSendMessage,
  onAudioSent,
  conversationId,
  disabled = false,
  placeholder = "Digite sua mensagem...",
  replyingTo,
  onCancelReply,
  onTypingStart,
  onTypingStop,
  preferredLanguage = "",
  isSchoolGroup = false,
  onLanguageChange,
  directRecipientId,
}: MessageInputProps) {
  const [message, setMessage] = useState("")
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [showAudioRecorder, setShowAudioRecorder] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuSection, setMenuSection] = useState<"root" | "emoji" | "langs">("root")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTypingRef = useRef(false)

  const handleTyping = useCallback(() => {
    if (!isTypingRef.current) {
      isTypingRef.current = true
      onTypingStart?.()
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false
      onTypingStop?.()
    }, 2000)
  }, [onTypingStart, onTypingStop])

  const handleMessageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessage(e.target.value)
    if (e.target.value.trim()) {
      handleTyping()
    } else if (isTypingRef.current) {
      isTypingRef.current = false
      onTypingStop?.()
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current)
      }
    }
  }

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      alert("Por favor, selecione apenas imagens")
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("A imagem deve ter no máximo 10MB")
      return
    }

    setSelectedImage(file)
    const reader = new FileReader()
    reader.onload = (e) => {
      setImagePreview(e.target?.result as string)
    }
    reader.readAsDataURL(file)
  }

  const removeImage = () => {
    setSelectedImage(null)
    setImagePreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!message.trim() && !selectedImage) || sending || disabled) return

    setSending(true)
    try {
      const success = await onSendMessage(message, selectedImage || undefined, preferredLanguage)
      if (success) {
        setMessage("")
        removeImage()
        if (isTypingRef.current) {
          isTypingRef.current = false
          onTypingStop?.()
        }
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current)
        }
      }
    } finally {
      setSending(false)
    }
  }

  const insertEmoji = (emoji: string) => {
    setMessage((prev) => prev + emoji)
  }

  const canRecord = !!conversationId && !!onAudioSent
  const hasContent = !!message.trim() || !!selectedImage
  const showLangs = !isSchoolGroup && !!onLanguageChange

  return (
    <div className="border-t border-border bg-card w-full max-w-full min-w-0 px-2 py-2.5 flex-shrink-0 relative z-10">
      {imagePreview && (
        <div className="mb-2">
          <div className="relative inline-block">
            <img
              src={imagePreview}
              alt="Preview"
              className="max-h-20 rounded-lg border border-border"
            />
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="absolute -top-2 -right-2 h-6 w-6 p-0 rounded-full"
              onClick={removeImage}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>
      )}

      {replyingTo && (
        <div className="mb-2 flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2 border-l-2 border-primary">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-primary">{replyingTo.sender.name}</p>
            <p className="text-xs text-muted-foreground truncate">{replyingTo.content}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 rounded-full flex-shrink-0"
            onClick={onCancelReply}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {showAudioRecorder && conversationId && onAudioSent && (
        <div className="mb-2">
          <AudioRecorder
            conversationId={conversationId}
            directRecipientId={directRecipientId}
            onAudioSent={(audioUrl) => {
              onAudioSent(audioUrl)
              setShowAudioRecorder(false)
            }}
            onCancel={() => setShowAudioRecorder(false)}
          />
        </div>
      )}

      {!showAudioRecorder && (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5 w-full max-w-full min-w-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          {/* Menu + : foto, emoji e tradução */}
          <Popover
            open={menuOpen}
            onOpenChange={(o) => {
              setMenuOpen(o)
              if (!o) setMenuSection("root")
            }}
          >
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-9 p-0 rounded-full shrink-0 text-muted-foreground hover:text-foreground"
                disabled={disabled}
                title="Anexar"
              >
                <Plus className="h-5 w-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-60 p-1.5">
              {menuSection === "root" && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-muted text-left"
                    onClick={() => {
                      setMenuOpen(false)
                      fileInputRef.current?.click()
                    }}
                  >
                    <Camera className="h-4 w-4 text-muted-foreground" />
                    Câmera / galeria
                  </button>
                  <button
                    type="button"
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-muted text-left"
                    onClick={() => setMenuSection("emoji")}
                  >
                    <Smile className="h-4 w-4 text-muted-foreground" />
                    Emoji
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-left opacity-50 cursor-not-allowed"
                    title="O chat ainda só suporta imagens"
                  >
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    Documento
                    <span className="ml-auto text-[11px] text-muted-foreground">Em breve</span>
                  </button>
                  {showLangs && (
                    <button
                      type="button"
                      className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-muted text-left"
                      onClick={() => setMenuSection("langs")}
                    >
                      <Languages className="h-4 w-4 text-muted-foreground" />
                      Tradução automática
                      {preferredLanguage && (
                        <span className="ml-auto text-[11px] text-primary font-medium">
                          {TRANSLATE_LANGS.find((l) => l.code === preferredLanguage)?.label}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {menuSection === "emoji" && (
                <div>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground px-2 py-1"
                    onClick={() => setMenuSection("root")}
                  >
                    ← Voltar
                  </button>
                  <div className="grid grid-cols-6 gap-1 p-1">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="text-xl rounded-md hover:bg-muted p-1"
                        onClick={() => insertEmoji(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {menuSection === "langs" && showLangs && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 text-left"
                    onClick={() => setMenuSection("root")}
                  >
                    ← Voltar
                  </button>
                  {TRANSLATE_LANGS.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      className={`flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-muted text-left ${
                        preferredLanguage === lang.code ? "text-primary font-medium" : ""
                      }`}
                      onClick={() => {
                        onLanguageChange?.(lang.code)
                        setMenuOpen(false)
                      }}
                    >
                      {lang.label}
                      {preferredLanguage === lang.code && <Check className="h-3.5 w-3.5 ml-auto" />}
                    </button>
                  ))}
                </div>
              )}
            </PopoverContent>
          </Popover>

          <div className="flex-1 min-w-0">
            <Input
              value={message}
              onChange={handleMessageChange}
              placeholder={placeholder}
              className="rounded-full bg-muted/50 border-0 focus-visible:ring-1 min-w-0 w-full"
              disabled={disabled || sending}
            />
          </div>

          {/* Botão dinâmico: enviar com conteúdo, gravar áudio sem */}
          {sending ? (
            <Button
              type="button"
              disabled
              size="sm"
              className="rounded-full h-9 w-9 p-0 shrink-0"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
            </Button>
          ) : hasContent ? (
            <Button
              type="submit"
              disabled={disabled}
              size="sm"
              className="rounded-full h-9 w-9 p-0 shrink-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full h-9 w-9 p-0 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => setShowAudioRecorder(true)}
              disabled={disabled || !canRecord}
              title="Gravar mensagem de voz"
            >
              <Mic className="h-4 w-4" />
            </Button>
          )}
        </form>
      )}
    </div>
  )
}
