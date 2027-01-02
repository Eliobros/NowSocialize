// Informação extra do perfil: aniversário (se visível), "Membro desde Y" e link da bio.
import { Cake, Calendar, Link2 } from "lucide-react"

interface ProfileMetaProps {
  createdAt?: string
  birthDate?: string
  showBirthDate?: boolean
  bioLinkTitle?: string
  bioLinkUrl?: string
}

function formatBirthDay(birthDate: string): string {
  const match = birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return birthDate
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  if (Number.isNaN(date.getTime())) return birthDate
  return new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", timeZone: "UTC" }).format(date)
}

export function ProfileMeta({ createdAt, birthDate, showBirthDate, bioLinkTitle, bioLinkUrl }: ProfileMetaProps) {
  const linkHref = bioLinkUrl
    ? /^https?:\/\//i.test(bioLinkUrl)
      ? bioLinkUrl
      : `https://${bioLinkUrl}`
    : ""
  const linkLabel = bioLinkTitle || bioLinkUrl

  const year = createdAt ? new Date(createdAt).getFullYear() : NaN

  if (!linkHref && !(birthDate && showBirthDate) && Number.isNaN(year)) return null

  return (
    <div className="mt-2 flex flex-col items-center gap-1.5 text-xs text-gray-600 dark:text-zinc-400">
      {birthDate && showBirthDate && (
        <span className="inline-flex items-center gap-1">
          <Cake className="h-3.5 w-3.5" strokeWidth={2} />
          {formatBirthDay(birthDate)}
        </span>
      )}
      {!Number.isNaN(year) && (
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3.5 w-3.5" strokeWidth={2} />
          Membro desde {year}
        </span>
      )}
      {linkHref && (
        <a
          href={linkHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1 break-all font-medium text-blue-600 hover:underline"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          {linkLabel}
        </a>
      )}
    </div>
  )
}
