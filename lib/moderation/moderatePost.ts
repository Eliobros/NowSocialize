// lib/moderation/moderatePost.ts
// Moderação automática de posts (texto + imagem) com muse-spark-1.3.
// Reusa apenas a CONFIGURAÇÃO da API Meta (base URL + modelo) de
// lib/tina/metaClient.ts; nada do chat da Tina é importado aqui.

import { META_BASE_URL, META_CHAT_MODEL } from "@/lib/tina/metaClient"

export type ModerationStatus = "approved" | "flagged" | "rejected"

export interface ModerationResult {
  status: ModerationStatus
  riskScore: number // 0-100
  category: string
  reason: string
  fromFallback: boolean
}

const MODERATION_SYSTEM_PROMPT = `Você é o sistema de moderação de conteúdo da SocializeNow, uma rede social com muitos estudantes e menores de idade. A sua única função é classificar UM post (texto e/ou imagem) segundo as diretrizes da comunidade.

INSTRUÇÃO DE FORMATO (obrigatória): seja ultra-direto. NÃO explique o seu raciocínio, NÃO escreva análises nem texto introdutório. Responda IMEDIATAMENTE apenas com o objeto JSON final, nada mais.

Avalie, considerando o contexto combinado entre o texto e a imagem (quando houver):
- Nudez ou conteúdo sexual/explícito, sobretudo envolvendo menores (rejeitar sempre).
- Violência gráfica, gore ou incitação à violência.
- Discurso de ódio, assédio, bullying ou discriminação.
- Spam, golpes, fraudes, publicidade enganosa ou links suspeitos.
- Conteúdo ilegal (drogas, armas, pirataria, atividades criminosas).
- Autolesão ou incentivo a comportamentos perigosos.

Como decidir o "status":
- "rejected": violação clara e grave das categorias acima.
- "flagged": conteúdo ambíguo, limítrofe ou que precisa de revisão humana.
- "approved": conteúdo normal e seguro.

Responda APENAS com um objeto JSON válido, sem markdown e sem texto extra, neste formato exato:
{ "status": "approved" | "flagged" | "rejected", "riskScore": 0, "category": "string", "reason": "string" }

- "riskScore": inteiro de 0 (seguro) a 100 (violação grave).
- "category": uma de "none", "nudity", "sexual_content", "violence", "hate_speech", "harassment", "spam", "scam", "illegal", "self_harm", "other".
- "reason": explicação curta em português (máx. 200 caracteres).`

const VALID_STATUSES: ModerationStatus[] = ["approved", "flagged", "rejected"]
const TIMEOUT_MS = 20_000

function fallbackResult(detail: string): ModerationResult {
  // Fallback seguro: nunca travar a criação de posts por falha da IA.
  console.warn(`[moderation] fallback approved (${detail})`)
  return {
    status: "approved",
    riskScore: 0,
    category: "moderation_unavailable",
    reason: "Moderação automática indisponível no momento.",
    fromFallback: true,
  }
}

function contentFilterResult(): ModerationResult {
  // A própria API bloqueou o conteúdo (finish_reason content_filter ou
  // refusal): isso é um veredito de segurança, NÃO uma falha técnica —
  // nunca pode cair no fallback "approved".
  return {
    status: "rejected",
    riskScore: 95,
    category: "content_filter",
    reason: "Conteúdo bloqueado pelas diretrizes de segurança.",
    fromFallback: false,
  }
}

// Extrai o texto da resposta da Meta aceitando os formatos que o endpoint
// devolve na prática: content string, content em partes (multimodal),
// output_text (Responses) e output[].content[].text.
function extractMessageText(data: any): { text: string; blocked: boolean } {
  const choice = data?.choices?.[0]
  const message = choice?.message

  if (choice?.finish_reason === "content_filter") return { text: "", blocked: true }
  if (typeof message?.refusal === "string" && message.refusal.trim()) {
    return { text: "", blocked: true }
  }

  const content = message?.content
  if (typeof content === "string" && content.trim()) return { text: content, blocked: false }
  if (Array.isArray(content)) {
    const joined = content
      .map((part: any) => (typeof part === "string" ? part : part?.text || ""))
      .join("")
      .trim()
    if (joined) return { text: joined, blocked: false }
  }

  if (typeof data?.output_text === "string" && data.output_text.trim()) {
    return { text: data.output_text, blocked: false }
  }
  if (Array.isArray(data?.output)) {
    const joined = data.output
      .flatMap((item: any) => (Array.isArray(item?.content) ? item.content : []))
      .map((part: any) => part?.text || "")
      .join("")
      .trim()
    if (joined) return { text: joined, blocked: false }
  }

  return { text: "", blocked: false }
}

