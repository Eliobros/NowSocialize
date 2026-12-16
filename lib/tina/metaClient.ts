// lib/tina/metaClient.ts - Cliente da Meta Model API (OpenAI-compatible)
//
// Sem SDK externo: usa fetch direto contra /v1/chat/completions e
// /v1/images/generations. Erros técnicos ficam no log do servidor;
// a interface recebe apenas mensagens amigáveis (friendlyTinaError).

// Host oficial da Meta Model API (docs: https://dev.meta.ai/docs/quickstart).
// Pode ser sobrescrito via MODEL_API_BASE_URL se a Meta mudar o endpoint.
export const META_BASE_URL = (process.env.MODEL_API_BASE_URL || "https://api.meta.ai")
  .trim()
  .replace(/\/+$/, "")
export const META_CHAT_MODEL = "muse-spark-1.3"
export const META_IMAGE_MODEL = "muse-image-1.0"

function apiKey(): string {
  return (process.env.MODEL_API_KEY || "").trim()
}

export class MetaApiError extends Error {
  status?: number
  code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = "MetaApiError"
    this.status = status
    this.code = code
  }
}

function ensureKey(): string {
  const key = apiKey()
  if (!key) {
    throw new MetaApiError("MODEL_API_KEY não configurada", undefined, "missing_key")
  }
  return key
}

async function postJson(path: string, body: unknown, timeoutMs: number): Promise<any> {
  const key = ensureKey()
  let res: Response
  try {
    res = await fetch(`${META_BASE_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (err: any) {
    if (err?.name === "TimeoutError") {
      throw new MetaApiError("Tempo esgotado na IA", undefined, "timeout")
    }
    throw new MetaApiError(`Falha de rede na IA: ${err?.message || err}`, undefined, "network")
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new MetaApiError(
      `Meta API ${res.status} em ${META_BASE_URL}${path}: ${detail.slice(0, 500)}`,
      res.status,
      "http_error"
    )
  }

  return res.json()
}

// ============================================
// Chat (OpenAI chat completions)
// ============================================

export interface ChatToolCall {
  id: string
  name: string
  args: Record<string, any>
}

export type ChatRole = "system" | "user" | "assistant" | "tool"

export interface ChatMessage {
  role: ChatRole
  content: string | null
  tool_calls?: Array<{
    id: string
    type: "function"
    function: { name: string; arguments: string }
  }>
  tool_call_id?: string
  name?: string
}

export interface ChatTool {
  type: "function"
  function: {
    name: string
    description: string
    parameters: Record<string, any>
  }
}

export interface ChatCompletionResult {
  content: string | null
  toolCalls: ChatToolCall[]
}

export async function chatCompletions(options: {
  model?: string
  messages: ChatMessage[]
  tools?: ChatTool[]
  temperature?: number
  maxTokens?: number
  timeoutMs?: number
}): Promise<ChatCompletionResult> {
  const data = await postJson(
    "/v1/chat/completions",
    {
      model: options.model || META_CHAT_MODEL,
      messages: options.messages,
      ...(options.tools ? { tools: options.tools } : {}),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 2000,
    },
    options.timeoutMs ?? 60000
  )

  const msg = data?.choices?.[0]?.message
  if (!msg) {
    throw new MetaApiError("Resposta vazia da IA", undefined, "empty_response")
  }

  const toolCalls: ChatToolCall[] = (msg.tool_calls || []).map((tc: any) => {
    let args: Record<string, any> = {}
    try {
      args = JSON.parse(tc.function?.arguments || "{}")
    } catch {
      args = {}
    }
    return { id: tc.id, name: tc.function?.name || "", args }
  })

  return { content: msg.content ?? null, toolCalls }
}

// ============================================
// Imagens
// ============================================

export interface GeneratedImage {
  url: string
  revisedPrompt?: string
}

export async function imageGenerations(options: {
  prompt: string
  size?: string
  timeoutMs?: number
}): Promise<GeneratedImage> {
  const data = await postJson(
    "/v1/images/generations",
    {
      model: META_IMAGE_MODEL,
      prompt: options.prompt,
      size: options.size || "1024x1024",
    },
    options.timeoutMs ?? 120000
  )

  const first = data?.data?.[0]
  const url = first?.url
  if (!url) {
    throw new MetaApiError("IA não devolveu imagem", undefined, "empty_response")
  }
  return { url, revisedPrompt: first?.revised_prompt }
}

// ============================================
// Erros amigáveis (único texto que chega à UI)
// ============================================

export function friendlyTinaError(err: unknown): string {
  if (err instanceof MetaApiError) {
    if (err.code === "missing_key" || err.status === 401 || err.status === 403) {
      return "A Tina está sem acesso à IA no momento. Tente de novo mais tarde."
    }
    if (err.status === 429) {
      return "A Tina está com muitas conversas agora. Aguarde um pouco e tente de novo."
    }
    if (err.status === 400) {
      return "Não consegui entender o pedido. Tente reformular com outras palavras."
    }
    if (err.code === "timeout" || err.code === "network") {
      return "A Tina demorou a responder. Verifique sua conexão e tente de novo."
    }
    return "A Tina está temporariamente indisponível. Tente de novo em instantes."
  }
  return "A Tina está temporariamente indisponível. Tente de novo em instantes."
}
