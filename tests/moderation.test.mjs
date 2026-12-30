import { test } from "node:test"
import assert from "node:assert/strict"
import { register } from "node:module"

register("./ts-resolve-loader.mjs", import.meta.url)
process.env.MODEL_API_KEY = "test-key"

const { moderatePostContent } = await import("../lib/moderation/moderatePost.ts")

function mockFetchJson(payload, ok = true) {
  globalThis.fetch = async () => ({
    ok,
    status: ok ? 200 : 500,
    json: async () => payload,
    text: async () => "",
  })
}

test("resposta approved válida é respeitada e o pedido segue o formato da Tina", async () => {
  let sentBody
  globalThis.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body)
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                status: "approved",
                riskScore: 5,
                category: "none",
                reason: "Conteúdo seguro",
              }),
            },
          },
        ],
      }),
      text: async () => "",
    }
  }
  const result = await moderatePostContent({ text: "Bom dia, turma!" })
  assert.equal(result.status, "approved")
  assert.equal(result.riskScore, 5)
  // Alinhado com a Tina: sem response_format; reasoning mínimo oficial
  // ("minimal") + 2048 tokens para não esgotar nos reasoning_tokens
  assert.equal(sentBody.response_format, undefined)
  assert.equal(sentBody.max_tokens, 2048)
  assert.equal(sentBody.reasoning_effort, "minimal")
  assert.equal(sentBody.model, "muse-spark-1.3")
})

test("se o endpoint rejeitar reasoning_effort (400), repete sem o parâmetro", async () => {
  const bodies = []
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    bodies.push(body)
    if (bodies.length === 1) {
      return { ok: false, status: 400, json: async () => ({}), text: async () => "unknown parameter: reasoning_effort" }
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          { message: { content: JSON.stringify({ status: "approved", riskScore: 3, category: "none", reason: "Seguro" }) } },
        ],
      }),
      text: async () => "",
    }
  }
  const result = await moderatePostContent({ text: "Bom dia!" })
  assert.equal(result.status, "approved")
  assert.equal(bodies.length, 2)
  assert.equal(bodies[0].reasoning_effort, "minimal")
  assert.equal(bodies[1].reasoning_effort, undefined)
  assert.equal(bodies[1].max_tokens, 2048)
})

test("resposta rejected válida bloqueia com motivo e categoria", async () => {
  mockFetchJson({
    choices: [
      {
        message: {
          content: JSON.stringify({
            status: "rejected",
            riskScore: 140,
            category: "hate_speech",
            reason: "Discurso de ódio explícito",
          }),
        },
      },
    ],
  })
  const result = await moderatePostContent({ text: "texto" })
  assert.equal(result.status, "rejected")
  assert.equal(result.riskScore, 100)
  assert.equal(result.category, "hate_speech")
})

test("falha da API nunca trava a criação: fallback approved", async () => {
  globalThis.fetch = async () => {
    throw new Error("network down")
  }
  const result = await moderatePostContent({ text: "Olá" })
  assert.equal(result.status, "approved")
})

test("JSON inválido da API também cai no fallback approved", async () => {
  mockFetchJson({ choices: [{ message: { content: "não é json" } }] })
  const result = await moderatePostContent({ text: "Olá" })
  assert.equal(result.status, "approved")
})

test("status malformado cai no fallback approved", async () => {
  mockFetchJson({
    choices: [
      { message: { content: JSON.stringify({ status: "talvez", riskScore: 90, category: "spam", reason: "?" }) } },
    ],
  })
  const result = await moderatePostContent({ text: "Olá" })
  assert.equal(result.status, "approved")
  assert.equal(result.fromFallback, true)
})

test("riskScore fora do intervalo é limitado a 0-100", async () => {
  mockFetchJson({
    choices: [
      { message: { content: JSON.stringify({ status: "flagged", riskScore: -30, category: "other", reason: "Ambíguo" }) } },
    ],
  })
  const result = await moderatePostContent({ text: "Olá" })
  assert.equal(result.status, "flagged")
  assert.equal(result.riskScore, 0)
})

test("finish_reason content_filter rejeita com risco 95 (sem fallback)", async () => {
  mockFetchJson({ choices: [{ message: { content: null }, finish_reason: "content_filter" }] })
  const result = await moderatePostContent({ text: "conteúdo proibido" })
  assert.equal(result.status, "rejected")
  assert.equal(result.riskScore, 95)
  assert.equal(result.reason, "Conteúdo bloqueado pelas diretrizes de segurança.")
  assert.equal(result.fromFallback, false)
})

test("refusal da API com conteúdo vazio também rejeita", async () => {
  mockFetchJson({ choices: [{ message: { content: "", refusal: "I can't help with that" }, finish_reason: "stop" }] })
  const result = await moderatePostContent({ text: "conteúdo proibido" })
  assert.equal(result.status, "rejected")
  assert.equal(result.riskScore, 95)
})

test("content em partes (array multimodal) é extraído e parseado", async () => {
  mockFetchJson({
    choices: [
      {
        message: {
          content: [
            { type: "text", text: JSON.stringify({ status: "flagged", riskScore: 55, category: "spam", reason: "Possível spam" }) },
          ],
        },
        finish_reason: "stop",
      },
    ],
  })
  const result = await moderatePostContent({ text: "ganhe dinheiro já" })
  assert.equal(result.status, "flagged")
  assert.equal(result.riskScore, 55)
})

test("JSON cercado de prosa/markdown é extraído via regex", async () => {
  mockFetchJson({
    choices: [
      {
        message: {
          content: "Aqui está a análise:\n```json\n{\"status\":\"approved\",\"riskScore\":2,\"category\":\"none\",\"reason\":\"Seguro\"}\n```",
        },
      },
    ],
  })
  const result = await moderatePostContent({ text: "Olá pessoal" })
  assert.equal(result.status, "approved")
  assert.equal(result.riskScore, 2)
})

test("formato Responses (output_text) também é aceite", async () => {
  mockFetchJson({
    output_text: JSON.stringify({ status: "approved", riskScore: 1, category: "none", reason: "Seguro" }),
  })
  const result = await moderatePostContent({ text: "Olá" })
  assert.equal(result.status, "approved")
})

test("resposta vazia loga o payload bruto (500 chars) e cai no fallback", async () => {
  const warnings = []
  const originalWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(" "))
  try {
    mockFetchJson({ choices: [{ message: { content: null }, finish_reason: "length" }], usage: { total_tokens: 1024 } })
    const result = await moderatePostContent({ text: "Olá" })
    assert.equal(result.status, "approved")
    assert.equal(result.fromFallback, true)
  } finally {
    console.warn = originalWarn
  }
  assert.ok(warnings.some((w) => w.includes("payload bruto") && w.includes("total_tokens")))
})

test("sem texto nem imagem aprova sem chamar a API", async () => {
  let called = false
  globalThis.fetch = async () => {
    called = true
    throw new Error("não devia chamar")
  }
  const result = await moderatePostContent({})
  assert.equal(result.status, "approved")
  assert.equal(called, false)
})
