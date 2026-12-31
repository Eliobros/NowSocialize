import { test } from "node:test"
import assert from "node:assert/strict"
import { register } from "node:module"

register("./ts-resolve-loader.mjs", import.meta.url)
const core = await import("../lib/e2ee/core.ts")

test("lista de palavras tem exatamente 256 palavras únicas", () => {
  assert.equal(core.RECOVERY_WORDS.length, 256)
  assert.equal(new Set(core.RECOVERY_WORDS).size, 256)
})

test("frase gerada tem 12 palavras válidas da lista", () => {
  const phrase = core.generateRecoveryPhrase()
  assert.equal(core.isValidRecoveryPhrase(phrase), true)
  assert.equal(core.isValidRecoveryPhrase("palavra inventada repetida muitas vezes aqui hoje"), false)
})

test("wrap/unwrap com PIN: correto abre, errado falha", async () => {
  const payload = JSON.stringify({ encPrivate: "PKCS8-EXEMPLO", signPrivate: "SIGN-EXEMPLO" })
  const blob = await core.wrapWithSecret(payload, "482910")
  assert.equal(await core.unwrapWithSecret(blob, "482910"), payload)
  await assert.rejects(() => core.unwrapWithSecret(blob, "000000"))
})

test("wrap/unwrap com frase de recuperação normalizada", async () => {
  const phrase = core.generateRecoveryPhrase()
  // O cliente normaliza (minúsculas, espaços simples) antes de derivar
  const blob = await core.wrapWithSecret("segredo", core.normalizePhrase(phrase))
  assert.equal(
    await core.unwrapWithSecret(blob, core.normalizePhrase(`  ${phrase.toUpperCase()}  `)),
    "segredo"
  )
})

test("assinatura ECDSA verifica o autor e rejeita texto adulterado", async () => {
  const pair = await core.generateSigningKeyPair()
  const ctx = core.reportContext("conv1", "userA", "mensagem original")
  const sig = await core.signText(pair.privateKey, ctx)
  assert.equal(await core.verifyText(pair.publicKey, ctx, sig), true)
  const forged = core.reportContext("conv1", "userA", "mensagem FALSIFICADA")
  assert.equal(await core.verifyText(pair.publicKey, forged, sig), false)
  assert.equal(await core.verifyText(pair.publicKey, ctx, "assinatura-invalida"), false)
})
