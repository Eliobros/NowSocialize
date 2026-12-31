import { test } from "node:test"
import assert from "node:assert/strict"
import { register } from "node:module"

register("./ts-resolve-loader.mjs", import.meta.url)
const { computeContactFingerprint } = await import("../lib/e2ee/fingerprint.ts")

test("fingerprint é determinística para as mesmas chaves", async () => {
  const a = await computeContactFingerprint("PUBKEY-A", "SIGN-A")
  const b = await computeContactFingerprint("PUBKEY-A", "SIGN-A")
  assert.equal(a.hash, b.hash)
  assert.equal(a.code.split(" ").length, 12)
})

test("fingerprint muda quando qualquer chave muda", async () => {
  const base = await computeContactFingerprint("PUBKEY-A", "SIGN-A")
  const rotated = await computeContactFingerprint("PUBKEY-B", "SIGN-A")
  const rotatedSign = await computeContactFingerprint("PUBKEY-A", "SIGN-B")
  assert.notEqual(base.hash, rotated.hash)
  assert.notEqual(base.hash, rotatedSign.hash)
})
