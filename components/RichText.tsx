// components/RichText.tsx
// Texto rico de posts e comentários: URLs viram links clicáveis e
// @menções mantêm o destaque/navegação que o renderMentions já fazia.

import Link from "next/link"

const URL_REGEX = /(https?:\/\/[^\s]+)/g
const MENTION_REGEX = /(@\w+)/g

function stripTrailingPunctuation(url: string): { url: string; trailing: string } {
  const match = url.match(/^(.*?)([).,!?;:'"]*)$/)
  if (!match) return { url, trailing: "" }
  return { url: match[1], trailing: match[2] }
}

function renderSegment(segment: string, keyPrefix: string) {
  return segment.split(MENTION_REGEX).map((part, i) => {
    if (part.startsWith("@")) {
      return (
        <Link
          key={`${keyPrefix}-${i}`}
          href={`/search?q=${part.slice(1)}`}
          className="font-semibold text-blue-600 hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </Link>
      )
    }
    return part
  })
}

export function RichText({ text }: { text: string }) {
  if (!text) return null

  const parts = text.split(URL_REGEX)
  return (
    <>
      {parts.map((part, i) => {
        if (/^https?:\/\//.test(part)) {
          const { url, trailing } = stripTrailingPunctuation(part)
          return (
            <span key={i}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="break-all font-medium text-blue-600 hover:underline"
              >
                {url}
              </a>
              {trailing}
            </span>
          )
        }
        return <span key={i}>{renderSegment(part, `s${i}`)}</span>
      })}
    </>
  )
}
