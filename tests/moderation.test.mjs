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

test("resposta approved válida é respeitada e o pedido força JSON", async () => {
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
  assert.deepEqual(sentBody.response_format, { type: "json_object" })
  assert.equal(sentBody.model, "muse-spark-1.3")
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
