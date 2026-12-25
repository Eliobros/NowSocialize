import { test } from "node:test"
import assert from "node:assert/strict"

import {
  countLikes,
  countShares,
  deltaPct,
  engagementPerPost,
  fillDailySeries,
  mongoDateExpr,
} from "../lib/dashboard-stats.mjs"

test("countLikes usa o número atual sem o tratar como array", () => {
  assert.equal(countLikes({ likes: 7 }, 7), 7)
  assert.equal(countLikes({ likes: 3 }, 7), 7)
})

test("countLikes recupera posts antigos com likes em array", () => {
  assert.equal(countLikes({ likes: ["a", "b", "c"] }, 0), 3)
  assert.equal(countLikes({}, 0), 0)
  assert.equal(countLikes(null, 0), 0)
})

test("countShares lê sharesCount (campo que a rota de partilha incrementa)", () => {
  assert.equal(countShares({ sharesCount: 5 }), 5)
  assert.equal(countShares({ shares: 2 }), 2)
  assert.equal(countShares({}), 0)
})

test("deltaPct compara com o período anterior real", () => {
  assert.equal(deltaPct(15, 10), 50)
  assert.equal(deltaPct(5, 10), -50)
  assert.equal(deltaPct(0, 0), 0)
  assert.equal(deltaPct(4, 0), null)
})

test("engagementPerPost é interações por post, não posts por usuário", () => {
  assert.equal(engagementPerPost(50, 10), 5)
  assert.equal(engagementPerPost(10, 0), 0)
})

test("mongoDateExpr usa $convert tolerante, nunca $dateFromString com argumento errado", () => {
  assert.deepEqual(mongoDateExpr("$lastSeen"), {
    $convert: { input: "$lastSeen", to: "date", onError: null, onNull: null },
  })
  assert.deepEqual(mongoDateExpr("$createdAt"), {
    $convert: { input: "$createdAt", to: "date", onError: null, onNull: null },
  })
  assert.equal(JSON.stringify(mongoDateExpr("$createdAt")).includes("dateFromString"), false)
})

test("fillDailySeries preenche dias sem dados com zero", () => {
  const series = fillDailySeries(
    [{ date: "2026-12-24", count: 2 }],
    [{ date: "2026-12-25", count: 3 }],
    3,
    new Date("2026-12-25T12:00:00.000Z")
  )
  assert.deepEqual(series, [
    { date: "2026-12-23", users: 0, posts: 0 },
    { date: "2026-12-24", users: 2, posts: 0 },
    { date: "2026-12-25", users: 0, posts: 3 },
  ])
})
