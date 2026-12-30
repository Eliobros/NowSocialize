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

function parseModerationJson(raw: string): ModerationResult {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim()
  const parsed = JSON.parse(cleaned)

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

  try {
    const res = await fetch(`${META_BASE_URL}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: META_CHAT_MODEL,
        messages: [
          { role: "system", content: MODERATION_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        response_format: { type: "json_object" },
        temperature: 0,
        max_tokens: 300,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (!res.ok) {
      const detail = await res.text().catch(() => "")
      return fallbackResult(`HTTP ${res.status}: ${detail.slice(0, 200)}`)
    }

    const data = await res.json()
    const content = data?.choices?.[0]?.message?.content
    if (!content || typeof content !== "string") {
      return fallbackResult("resposta vazia da API")
    }
    return parseModerationJson(content)
  } catch (error: any) {
    return fallbackResult(error?.name === "TimeoutError" ? "timeout" : error?.message || "erro desconhecido")
  }
}
