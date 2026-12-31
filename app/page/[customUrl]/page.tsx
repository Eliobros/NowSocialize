import type { Metadata } from "next"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { PagePublicClient } from "./PagePublicClient"

const FALLBACK_METADATA: Metadata = { title: "SocializeNow", description: "Páginas na SocializeNow" }

export async function generateMetadata({
  params,
}: {
  params: Promise<{ customUrl: string }>
}): Promise<Metadata> {
  const { customUrl } = await params
  try {
    const client = await clientPromise
    const db = client.db("socializenow")
    const page = ObjectId.isValid(customUrl)
      ? await db.collection("pages").findOne({ _id: new ObjectId(customUrl), isDeleted: { $ne: true } })
      : await db.collection("pages").findOne({ customUrl, isDeleted: { $ne: true } })
    if (!page || page.isPublic === false) return FALLBACK_METADATA
    if (page.moderationStatus === "rejected") {
      return FALLBACK_METADATA
    }
    const title = `${page.name} no SocializeNow`
    const description = String(page.description || "Página na SocializeNow").slice(0, 160)
    const image = page.coverImage || page.avatar
    return {
      title,
      description,
      openGraph: { title, description, images: image ? [image] : undefined },
    }
  } catch {
    return FALLBACK_METADATA
  }
}

export default async function PublicPage({
  params,
}: {
  params: Promise<{ customUrl: string }>
}) {
  const { customUrl } = await params
  return <PagePublicClient slug={customUrl} />
}
