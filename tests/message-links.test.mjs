import { test } from "node:test"
import assert from "node:assert/strict"

import { parseMessageSegments } from "../lib/message-links.mjs"

const ID = "6650a1b2c3d4e5f60718293a"

test("link absoluto de post interno vira segmento de card e esconde o texto automático", () => {
  const segments = parseMessageSegments(
    `Confira este post no SocializeNow: Olha isto https://socializenow-rho.vercel.app/post/${ID}`
  )
  const posts = segments.filter((s) => s.type === "post")
  assert.equal(posts.length, 1)
  assert.equal(posts[0].postId, ID)
  assert.equal(posts[0].href, `/post/${ID}`)
  const text = segments
    .filter((s) => s.type === "text")
    .map((s) => s.value)
    .join("")
  assert.equal(text.includes("Confira este post"), false)
  assert.equal(text.includes("http"), false)
})

test("link relativo /post/[id] também vira card", () => {
  const segments = parseMessageSegments(`vê /post/${ID} agora`)
  assert.deepEqual(
    segments.map((s) => s.type),
    ["text", "post", "text"]
  )
  assert.equal(segments[1].postId, ID)
})

test("link externo continua link clicável, sem incluir pontuação final", () => {
  const segments = parseMessageSegments("Abre https://exemplo.com/pagina).")
  const links = segments.filter((s) => s.type === "link")
  assert.equal(links.length, 1)
  assert.equal(links[0].href, "https://exemplo.com/pagina")
})

test("link de post de outro caminho não é tratado como card", () => {
  const segments = parseMessageSegments(`https://socializenow-rho.vercel.app/profile/${ID}`)
  assert.equal(segments.some((s) => s.type === "post"), false)
  assert.equal(segments.some((s) => s.type === "link"), true)
})

test("texto sem links fica intacto", () => {
  assert.deepEqual(parseMessageSegments("Olá, tudo bem?"), [{ type: "text", value: "Olá, tudo bem?" }])
  assert.deepEqual(parseMessageSegments(""), [])
})
