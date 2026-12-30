// Loader mínimo para os testes importarem módulos .ts do projeto:
// resolve imports relativos sem extensão e o alias "@/", e remove
// os tipos (sintaxe apagável) ao carregar arquivos .ts/.tsx.
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const require = createRequire(import.meta.url)
const ts = require("typescript")

export async function load(url, context, nextLoad) {
  if (url.endsWith(".ts") || url.endsWith(".tsx")) {
    const source = readFileSync(fileURLToPath(url), "utf8")
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    return { format: "module", source: outputText, shortCircuit: true }
  }
  return nextLoad(url, context)
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2)
    for (const cand of [rel, `${rel}.ts`, `${rel}.tsx`, `${rel}.js`]) {
      const full = path.join(root, cand)
      if (existsSync(full)) return { url: pathToFileURL(full).href, shortCircuit: true }
    }
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
    const base = fileURLToPath(new URL(specifier, context.parentURL))
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
      if (existsSync(cand)) return { url: pathToFileURL(cand).href, shortCircuit: true }
    }
  }
  return nextResolve(specifier, context)
}
