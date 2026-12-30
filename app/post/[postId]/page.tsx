// app/post/[postId]/page.tsx
import type { Metadata } from "next"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import PostPageClient from "./PostPageClient"

const FALLBACK_METADATA: Metadata = {
  title: "SocializeNow",
  description: "Veja este post no SocializeNow",
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ postId: string }>
}): Promise<Metadata> {
  const { postId } = await params
  if (!ObjectId.isValid(postId)) return FALLBACK_METADATA

  try {
    const client = await clientPromise
    const db = client.db("socializenow")

    const post = await db.collection("posts").findOne({ _id: new ObjectId(postId) })
    if (!post) return FALLBACK_METADATA
    // Não vazar texto/imagem de post flagged/rejected nas meta tags
    if (post.moderationStatus === "flagged" || post.moderationStatus === "rejected") {
      return FALLBACK_METADATA
    }

    const author = post.authorId
      ? await db
          .collection("users")
          .findOne({ _id: new ObjectId(post.authorId) }, { projection: { name: 1, avatar: 1 } })
      : null

    const authorName = author?.name || "SocializeNow"
    const title = `${authorName} no SocializeNow`
    const description = String(post.content || "Post no SocializeNow").slice(0, 160)
    const image = post.image || author?.avatar

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: image ? [image] : undefined,
      },
    }
  } catch {
    return FALLBACK_METADATA
  }
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>
}) {
  const { postId } = await params
  return <PostPageClient postId={postId} />
}
