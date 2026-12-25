// components/school/markdown.tsx - Markdown enxuto das respostas da Tina
// (títulos, listas, citações, negrito e itálico — sem dependência externa)
import { Fragment, type ReactNode } from "react"

// Mantém só o 1º aviso "aguarda revisão" (o do servidor) e corta repetições
export function dedupeReviewWarning(text: string): string {
  const sentences = text.match(/[^.!?\n]+[.!?\n]*/g)
  if (!sentences) return text
  let kept = false
  return sentences
    .filter((s) => {
      if (/aguarda\s+revis/i.test(s)) {
        if (kept) return false
        kept = true
      }
      return true
    })
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

// **negrito**, *itálico* e ***ambos*** numa só passagem (** antes de *).
// O itálico exige texto colado aos asteriscos (sem espaço nas bordas) para
// não transformar multiplicações ("2 * 3 * 4") em itálico.
const INLINE_RE = /(\*\*\*[^*]+?\*\*\*|\*\*[^*]+?\*\*|\*[^*\s](?:[^*]*?[^*\s])?\*)/g

function renderInline(text: string, key: string): ReactNode {
  const parts = text.split(INLINE_RE)
  if (parts.length === 1) return text
  return parts.map((p, i) => {
    const k = `${key}-${i}`
    if (p.startsWith("***") && p.endsWith("***") && p.length > 6) {
      return (
        <strong key={k}>
          <em>{renderInline(p.slice(3, -3), k)}</em>
        </strong>
      )
    }
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
      return <strong key={k}>{renderInline(p.slice(2, -2), k)}</strong>
    }
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
      return <em key={k}>{renderInline(p.slice(1, -1), k)}</em>
    }
    return <Fragment key={k}>{p}</Fragment>
  })
}

export function renderMarkdown(text: string): ReactNode[] {
  const lines = text.split("\n")
  const nodes: ReactNode[] = []
  let i = 0
  let k = 0

  while (i < lines.length) {
    const t = lines[i].trim()
    if (!t) {
      i++
      continue
    }

    // ### / ## títulos
    const heading = t.match(/^#{1,3}\s+(.*)/)
    if (heading) {
      const key = `h${k++}`
      nodes.push(
        <p key={key} className="font-semibold mt-2 first:mt-0 min-w-0 max-w-full [overflow-wrap:anywhere]">
          {renderInline(heading[1], key)}
        </p>
      )
      i++
      continue
    }

    // > citações (linhas consecutivas viram um bloco só, como as listas)
    if (/^>\s?/.test(t)) {
      const quoted: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoted.push(lines[i].trim().replace(/^>\s?/, ""))
        i++
      }
      const key = `q${k++}`
      nodes.push(
        <blockquote key={key} className="border-l-2 border-current pl-2.5 my-1.5 italic opacity-90 min-w-0 max-w-full [overflow-wrap:anywhere]">
          {quoted.map((line, j) => (
            <p key={j} className={`${j > 0 ? "mt-1" : ""} min-w-0 max-w-full [overflow-wrap:anywhere]`}>
              {renderInline(line, `${key}-${j}`)}
            </p>
          ))}
        </blockquote>
      )
      continue
    }

    // - ou * listas
    if (/^[-*•]\s+/.test(t)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""))
        i++
      }
      const key = `ul${k++}`
      nodes.push(
        <ul key={key} className="list-disc pl-5 space-y-0.5 my-1 min-w-0 max-w-full">
          {items.map((item, j) => (
            <li key={j} className="min-w-0 max-w-full [overflow-wrap:anywhere]">{renderInline(item, `${key}-${j}`)}</li>
          ))}
        </ul>
      )
      continue
    }

    // 1. listas numeradas
    if (/^\d+[.)]\s+/.test(t)) {
      const items: string[] = []
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""))
        i++
      }
      const key = `ol${k++}`
      nodes.push(
        <ol key={key} className="list-decimal pl-5 space-y-0.5 my-1 min-w-0 max-w-full">
          {items.map((item, j) => (
            <li key={j} className="min-w-0 max-w-full [overflow-wrap:anywhere]">{renderInline(item, `${key}-${j}`)}</li>
          ))}
        </ol>
      )
      continue
    }

    const key = `p${k++}`
    nodes.push(
      <p key={key} className="mt-1.5 first:mt-0 min-w-0 max-w-full [overflow-wrap:anywhere]">
        {renderInline(t, key)}
      </p>
    )
    i++
  }

  return nodes
}