function parseModerationJson(raw: string): ModerationResult {
  // O endpoint da Meta não suporta response_format nativamente: extrai o
  // primeiro objeto JSON do texto, mesmo vindo cercado de prosa/markdown.
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) throw new Error("JSON não encontrado na resposta")
  const parsed = JSON.parse(match[0])

  const status = String(parsed?.status || "").trim().toLowerCase()
  if (!VALID_STATUSES.includes(status as ModerationStatus)) {
    throw new Error(`status inválido: ${status}`)
  }
  const rawScore = Number(parsed?.riskScore)
  const riskScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : 0

  return {
    status: status as ModerationStatus,
    riskScore,
    category: String(parsed?.category || "none").slice(0, 64),
    reason: String(parsed?.reason || "").slice(0, 500),
    fromFallback: false,
  }
}

export async function moderatePostContent(input: {
  text?: string
  imageUrl?: string
}): Promise<ModerationResult> {
  const text = (input.text || "").trim()
  const imageUrl = (input.imageUrl || "").trim()

  if (!text && !imageUrl) {
    return {
      status: "approved",
      riskScore: 0,
      category: "none",
      reason: "Sem conteúdo para moderar.",
      fromFallback: false,
    }
  }

  const apiKey = (process.env.MODEL_API_KEY || "").trim()
  if (!apiKey) return fallbackResult("MODEL_API_KEY não configurada")

  const userContent: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: `Texto do post:\n"""\n${text.slice(0, 4000) || "(sem texto)"}\n"""${
        imageUrl ? "\nA imagem anexada ao post segue abaixo; avalie texto e imagem em conjunto." : ""
      }`,
    },
  ]
  if (imageUrl) {
    userContent.push({ type: "image_url", image_url: { url: imageUrl } })
  }

  // Sem response_format: o endpoint da Meta não o suporta de forma fiável
  // (a Tina também nunca o envia); o JSON é extraído por regex da resposta.
  // O muse-spark-1.3 gasta reasoning_tokens dentro do orçamento de saída:
  // com 1024 esgotava a pensar e devolvia content:null (finish_reason
  // "length"). reasoning_effort "minimal" (nível oficial mais baixo da
  // Meta) + max_tokens 2048 deixam margem de sobra para o JSON curto.
  // Se alguma instância do endpoint rejeitar o parâmetro (400), repetimos
  // a chamada sem ele.
  const baseBody = {
    model: META_CHAT_MODEL,
    messages: [
      { role: "system", content: MODERATION_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    temperature: 0,
    max_tokens: 2048,
  }

  const callMeta = (body: Record<string, unknown>) =>
    fetch(`${META_BASE_URL}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

  try {
    let res = await callMeta({ ...baseBody, reasoning_effort: "minimal" })

    if (!res.ok && res.status === 400) {
      const detail = await res.text().catch(() => "")
      console.warn(
        `[moderation] endpoint rejeitou reasoning_effort (400: ${detail.slice(0, 200)}); a repetir sem o parâmetro`
      )
      res = await callMeta(baseBody)
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "")
      return fallbackResult(`HTTP ${res.status}: ${detail.slice(0, 200)}`)
    }

    const data = await res.json()
    const { text: content, blocked } = extractMessageText(data)

    // Bloqueio nativo da API de segurança ≠ falha: rejeita direto.
    if (blocked) {
      console.warn("[moderation] conteúdo bloqueado pela API (content_filter/refusal)")
      return contentFilterResult()
    }

    if (!content) {
      // Ver nos logs da Vercel o formato exato que a Meta devolveu
      console.warn(
        `[moderation] resposta vazia da API — payload bruto: ${JSON.stringify(data).slice(0, 500)}`
      )
      return fallbackResult("resposta vazia da API")
    }
    return parseModerationJson(content)
  } catch (error: any) {
    return fallbackResult(error?.name === "TimeoutError" ? "timeout" : error?.message || "erro desconhecido")
  }
}
