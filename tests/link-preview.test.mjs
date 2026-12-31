import { test } from "node:test"
import assert from "node:assert/strict"
import { register } from "node:module"

register("./ts-resolve-loader.mjs", import.meta.url)
const { extractLinkPreview } = await import("../lib/utils/fetchLinkPreview.ts")

const HTML = `<html><head>
<title>Título da Página</title>
<meta property="og:title" content="Curso de Matemática 12ª classe">
<meta property="og:description" content="Aulas completas &amp; exercícios resolvidos">
<meta content="/img/curso.png" property="og:image">
</head><body>conteúdo</body></html>`

function mockFetchHtml(html, ok = true) {
  globalThis.fetch = async () => ({
    ok,
    status: ok ? 200 : 404,
    headers: { get: (h) => (h === "content-type" ? "text/html; charset=utf-8" : null) },
    text: async () => html,
  })
}

test("extrai og:title/description/image e resolve imagem relativa", async () => {
  mockFetchHtml(HTML)
  const preview = await extractLinkPreview("Vejam isto https://escola.exemplo/curso agora")
  assert.equal(preview.title, "Curso de Matemática 12ª classe")
  assert.equal(preview.description, "Aulas completas & exercícios resolvidos")
  assert.equal(preview.image, "https://escola.exemplo/img/curso.png")
  assert.equal(preview.hostname, "escola.exemplo")
})

test("sem og:title cai para a tag <title>", async () => {
  mockFetchHtml("<html><head><title>Só Título</title></head></html>")
  const preview = await extractLinkPreview("https://site.exemplo/pagina")
  assert.equal(preview.title, "Só Título")
  assert.equal(preview.image, null)
})

test("URLs privadas/locais são bloqueadas sem fazer fetch (SSRF)", async () => {
  let called = false
  globalThis.fetch = async () => {
    called = true
    throw new Error("não devia chamar")
  }
  for (const url of ["https://localhost/x", "https://127.0.0.1/x", "https://192.168.1.10/x", "https://10.0.0.5/x"]) {
    assert.equal(await extractLinkPreview(`link ${url} aqui`), null)
  }
  assert.equal(called, false)
})

test("falha de rede/timeout devolve null em silêncio", async () => {
  globalThis.fetch = async () => {
    throw new Error("timeout")
  }
  assert.equal(await extractLinkPreview("https://site.exemplo/x"), null)
})

test("texto sem URL https devolve null", async () => {
  assert.equal(await extractLinkPreview("Bom dia, turma!"), null)
  assert.equal(await extractLinkPreview("vejam http://inseguro.exemplo/x"), null)
})
