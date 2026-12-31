// models/Post.ts - Documento de post (coleção "posts")
// Os posts são guardados como documentos MongoDB diretos (sem Mongoose);
// esta interface documenta o formato. Campos de moderação são opcionais
// para manter compatibilidade com posts antigos (sem moderationStatus),
// que devem continuar visíveis no feed.

import type { ModerationStatus } from "@/lib/moderation/moderatePost"

export interface PostDocument {
  _id?: string
  authorId: string
  content: string
  image?: string
  imageUrl?: string
  createdAt: Date
  likes: number
  commentsCount?: number
  sharesCount?: number
  sharedPostId?: string
  hiddenForUserIds?: string[]

  // Moderação automática (lib/moderation/moderatePost.ts)
  // Ausente em posts antigos = tratado como "approved" nas queries.
  linkPreview?: {
    url: string
    hostname: string
    title: string
    description: string
    image: string | null
  }

  moderationStatus?: ModerationStatus // default lógico: 'approved'
  moderationReason?: string
  moderationCategory?: string
  moderationRiskScore?: number
  moderatedAt?: Date
}

export type { ModerationStatus }
