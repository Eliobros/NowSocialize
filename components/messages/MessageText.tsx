"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
// @ts-ignore - módulo JS partilhado com o teste em tests/message-links.test.mjs
import { parseMessageSegments } from "@/lib/message-links.mjs"

interface PostPreview {
  _id: string
  content?: string
  image?: string
  author: { _id: string; name: string; avatar?: string }
}

function getInitials(name: string) {
  return (name || "?")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

function InternalPostCard({ postId }: { postId: string }) {
  const router = useRouter()
  const [post, setPost] = useState<PostPreview | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const token = localStorage.getItem("token")
    fetch(`/api/posts/${postId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("post"))))
      .then((data) => {
        if (!cancelled) setPost(data.post)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [postId])

  if (failed) {
    return (
      <a
        href={`/post/${postId}`}
        className="underline break-all font-medium"
        onClick={(e) => e.stopPropagation()}
      >
        Ver post
      </a>
    )
  }

  return (
    <div
      role="link"
      aria-label="Abrir post"
      onClick={(e) => {
        e.stopPropagation()
        router.push("/post/" + postId)
      }}
      className="cursor-pointer rounded-2xl border border-gray-200 bg-white text-gray-900 overflow-hidden w-full max-w-[260px] shadow-sm hover:bg-gray-50 transition mt-1"
    >
      {post?.image && <img src={post.image} alt="" className="h-28 w-full object-cover" />}
      <div className="p-3">
        {post ? (
          <>
            <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6 shrink-0 rounded-full border border-gray-200">
                {post.author.avatar ? (
                  <AvatarImage src={post.author.avatar} alt={post.author.name} className="object-cover" />
                ) : null}
                <AvatarFallback className="bg-blue-600 text-[10px] text-white">
                  {getInitials(post.author.name)}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 truncate text-xs font-semibold">{post.author.name}</span>
            </div>
            {post.content && <p className="mt-1.5 line-clamp-3 text-xs leading-snug text-gray-700">{post.content}</p>}
            <span className="mt-2 block text-[11px] font-medium text-blue-600">Ver post</span>
          </>
        ) : (
          <div className="animate-pulse space-y-2">
            <div className="h-3 w-24 rounded bg-gray-200" />
            <div className="h-3 w-full rounded bg-gray-200" />
            <div className="h-3 w-2/3 rounded bg-gray-200" />
          </div>
        )}
      </div>
    </div>
  )
}

export function MessageText({ text }: { text: string }) {
  const segments = parseMessageSegments(text)

  return (
    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {segments.map((segment: { type: string; value: string; href?: string; postId?: string }, index: number) => {
        if (segment.type === "post" && segment.postId) {
          return <InternalPostCard key={index} postId={segment.postId} />
        }
        if (segment.type === "link" && segment.href) {
          return (
            <a
              key={index}
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline break-all font-medium"
              onClick={(e) => e.stopPropagation()}
            >
              {segment.value}
            </a>
          )
        }
        return <span key={index}>{segment.value}</span>
      })}
    </span>
  )
}
