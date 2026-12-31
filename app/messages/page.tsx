"use client"

import React, { Suspense, useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Navbar } from "@/components/navbar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Loader2, MessageCircle, Plus, ArrowLeft, Search, Users, Phone, Lock } from "lucide-react"
import { CallManager } from "@/components/call/call-manager"
import { CallHistory } from "@/components/messages/CallHistory"
import { CreateGroupModal } from "@/components/groups/CreateGroupModal"
import { GroupInfoModal } from "@/components/groups/GroupInfoModal"
import { ConversationList } from "@/components/messages/ConversationList"
import { ChatWindow } from "@/components/messages/ChatWindow"
import { MessageInput } from "@/components/messages/MessageInput"
import { SchoolTabs } from "@/components/school/SchoolTabs"
import { SchoolNotesTab } from "@/components/school/SchoolNotesTab"
import { SchoolNoticesTab } from "@/components/school/SchoolNoticesTab"
import { SchoolWorksheetsTab } from "@/components/school/SchoolWorksheetsTab"
import { SchoolTestsTab } from "@/components/school/SchoolTestsTab"
import { SchoolRolesPanel } from "@/components/school/SchoolRolesPanel"
import type { SchoolGroup, SchoolTab } from "@/components/school/types"
import { useSocket } from "@/hooks/use-socket"
import { useMessages } from "@/hooks/use-messages"
import { User, Message } from "@/types/message"
import { E2EESetupDialog } from "@/components/e2ee/E2EESetupDialog"
import { getContactKeys, getE2EEState, getOwnPublicKey } from "@/lib/e2ee/setup"
import {
  computeContactFingerprint,
  getPinnedFingerprint,
  hasSeenNotice,
  markNoticeSeen,
  pinFingerprint,
} from "@/lib/e2ee/fingerprint"
import { decryptTextMessage, encodeTextPayload, encryptTextMessage, translateOnClient } from "@/lib/e2ee/text"
import { getRecipientPublicKey } from "@/lib/audio-e2ee"

function MessagesPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const [currentUserId, setCurrentUserId] = useState("")
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [userSearchTerm, setUserSearchTerm] = useState("")
  const [searchUsers, setSearchUsers] = useState<User[]>([])
  const [searchingUsers, setSearchingUsers] = useState(false)
  const [showNewChatDialog, setShowNewChatDialog] = useState(false)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [activeTab, setActiveTab] = useState<"conversas" | "chamadas">("conversas")
  const [isUserScrolling, setIsUserScrolling] = useState(false)
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true)
  const [replyingTo, setReplyingTo] = useState<any>(null)
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map())
  const [currentUserVerified, setCurrentUserVerified] = useState(false)
  const [currentUserLanguage, setCurrentUserLanguage] = useState("")
  const [tinaMessages, setTinaMessages] = useState<Message[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("tina_messages")
        if (saved) return JSON.parse(saved)
      } catch {}
    }
    return []
  })
  const [tinaLoading, setTinaLoading] = useState(false)
  const [systemMessages, setSystemMessages] = useState<Message[]>([])
  const [e2eeReady, setE2eeReady] = useState(false)
  const [showE2EESetup, setShowE2EESetup] = useState(false)
  const [securityNotice, setSecurityNotice] = useState<{
    kind: "changed" | "activated"
    contactId: string
    contactName: string
    code: string
    hash: string
  } | null>(null)
  const [showSecurityCode, setShowSecurityCode] = useState(false)

  // Edição escolar: abas dentro do grupo-turma
  const [schoolGroup, setSchoolGroup] = useState<SchoolGroup | null>(null)
  const [schoolTab, setSchoolTab] = useState<SchoolTab>("chat")
  const [showRoles, setShowRoles] = useState(false)
  const [deepItem, setDeepItem] = useState<{ tab: SchoolTab; item: string } | null>(null)
  const [pendingDeepLink, setPendingDeepLink] = useState<{ group: string; tab: SchoolTab; item?: string } | null>(null)

  // Persist Tina messages to localStorage
  useEffect(() => {
    if (tinaMessages.length > 0) {
      try {
        localStorage.setItem("tina_messages", JSON.stringify(tinaMessages))
      } catch {}
    }
  }, [tinaMessages])

  const TINA_ID = "tina-ia"
  const TINA_SENDER = { _id: TINA_ID, name: "Tina IA", avatar: "/tina.png" }
  const SYSTEM_ID = "socializenow-system"
  const SYSTEM_SENDER = { _id: SYSTEM_ID, name: "SocializeNow", avatar: "/logo.png" }
  const SOCKET_URL = "https://translate.mozhost.shop"

  const isTinaChat = selectedConversation === TINA_ID
  const isSystemChat = selectedConversation === SYSTEM_ID

  // Refs to avoid stale closures in socket callbacks
  const currentUserLanguageRef = React.useRef(currentUserLanguage)
  const selectedConversationRef = React.useRef(selectedConversation)
  const currentUserIdRef = React.useRef(currentUserId)
  React.useEffect(() => { currentUserLanguageRef.current = currentUserLanguage }, [currentUserLanguage])
  React.useEffect(() => { selectedConversationRef.current = selectedConversation }, [selectedConversation])
  React.useEffect(() => { currentUserIdRef.current = currentUserId }, [currentUserId])

  const {
    conversations,
    messages,
    loading,
    fetchConversations,
    fetchMessages,
    sendMessage,
    startNewConversation,
    addMessage,
    setMessages,
    markConversationRead,
    toggleReaction,
    updateMessageReactions
  } = useMessages()

  // Refs to avoid stale closures in socket callbacks
  const messagesRef = React.useRef(messages)
  React.useEffect(() => { messagesRef.current = messages }, [messages])

  const translateMessages = async (msgs: Message[], targetLang: string) => {
    if (!targetLang) return msgs
    
    const translated = await Promise.all(
      msgs.map(async (msg) => {
        if (!msg.content || msg.sender._id === currentUserId || msg.translatedContent) return msg
        try {
          const response = await fetch(SOCKET_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: msg.content, target: targetLang })
          })
          if (response.ok) {
            const data = await response.json()
            if (data.translatedText && data.translatedText !== msg.content) {
              return {
                ...msg,
                translatedContent: data.translatedText,
                originalLanguage: data.detectedLanguage?.language || "??"
              }
            }
          }
        } catch (err) {
          // Translation failed, just show original
        }
        return msg
      })
    )
    return translated
  }

  const { isConnected, joinConversation, leaveConversation, startTyping, stopTyping, markRead, sendReaction } = useSocket({
    userId: currentUserId,
    onReconnect: () => {
      // Quem mandou mensagem enquanto estávamos fora não veio pelo socket
      const convId = selectedConversationRef.current
      if (convId) {
        fetchMessages(convId)
      }
      fetchConversations()
    },
    onNewMessage: (newMessage) => {
      if (newMessage.conversationId === selectedConversationRef.current) {
        const lang = currentUserLanguageRef.current
        const myId = currentUserIdRef.current
        if (lang && newMessage.sender?._id !== myId && newMessage.content) {
          fetch(SOCKET_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: newMessage.content, target: lang })
          })
            .then(res => res.json())
            .then(data => {
              if (data.translatedText && data.translatedText !== newMessage.content) {
                addMessage({
                  ...newMessage,
                  translatedContent: data.translatedText,
                  originalLanguage: data.detectedLanguage?.language || "??"
                })
              } else {
                addMessage(newMessage)
              }
            })
            .catch(() => addMessage(newMessage))
        } else {
          addMessage(newMessage)
        }
      }
      fetchConversations()
    },
    onUserStatusChanged: ({ userId, isOnline, lastSeen }) => {
      fetchConversations()
    },
    onUserTyping: ({ userId, conversationId }) => {
      if (conversationId === selectedConversationRef.current) {
        setTypingUsers(prev => {
          const next = new Map(prev)
          // Find user name from conversation participants
          const conv = conversations.find(c => c._id === conversationId)
          const user = conv?.participants.find(p => p._id === userId)
          next.set(userId, user?.name || "Alguém")
          return next
        })
      }
    },
    onUserStopTyping: ({ userId, conversationId }) => {
      if (conversationId === selectedConversationRef.current) {
        setTypingUsers(prev => {
          const next = new Map(prev)
          next.delete(userId)
          return next
        })
      }
    },
    onNewGroup: ({ groupId, conversationId }) => {
      fetchConversations()
    },
    onAddedToGroup: ({ groupId, groupName }) => {
      fetchConversations()
    },
    onMessagesRead: ({ conversationId: convId, userId }) => {
      if (convId === selectedConversationRef.current) {
        setMessages(prev => prev.map(msg => 
          msg.sender._id === currentUserIdRef.current ? { ...msg, read: true, readAt: new Date().toISOString() } : msg
        ))
      }
    },
    onReactionUpdated: ({ conversationId: convId, messageId, emoji, userId, action }) => {
      if (convId === selectedConversationRef.current) {
        setMessages(prev => prev.map(msg => {
          if (msg._id !== messageId) return msg
          let reactions = [...(msg.reactions || [])]
          if (action === 'remove') {
            reactions = reactions.filter(r => !(r.userId === userId && r.emoji === emoji))
          } else {
            reactions = reactions.filter(r => r.userId !== userId)
            reactions.push({ userId, emoji, createdAt: new Date().toISOString() })
          }
          return { ...msg, reactions }
        }))
      }
    },
  })

  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.push("/login")
      return
    }

    try {
      const payload = JSON.parse(atob(token.split(".")[1]))
      setCurrentUserId(payload.userId)
    } catch (error) {
      console.error("Error decoding token:", error)
    }

    fetchConversations()

    const conversationId = searchParams.get("conversation")
    if (conversationId) {
      setSelectedConversation(conversationId)
      fetchMessages(conversationId)
    }

    // Deep-link de notificação escolar: ?group=<groupId>&schoolTab=notes&item=<id>
    const deepGroup = searchParams.get("group")
    if (deepGroup) {
      const rawTab = searchParams.get("schoolTab")
      const tab: SchoolTab =
        rawTab === "notes" || rawTab === "worksheets" || rawTab === "tests" ? rawTab : "chat"
      setPendingDeepLink({ group: deepGroup, tab, item: searchParams.get("item") || undefined })
    }
  }, [router, searchParams])

  // Fetch current user data for CallManager
  useEffect(() => {
    if (!currentUserId) return
    const fetchCurrentUser = async () => {
      try {
        const token = localStorage.getItem("token")
        // Fetch basic user data
        const response = await fetch("/api/me", {
          headers: { Authorization: `Bearer ${token}` }
        })
        if (response.ok) {
          const data = await response.json()
          setCurrentUser({ _id: data._id || currentUserId, name: data.name, username: data.username || "", avatar: data.avatar || "" })
          setCurrentUserVerified(data.isVerified || false)
          setCurrentUserLanguage(data.preferredLanguage || "")
        }
      } catch (error) {
        console.error("Error fetching current user:", error)
      }
    }
    fetchCurrentUser()
  }, [currentUserId])

  useEffect(() => {
    if (selectedConversation) {
      joinConversation(selectedConversation)
      return () => {
        leaveConversation(selectedConversation)
      }
    }
  }, [selectedConversation])

  // Fallback: com o socket desconectado nada chega em tempo real, então
  // re-sincroniza ao voltar para a aba em vez de exigir recarregar a página.
  useEffect(() => {
    if (isConnected) return

    const resync = () => {
      if (document.visibilityState !== "visible") return
      const convId = selectedConversationRef.current
      if (convId) {
        fetchMessages(convId)
      }
      fetchConversations()
    }

    document.addEventListener("visibilitychange", resync)
    window.addEventListener("focus", resync)
    return () => {
      document.removeEventListener("visibilitychange", resync)
      window.removeEventListener("focus", resync)
    }
  }, [isConnected, fetchMessages, fetchConversations])

  // Estado das conversas privadas neste aparelho
  useEffect(() => {
    if (!currentUserId) return
    getE2EEState().then((s) => setE2eeReady(s.ready)).catch(() => setE2eeReady(false))
  }, [currentUserId])

  // Decifrar localmente as mensagens 1:1 cifradas (histórico e tempo real)
  const decryptedIdsRef = React.useRef(new Set<string>())
  useEffect(() => {
    const pending = messages.filter(
      (m) => m.isEncrypted && m.encryptedContent && m.e2eeText && !decryptedIdsRef.current.has(m._id)
    )
    if (pending.length === 0) return
    pending.forEach((m) => decryptedIdsRef.current.add(m._id))
    Promise.all(
      pending.map(async (m) => {
        try {
          const payload = await decryptTextMessage({
            ciphertext: m.encryptedContent!,
            keyForRecipient: m.e2eeText!.keyForRecipient,
            keyForSender: m.e2eeText!.keyForSender,
            senderId: m.sender._id,
          })
          return { ...m, content: payload.t, originalContent: payload.o }
        } catch {
          return { ...m, content: "🔒 Mensagem cifrada (sem chave neste aparelho)", originalContent: "" }
        }
      })
    ).then((decrypted) => {
      setMessages((prev) => prev.map((m) => decrypted.find((d) => d._id === m._id) || m))
    })
  }, [messages, setMessages])

  const translatingRef = React.useRef(false)
  useEffect(() => {
    if (!currentUserLanguage || messages.length === 0 || translatingRef.current) return
    
    const needsTranslation = messages.some(
      msg => msg.sender._id !== currentUserId && msg.content && !msg.translatedContent
    )
    
    if (needsTranslation) {
      translatingRef.current = true
      translateMessages(messages, currentUserLanguage).then(translated => {
        setMessages(translated)
        translatingRef.current = false
      })
    }
  }, [messages.length, currentUserLanguage])

  const handleReaction = async (messageId: string, emoji: string) => {
    if (!selectedConversation) return
    const result = await toggleReaction(selectedConversation, messageId, emoji)
    if (result) {
      updateMessageReactions(messageId, result.reactions)
      sendReaction(selectedConversation, messageId, emoji, currentUserId, result.action)
    }
  }

  const handleSelectConversation = async (conversationId: string) => {
    setTypingUsers(new Map())
    setSelectedConversation(conversationId)
    setSchoolTab("chat")
    setDeepItem(null)
    if (conversationId === TINA_ID) {
      // Load welcome message if no messages yet
      if (tinaMessages.length === 0) {
        setTinaMessages([{
          _id: "tina-welcome",
          content: "Olá! 👋 Sou a **Tina**, a inteligência artificial da SocializeNow.\n\nPosso te ajudar com dúvidas, ideias, conversas e muito mais. É só me perguntar! 🤖✨",
          sender: TINA_SENDER,
          createdAt: new Date().toISOString(),
          read: true,
        }])
      }
      return
    }
    if (conversationId === SYSTEM_ID) {
      try {
        const token = localStorage.getItem("token")
        const response = await fetch("/api/messages/system", {
          headers: { Authorization: `Bearer ${token}` }
        })
        if (response.ok) {
          const data = await response.json()
          setSystemMessages(data.messages)
        }
      } catch {}
      return
    }
    await fetchMessages(conversationId)
    await markConversationRead(conversationId)
    markRead(conversationId, currentUserId)
    await fetchConversations()
  }

  const handleSendMessage = async (content: string, image?: File, targetLang?: string) => {
    if (!selectedConversation) return false
    if (isSystemChat) return false

    // Tina chat
    if (isTinaChat) {
      const userMsg: Message = {
        _id: `user-${Date.now()}`,
        content,
        sender: { _id: currentUserId, name: currentUser?.name || "Você", avatar: currentUser?.avatar || "" },
        createdAt: new Date().toISOString(),
        read: true,
      }
      setTinaMessages(prev => [...prev, userMsg])
      setTinaLoading(true)

      try {
        const token = localStorage.getItem("token")
        const response = await fetch("/api/tina/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ message: content })
        })

        const data = await response.json()
        const tinaReply: Message = {
          _id: `tina-${Date.now()}`,
          content: data.response || data.error || "Desculpe, não consegui processar sua mensagem.",
          sender: TINA_SENDER,
          createdAt: new Date().toISOString(),
          read: true,
        }
        setTinaMessages(prev => [...prev, tinaReply])
      } catch {
        setTinaMessages(prev => [...prev, {
          _id: `tina-err-${Date.now()}`,
          content: "Ops! Estou temporariamente indisponível. Tente novamente em alguns segundos. 😅",
          sender: TINA_SENDER,
          createdAt: new Date().toISOString(),
          read: true,
        }])
      } finally {
        setTinaLoading(false)
      }
      return true
    }
    
    // Conversa 1:1 cifrada: traduz neste aparelho e cifra antes de enviar.
    // Só quando os dois lados têm chaves; caso contrário segue o fluxo normal.
    const convForSend = conversations.find((c) => c._id === selectedConversation)
    if (!image && content.trim() && convForSend && convForSend.type !== "group") {
      const other = convForSend.participants.find((p) => p._id !== currentUserId)
      if (other) {
        // Opt-in: só cifra quem já ativou as conversas privadas neste
        // aparelho; os restantes continuam no fluxo normal.
        const state = await getE2EEState().catch(() => null)
        if (!state?.ready) {
          // segue para o envio normal abaixo
        } else {
        const [recipientPub, ownPub] = await Promise.all([
          getRecipientPublicKey(other._id),
          getOwnPublicKey(),
        ])
        if (recipientPub && ownPub) {
          try {
            const lang = other.preferredLanguage
            const translated =
              lang && lang !== "auto" ? await translateOnClient(content, lang) : content
            const envelope = await encryptTextMessage(
              encodeTextPayload(content, translated),
              selectedConversation,
              other._id,
              recipientPub,
              ownPub
            )
            const sentEncrypted = await sendMessage(
              selectedConversation,
              "",
              undefined,
              replyingTo?._id,
              undefined,
              envelope
            )
            if (sentEncrypted) {
              addMessage(sentEncrypted)
              setReplyingTo(null)
              await fetchConversations()
            }
            return Boolean(sentEncrypted)
          } catch (err) {
            console.error("Falha ao cifrar a mensagem, a enviar sem cifragem:", err)
          }
        }
        }
      }
    }

    const sent = await sendMessage(selectedConversation, content, image, replyingTo?._id, targetLang || currentUserLanguage || undefined)
    if (sent) {
      // Balão imediato para quem enviou: não espera o eco do socket.
      // O _id já é o real, então o addMessage deduplica quando o eco chegar.
      addMessage(sent)
      setReplyingTo(null)
      await fetchConversations()

      if (selectedConv?.type === "group" && /@tina/i.test(content)) {
        handleTinaMention(content, selectedConversation)
      }
    }
    return Boolean(sent)
  }

  // Denúncia de conversa 1:1: as últimas 10 mensagens (já decifradas
  // neste aparelho) são partilhadas voluntariamente com a moderação.
  const handleReportConversation = async () => {
    if (!selectedConversation || isGroupChat) return
    const accepted = window.confirm(
      "Denunciar esta conversa?\n\nAs últimas 10 mensagens serão partilhadas com a equipa da SocializeNow para análise. Nada mais será partilhado."
    )
    if (!accepted) return
    const reason = window.prompt("Motivo da denúncia (ex.: assédio, spam, ameaças):")?.trim()
    if (!reason) return

    try {
      const token = localStorage.getItem("token")
      const snapshot = messages.slice(-10).map((m) => ({
        messageId: m._id,
        senderId: m.sender._id,
        payload: m.isEncrypted
          ? encodeTextPayload(m.originalContent || m.content || "", m.content || "")
          : undefined,
        content: m.originalContent || m.content || "",
        createdAt: m.createdAt,
        signature: m.signature,
      }))
      const res = await fetch(`/api/messages/${selectedConversation}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason, messages: snapshot }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        window.alert(data?.message || "Denúncia enviada.")
      } else {
        window.alert(data?.error || "Não foi possível enviar a denúncia.")
      }
    } catch {
      window.alert("Erro de conexão ao denunciar.")
    }
  }

  const handleTinaMention = async (content: string, conversationId: string) => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch("/api/tina/group", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: content, conversationId, senderName: currentUser?.name })
      })
      const data = await response.json()
      if (data.message) {
        // O servidor já guardou e emitiu a resposta como Tina; o
        // addMessage deduplica o eco do socket pelo _id.
        addMessage(data.message)
        await fetchConversations()
      } else if (data.response) {
        // Fallback: se o servidor não conseguiu guardar, mostra na mesma a
        // resposta como Tina (só neste cliente).
        addMessage({
          _id: `tina-grp-${Date.now()}`,
          content: data.response,
          isTina: true,
          sender: TINA_SENDER,
          conversationId,
          createdAt: new Date().toISOString(),
          read: true,
        })
        await fetchConversations()
      }
    } catch (err) {
      console.error("Tina mention error:", err)
    }
  }

  const fetchFollowingSuggestions = async () => {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/following?limit=20`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (response.ok) {
        const data = await response.json()
        return (data.following || []).map((f: any) => ({
          _id: f._id,
          name: f.name,
          username: f.username || "",
          avatar: f.avatar || ""
        }))
      }
    } catch (error) {
      console.error("Erro ao buscar seguindo")
    }
    return []
  }

  const searchUsersForChat = async (query: string) => {
    if (!query.trim()) {
      // Quando não há texto, mostrar quem o usuário segue
      setSearchingUsers(true)
      const suggestions = await fetchFollowingSuggestions()
      setSearchUsers(suggestions)
      setSearchingUsers(false)
      return
    }

    setSearchingUsers(true)
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`/api/search/users?q=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (response.ok) {
        const data = await response.json()
        setSearchUsers(data.users)
      }
    } catch (error) {
      console.error("Erro ao buscar usuários")
    } finally {
      setSearchingUsers(false)
    }
  }

  const handleStartNewConversation = async (userId: string) => {
    const conversationId = await startNewConversation(userId)
    if (conversationId) {
      setSelectedConversation(conversationId)
      await fetchMessages(conversationId)
      await fetchConversations()
      setShowNewChatDialog(false)
      setUserSearchTerm("")
      setSearchUsers([])
    }
  }

  const handleGroupCreated = async (groupId: string, conversationId: string) => {
    await fetchConversations()
    setSelectedConversation(conversationId)
    await fetchMessages(conversationId)
  }

  const handleAudioSent = async (audioUrl: string) => {
    if (!selectedConversation) return

    // A mensagem já foi salva no banco pela rota /api/audio-upload e o relay
    // do socket entrega o `new_message` com o id real — se adicionássemos aqui
    // com um id temporário, o balão apareceria DUPLICADO.
    await fetchConversations()

    // Segurança: se o eco do socket não chegar (socket fora do ar), busca do
    // banco para o remetente ver o próprio balão imediatamente.
    setTimeout(() => {
      const convId = selectedConversationRef.current
      const exists = messagesRef.current.some((m) => m.audioUrl === audioUrl)
      if (!exists && convId) {
        fetchMessages(convId)
      }
    }, 1200)
  }

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    const isAtBottom = Math.abs(scrollHeight - scrollTop - clientHeight) < 50

    if (!isAtBottom && shouldAutoScroll) {
      setIsUserScrolling(true)
      setShouldAutoScroll(false)
    } else if (isAtBottom && !shouldAutoScroll) {
      setIsUserScrolling(false)
      setShouldAutoScroll(true)
    }
  }

  const handleScrollToBottom = () => {
    setShouldAutoScroll(true)
    setIsUserScrolling(false)
  }

  const getInitials = (name: string) => {
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
  }

  const handleBackToList = () => {
    setSelectedConversation(null)
    setSchoolGroup(null)
    setSchoolTab("chat")
    setDeepItem(null)
  }

  const tinaConversation = isTinaChat ? {
    _id: TINA_ID,
    type: "direct" as const,
    participants: [
      { _id: currentUserId, name: currentUser?.name || "", avatar: currentUser?.avatar || "" },
      { _id: TINA_ID, name: "Tina IA", avatar: "/tina.png", isOnline: true }
    ],
    lastMessage: { content: "", createdAt: new Date().toISOString(), sender: TINA_ID },
    unreadCount: 0
  } : null

  const systemConversation = isSystemChat ? {
    _id: SYSTEM_ID,
    type: "direct" as const,
    participants: [
      { _id: currentUserId, name: currentUser?.name || "", avatar: currentUser?.avatar || "" },
      { _id: SYSTEM_ID, name: "SocializeNow", avatar: "/logo.png", isOnline: true }
    ],
    lastMessage: { content: "", createdAt: new Date().toISOString(), sender: SYSTEM_ID },
    unreadCount: 0
  } : null

  const selectedConv = isTinaChat ? tinaConversation : isSystemChat ? systemConversation : conversations.find(c => c._id === selectedConversation)
  const isGroupChat = !isTinaChat && selectedConv?.type === 'group'

  // Código de segurança (TOFU): fixa a impressão digital das chaves do
  // contacto neste aparelho; se o contacto trocar de chaves (novo
  // telemóvel, reinstalação, perda do PIN), avisa nesta conversa.
  useEffect(() => {
    setSecurityNotice(null)
    if (!selectedConversation || !currentUserId || isGroupChat || isTinaChat || isSystemChat) return
    const other = selectedConv?.participants.find((p) => p._id !== currentUserId)
    if (!other) return
    let cancelled = false
    getContactKeys(other._id)
      .then(async (keys) => {
        if (!keys || cancelled) return
        const fp = await computeContactFingerprint(keys.publicKey, keys.signPublicKey || "")
        if (cancelled) return
        const pinned = getPinnedFingerprint(currentUserId, other._id)
        if (pinned === fp.hash) return
        if (hasSeenNotice(currentUserId, other._id, fp.hash)) {
          pinFingerprint(currentUserId, other._id, fp.hash)
          return
        }
        if (!pinned && !e2eeReady) {
          // Quem nunca ativou conversas privadas fixa em silêncio
          pinFingerprint(currentUserId, other._id, fp.hash)
          return
        }
        setSecurityNotice({
          kind: pinned ? "changed" : "activated",
          contactId: other._id,
          contactName: other.name || "este contacto",
          code: fp.code,
          hash: fp.hash,
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversation, currentUserId, isGroupChat, e2eeReady])

  const dismissSecurityNotice = () => {
    if (securityNotice && currentUserId) {
      pinFingerprint(currentUserId, securityNotice.contactId, securityNotice.hash)
      markNoticeSeen(currentUserId, securityNotice.contactId, securityNotice.hash)
    }
    setShowSecurityCode(false)
    setSecurityNotice(null)
  }

  // ---------- Edição escolar ----------
  const selectedGroupId: string | null =
    isGroupChat && (selectedConv as any)?.groupId ? String((selectedConv as any).groupId) : null

  const fetchSchoolGroup = async (gid: string) => {
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`/api/groups/${gid}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setSchoolGroup(data.group)
      }
    } catch (err) {
      console.error("Error fetching school group:", err)
    }
  }

  useEffect(() => {
    if (!selectedGroupId) {
      setSchoolGroup(null)
      return
    }
    fetchSchoolGroup(selectedGroupId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroupId])

  // Resolver deep-link escolar quando as conversas carregarem
  useEffect(() => {
    if (!pendingDeepLink || conversations.length === 0) return
    const conv = conversations.find((c) => String((c as any).groupId) === pendingDeepLink.group)
    if (conv) {
      handleSelectConversation(conv._id)
      setSchoolTab(pendingDeepLink.tab)
      if (pendingDeepLink.item) {
        setDeepItem({ tab: pendingDeepLink.tab, item: pendingDeepLink.item })
      }
    }
    setPendingDeepLink(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDeepLink, conversations])

  const schoolView = isGroupChat && !!schoolGroup?.school
  const mySchoolMember = schoolGroup?.members.find((m) => String(m.userId) === currentUserId)
  const mySchoolRole = mySchoolMember?.schoolRole
  // Cargos e remoções: só criador ou admin do grupo (papel escolar não basta)
  const canAssignSchoolRoles =
    String(schoolGroup?.createdBy) === currentUserId ||
    mySchoolMember?.role === "super_admin" ||
    mySchoolMember?.role === "admin"
  const myDisciplinas = mySchoolMember?.disciplinas
  // Grupo-escola: Avisos em vez de Apontamentos; chat só para coordenação/professores
  const isEscolaGroup = schoolGroup?.school?.kind === "escola"
  const shownSchoolTab: SchoolTab =
    isEscolaGroup && schoolTab === "notes" ? "notices" : schoolTab
  const canPublishNoticeUi =
    mySchoolMember?.role === "super_admin" ||
    mySchoolMember?.role === "admin" ||
    mySchoolRole === "coordenador"
  const canSendHere =
    !isEscolaGroup ||
    canPublishNoticeUi ||
    mySchoolRole === "professor"

  // Voz E2EE só em chat direto (grupos usam envio aberto)
  const directRecipientId =
    !isTinaChat && !isSystemChat && selectedConv?.type === "direct"
      ? selectedConv.participants.find((p) => p._id !== currentUserId)?._id
      : undefined

  const handleLanguageChange = async (lang: string) => {
    setCurrentUserLanguage(lang)
    try {
      const token = localStorage.getItem("token")
      await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: currentUser?.name, preferredLanguage: lang })
      })
    } catch {}
    if (lang && selectedConversation) {
      await fetchMessages(selectedConversation)
    }
  }

  const filteredConversations = conversations.filter((conversation) => {
    if (conversation.type === 'group') {
      const groupInfo = (conversation as any).groupInfo
      return groupInfo?.name?.toLowerCase().includes(searchTerm.toLowerCase())
    }
    const otherParticipant = conversation.participants.find((p) => p._id !== currentUserId)
    return otherParticipant?.name?.toLowerCase().includes(searchTerm.toLowerCase())
  })

  if (loading && conversations.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    )
  }

  return (
    <div className="bg-background overflow-hidden flex flex-col fixed inset-0 z-50" style={{ height: '100dvh' }}>
      {/* Navbar só no desktop */}
      <div className="hidden lg:block flex-shrink-0">
        <Navbar />
      </div>
      <div className="flex-1 min-h-0 min-w-0 w-full flex flex-col sm:container sm:mx-auto sm:px-4 sm:py-6 sm:max-w-6xl overflow-hidden">
        <div className="flex flex-1 min-h-0 min-w-0 w-full max-w-full overflow-hidden sm:rounded-xl sm:border border-border sm:shadow-sm">
          {/* Sidebar - Conversation List */}
          <div className={`w-full lg:w-[380px] lg:min-w-[380px] border-r border-border bg-card flex flex-col ${selectedConversation ? 'hidden lg:flex' : 'flex'}`}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Button variant="ghost" size="sm" className="lg:hidden h-8 w-8 p-0 rounded-full" onClick={() => router.back()}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <MessageCircle className="h-5 w-5 text-primary" />
                Mensagens
              </h2>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className={`h-9 w-9 p-0 rounded-full ${e2eeReady ? "text-emerald-500" : ""}`}
                  title={e2eeReady ? "Conversas privadas ativas neste aparelho" : "Ativar conversas privadas"}
                  onClick={() => setShowE2EESetup(true)}
                >
                  <Lock className="h-4 w-4" />
                </Button>
                <Dialog open={showCreateGroup} onOpenChange={setShowCreateGroup}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="ghost" className="h-9 w-9 p-0 rounded-full">
                      <Users className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                </Dialog>
                <Dialog open={showNewChatDialog} onOpenChange={(open) => {
                  setShowNewChatDialog(open)
                  if (open && searchUsers.length === 0) {
                    searchUsersForChat("")
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="ghost" className="h-9 w-9 p-0 rounded-full">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Nova Conversa</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <Input
                        placeholder="Buscar usuários..."
                        value={userSearchTerm}
                        onChange={(e) => {
                          setUserSearchTerm(e.target.value)
                          searchUsersForChat(e.target.value)
                        }}
                      />
                      <ScrollArea className="h-60">
                        <div className="space-y-1">
                          {searchUsers.map((user) => (
                            <div
                              key={user._id}
                              className="flex items-center gap-3 p-3 hover:bg-muted rounded-lg cursor-pointer transition-colors"
                              onClick={() => handleStartNewConversation(user._id)}
                            >
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={user.avatar} alt={user.name} />
                                <AvatarFallback className="bg-primary text-primary-foreground">
                                  {getInitials(user.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="font-medium text-foreground">{user.name}</p>
                                {user.username && <p className="text-sm text-muted-foreground">@{user.username}</p>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {/* Tabs: Conversas | Chamadas */}
            <div className="flex items-center gap-1 p-2 border-b border-border">
              <button
                onClick={() => setActiveTab("conversas")}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                  activeTab === "conversas" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                Conversas
              </button>
              <button
                onClick={() => setActiveTab("chamadas")}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                  activeTab === "chamadas" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Phone className="h-4 w-4" />
                Chamadas
              </button>
            </div>

            {activeTab === "chamadas" ? (
              <CallHistory onSelectUser={(userId) => handleStartNewConversation(userId)} />
            ) : (
              <>
                {/* Search */}
                <div className="p-3 border-b border-border">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Pesquisar conversas..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 bg-muted/50 border-0 focus-visible:ring-1"
                    />
                  </div>
                </div>

                {/* Conversations */}
                <ConversationList
                  conversations={filteredConversations}
                  selectedConversation={selectedConversation}
                  currentUserId={currentUserId}
                  onSelectConversation={handleSelectConversation}
                  tinaLastMessage={tinaMessages.length > 0 ? tinaMessages[tinaMessages.length - 1].content : undefined}
                  systemLastMessage={systemMessages.length > 0 ? systemMessages[0].content : undefined}
                />
              </>
            )}
          </div>

          {/* Main - Chat Window */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 w-full max-w-full bg-background ${!selectedConversation ? 'hidden lg:flex' : 'flex'}`}>
            {schoolView && schoolGroup && (
              <SchoolTabs
                group={schoolGroup}
                active={shownSchoolTab}
                onChange={setSchoolTab}
                onBack={handleBackToList}
                onInfo={isGroupChat ? () => setShowGroupInfo(true) : undefined}
                canAssignRoles={canAssignSchoolRoles}
                onOpenRoles={() => setShowRoles(true)}
              />
            )}
            {schoolView && schoolGroup && shownSchoolTab !== "chat" ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {shownSchoolTab === "notices" && (
                  <SchoolNoticesTab
                    group={schoolGroup}
                    currentUserId={currentUserId}
                    canPublish={canPublishNoticeUi}
                  />
                )}
                {shownSchoolTab === "notes" && (
                  <SchoolNotesTab
                    group={schoolGroup}
                    currentUserId={currentUserId}
                    myRole={mySchoolRole}
                    currentUserName={currentUser?.name}
                    initialNoteId={deepItem?.tab === "notes" ? deepItem.item : null}
                    onConsumeInitial={() => setDeepItem(null)}
                  />
                )}
                {shownSchoolTab === "worksheets" && (
                  <SchoolWorksheetsTab
                    group={schoolGroup}
                    currentUserId={currentUserId}
                    myRole={mySchoolRole}
                    myDisciplinas={myDisciplinas}
                  />
                )}
                {shownSchoolTab === "tests" && (
                  <SchoolTestsTab
                    group={schoolGroup}
                    currentUserId={currentUserId}
                    myRole={mySchoolRole}
                    myDisciplinas={myDisciplinas}
                    onOpenNote={(noteId) => {
                      setDeepItem({ tab: "notes", item: noteId })
                      setSchoolTab("notes")
                    }}
                    initialTestId={deepItem?.tab === "tests" ? deepItem.item : null}
                    onConsumeInitial={() => setDeepItem(null)}
                  />
                )}
              </div>
            ) : (
              <>
            <ChatWindow
              hideHeader={!!schoolView}
              conversation={selectedConv || null}
              messages={isTinaChat ? tinaMessages : isSystemChat ? systemMessages : messages}
              currentUserId={currentUserId}
              onCall={isTinaChat ? undefined : (type) => {
                const otherParticipant = selectedConv?.participants.find(p => p._id !== currentUserId)
                if (otherParticipant && typeof window !== 'undefined' && (window as any).startCall) {
                  (window as any).startCall(otherParticipant._id, otherParticipant.name, type)
                }
              }}
              onInfo={isGroupChat ? () => setShowGroupInfo(true) : undefined}
              onReportConversation={!isGroupChat && !isTinaChat && !isSystemChat ? handleReportConversation : undefined}
              securityNoticeText={
                securityNotice
                  ? securityNotice.kind === "changed"
                    ? `🔒 O código de segurança de ${securityNotice.contactName} mudou. Isto acontece normalmente quando ${securityNotice.contactName} muda de telemóvel ou reinstala a SocializeNow. Toca para verificar.`
                    : `🔒 As mensagens nesta conversa são cifradas ponta-a-ponta. Toca para ver o código de segurança.`
                  : null
              }
              onSecurityNoticeTap={() => setShowSecurityCode(true)}
              onBack={handleBackToList}
              isUserScrolling={isUserScrolling}
              shouldAutoScroll={shouldAutoScroll}
              onScroll={handleScroll}
              onScrollToBottom={handleScrollToBottom}
              onReplyMessage={isTinaChat ? undefined : (msg) => setReplyingTo(msg)}
              typingUsers={tinaLoading ? ["Tina IA"] : Array.from(typingUsers.values())}
              onReaction={isTinaChat ? undefined : handleReaction}
              isVerifiedUser={true}
              preferredLanguage={currentUserLanguage}
              onLanguageChange={handleLanguageChange}
            />
            {selectedConversation && !isSystemChat && (
              <MessageInput
                onSendMessage={handleSendMessage}
		preferredLanguage={currentUserLanguage}
                isSchoolGroup={!!schoolView}
                onLanguageChange={handleLanguageChange}
                directRecipientId={directRecipientId}
                disabled={tinaLoading || (schoolView && isGroupChat && !canSendHere)}
                placeholder={
                  isTinaChat
                    ? "Pergunte algo à Tina..."
                    : schoolView && isGroupChat && !canSendHere
                      ? "Apenas coordenação e professores podem escrever aqui"
                      : "Digite sua mensagem..."
                }
                replyingTo={isTinaChat ? null : replyingTo}
                onCancelReply={() => setReplyingTo(null)}
                conversationId={isTinaChat ? undefined : selectedConversation}
                onAudioSent={isTinaChat ? undefined : handleAudioSent}
                onTypingStart={isTinaChat ? undefined : () => startTyping(selectedConversation)}
                onTypingStop={isTinaChat ? undefined : () => stopTyping(selectedConversation)}
              />
            )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Código de segurança do contacto */}
      <Dialog open={showSecurityCode && Boolean(securityNotice)} onOpenChange={(o) => !o && setShowSecurityCode(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {securityNotice?.kind === "changed" ? "Código de segurança mudou" : "Conversa cifrada"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {securityNotice?.kind === "changed"
                ? `O código de segurança de ${securityNotice.contactName} mudou. Normalmente acontece quando ${securityNotice.contactName} muda de telemóvel ou reinstala a SocializeNow. Se não esperavas isto, confirma o código abaixo com ${securityNotice.contactName} por outro meio (chamada, pessoalmente).`
                : `As mensagens e chamadas nesta conversa são cifradas ponta-a-ponta. Para confirmar que ninguém está no meio, compara este código com o que aparece no telemóvel de ${securityNotice?.contactName}.`}
            </p>
            <div className="rounded-xl bg-muted p-3 text-center font-mono text-sm leading-relaxed tracking-wide">
              {securityNotice?.code}
            </div>
            <p className="text-xs text-muted-foreground">
              Se os códigos forem iguais nos dois telemóveis, a conversa está protegida.
            </p>
            <Button className="w-full" onClick={dismissSecurityNotice}>
              Entendi
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modals */}
      <E2EESetupDialog
        open={showE2EESetup}
        onClose={() => setShowE2EESetup(false)}
        onReady={() => {
          setE2eeReady(true)
          decryptedIdsRef.current.clear()
          if (selectedConversation) fetchMessages(selectedConversation)
        }}
      />
      <CreateGroupModal
        open={showCreateGroup}
        onOpenChange={setShowCreateGroup}
        onGroupCreated={handleGroupCreated}
      />

      {isGroupChat && selectedConversation && (
        <GroupInfoModal
          open={showGroupInfo}
          onOpenChange={setShowGroupInfo}
          groupId={(selectedConv as any)?.groupId}
          currentUserId={currentUserId}
        />
      )}

      {schoolView && schoolGroup && selectedGroupId && (
        <SchoolRolesPanel
          open={showRoles}
          onOpenChange={setShowRoles}
          group={schoolGroup}
          currentUserId={currentUserId}
          canManage={canAssignSchoolRoles}
          onChanged={() => fetchSchoolGroup(selectedGroupId)}
        />
      )}

      {currentUserId && currentUser && (
        <CallManager currentUserId={currentUserId} currentUserName={currentUser.name} />
      )}
    </div>
  )
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background">
          <div className="flex items-center justify-center h-96">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </div>
      }
    >
      <MessagesPageContent />
    </Suspense>
  )
}
