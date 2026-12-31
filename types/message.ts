// types/message.ts

export interface User {
  _id: string
  name: string
  username: string
  avatar: string
  lastSeen?: string
  isOnline?: boolean
  isVerified?: boolean
  preferredLanguage?: string
}

export interface AudioE2EEMetadata {
  iv: string
  keyForRecipient: string
  keyForSender: string
  recipientId: string
  mime: string
}

export interface Message {
  _id: string
  content: string
  originalContent?: string
  isEncrypted?: boolean
  encryptedContent?: string
  e2eeText?: {
    keyForRecipient: string
    keyForSender: string
    recipientId: string
  }
  signature?: string
  image?: string
  audioUrl?: string
  audioE2EE?: AudioE2EEMetadata
  duration?: number
  type?: 'text' | 'image' | 'audio'
  sender: {
    _id: string
    name: string
    avatar: string
  }
  receiver?: {
    _id: string
    name: string
    avatar: string
  }
  conversationId?: string
  groupId?: string
  /** Resposta da Tina em grupo: `sender` guarda quem mencionou, mas a bolha aparece como Tina IA. */
  isTina?: boolean
  replyTo?: {
    _id: string
    content: string
    isTina?: boolean
    sender: {
      _id: string
      name: string
    }
  }
  reactions?: { userId: string; emoji: string; createdAt: string }[]
  translatedContent?: string
  originalLanguage?: string
  readAt?: string
  createdAt: string
  read: boolean
  readBy?: string[] // Para mensagens de grupo
}

export interface Conversation {
  _id: string
  type: 'direct' | 'group'
  participants: Array<{
    _id: string
    name: string
    avatar: string
    lastSeen?: string
    isOnline?: boolean
    isVerified?: boolean
    preferredLanguage?: string
  }>
  lastMessage: {
    content: string
    createdAt: string
    sender: string
  }
  unreadCount: number
}

// Novos tipos para grupos
export interface GroupMember {
  userId: string
  role: 'admin' | 'member'
  joinedAt: Date
}

export interface Group {
  _id: string
  name: string
  description?: string
  avatar?: string
  createdBy: string
  members: GroupMember[]
  admins: string[]
  createdAt: Date
  updatedAt: Date
}

export interface GroupConversation extends Conversation {
  type: 'group'
  groupInfo: {
    name: string
    description?: string
    avatar?: string
    admins: string[]
    memberCount: number
  }
}
