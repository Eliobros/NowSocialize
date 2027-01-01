import { test } from "node:test"
import assert from "node:assert/strict"
import { register } from "node:module"

register("./ts-resolve-loader.mjs", import.meta.url)
process.env.VERIFICATION_CODE_SECRET = "test-secret"

const {
  issueVerificationCode,
  verifyAndConsumeCode,
  hashVerificationCode,
  generateVerificationCode,
  MAX_ATTEMPTS,
} = await import("../lib/email-verification.ts")

function matches(doc, filter) {
  return Object.entries(filter).every(([key, cond]) => {
    if (cond && typeof cond === "object" && "$gt" in cond) return doc[key] > cond.$gt
    return String(doc[key]) === String(cond)
  })
}

function fakeCollection(store) {
  return {
    async findOne(filter) {
      return store.find((d) => matches(d, filter)) ?? null
    },
    async insertOne(doc) {
      const saved = { _id: `id-${store.length + 1}-${Math.random()}`, ...doc }
      store.push(saved)
      return { insertedId: saved._id }
    },
    async updateOne(filter, update, options = {}) {
      const doc = store.find((d) => matches(d, filter))
      if (doc) {
        Object.assign(doc, update.$set ?? {})
        return { matchedCount: 1 }
      }
      if (options.upsert) {
        const saved = {
          _id: `id-${store.length + 1}-${Math.random()}`,
          ...Object.fromEntries(Object.entries(filter).filter(([, v]) => typeof v !== "object")),
          ...(update.$setOnInsert ?? {}),
          ...(update.$set ?? {}),
        }
        store.push(saved)
        return { matchedCount: 0, upsertedCount: 1 }
      }
      return { matchedCount: 0 }
    },
    async deleteOne(filter) {
      const idx = store.findIndex((d) => matches(d, filter))
      if (idx >= 0) store.splice(idx, 1)
      return { deletedCount: idx >= 0 ? 1 : 0 }
    },
    async countDocuments(filter) {
      return store.filter((d) => matches(d, filter)).length
    },
  }
}

function fakeDb() {
  const stores = { register_verification_codes: [], register_code_sends: [] }
  return {
    stores,
    collection(name) {
      return fakeCollection(stores[name])
    },
  }
}

const EMAIL = "pessoa@exemplo.com"

test("emitir guarda apenas o hash e devolve código de 6 dígitos", async () => {
  const db = fakeDb()
  const { result, code } = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  assert.equal(result.ok, true)
  assert.match(code, /^\d{6}$/)
  const doc = db.stores.register_verification_codes[0]
  assert.equal(doc.code, undefined)
  assert.notEqual(doc.codeHash, code)
  assert.equal(doc.codeHash, hashVerificationCode(EMAIL, code))
  assert.equal(doc.attempts, 0)
})

test("código certo valida uma vez e é consumido", async () => {
  const db = fakeDb()
  const { code } = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  const first = await verifyAndConsumeCode(db, EMAIL, code)
  assert.equal(first.ok, true)
  assert.equal(db.stores.register_verification_codes.length, 0)
  const second = await verifyAndConsumeCode(db, EMAIL, code)
  assert.equal(second.ok, false)
})

test("código errado consome tentativas e bloqueia após o máximo", async () => {
  const db = fakeDb()
  const { code } = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  const wrong = code === "000000" ? "111111" : "000000"
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const res = await verifyAndConsumeCode(db, EMAIL, wrong)
    assert.equal(res.ok, false)
  }
  assert.equal(db.stores.register_verification_codes[0].attempts, MAX_ATTEMPTS)
  const blocked = await verifyAndConsumeCode(db, EMAIL, code)
  assert.equal(blocked.ok, false)
  assert.equal(blocked.status, 429)
})

test("código expirado é rejeitado e apagado", async () => {
  const db = fakeDb()
  const { code } = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  db.stores.register_verification_codes[0].expiresAt = new Date(Date.now() - 1000)
  const res = await verifyAndConsumeCode(db, EMAIL, code)
  assert.equal(res.ok, false)
  assert.match(res.error, /expirado/i)
  assert.equal(db.stores.register_verification_codes.length, 0)
})

test("reenvio dentro de 60s é recusado com retryAfterSeconds", async () => {
  const db = fakeDb()
  await issueVerificationCode(db, EMAIL, "1.2.3.4")
  const second = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  assert.equal(second.result.ok, false)
  assert.equal(second.result.status, 429)
  assert.ok(second.result.retryAfterSeconds > 0 && second.result.retryAfterSeconds <= 60)

  db.stores.register_verification_codes[0].lastSentAt = new Date(Date.now() - 61000)
  const third = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  assert.equal(third.result.ok, true)
})

test("limite de envios por e-mail numa hora bloqueia o 6.º envio", async () => {
  const db = fakeDb()
  const hourAgo = Date.now() - 1000
  for (let i = 0; i < 5; i++) {
    db.stores.register_code_sends.push({ email: EMAIL, ip: "9.9.9.9", createdAt: new Date(hourAgo + i) })
  }
  const { result } = await issueVerificationCode(db, EMAIL, "1.2.3.4")
  assert.equal(result.ok, false)
  assert.equal(result.status, 429)
})

test("generateVerificationCode gera sempre 6 dígitos", () => {
  for (let i = 0; i < 50; i++) assert.match(generateVerificationCode(), /^\d{6}$/)
})
