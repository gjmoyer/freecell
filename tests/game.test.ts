import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deal, capacity, legal, play, promote, solve, score, type Board } from '../src/game.ts'
import { deals } from '../src/deals.ts'
import { Session, challenge, daily } from '../src/session.ts'

test('shuffle is reproducible and preserves exactly one of every card', () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const b = deal(seed)
    assert.deepEqual(b, deal(seed))
    assert.deepEqual(
      b.slice(0, 8).map((p) => p.length),
      [7, 7, 7, 7, 6, 6, 6, 6],
    )
    assert.deepEqual(
      b.flat().sort((x, y) => x - y),
      Array.from({ length: 52 }, (_, i) => i),
    )
  }
})

test('sequence capacity excludes the destination column and occupied cells', () => {
  const b: Board = Array.from({ length: 16 }, () => [])
  b[0] = [20, 17, 12, 9]
  b[1] = [25]
  for (let i = 3; i < 11; i++) b[i] = [i + 26]
  const run = { from: 0, to: 1, count: 4 }
  assert.equal(capacity(b, 1), 4)
  assert.ok(legal(b, run))
  assert.equal(capacity(b, 2), 2)
  assert.ok(!legal(b, { ...run, to: 2 }))
  assert.ok(!legal(b, { ...run, to: 11 }))
  assert.deepEqual(play(b, run, false)[1], [25, 20, 17, 12, 9])
  assert.equal(b[0].length, 4)
  b[0] = [20, 19, 12, 9]
  assert.throws(() => play(b, run))
})

test('foundations are ordered, suit specific, and safe promotions keep needed cards available', () => {
  const b: Board = Array.from({ length: 16 }, () => [])
  b[0] = [4]
  b[12] = [0]
  assert.equal(promote(b).length, 0)
  assert.equal(legal(b, { from: 0, to: 13, count: 1 }), false)
  assert.equal(legal(b, { from: 0, to: 12, count: 1 }), true)
  b[1] = [1]
  b[2] = [2]
  assert.equal(promote(b).length, 3)
  assert.equal(score(b), 4)
})

function win(session: Session) {
  const { path } = solve(session.board, 300)
  assert.ok(path.length, 'Missing solution for ' + session.round.game.seed)
  for (const m of path) {
    assert.ok(session.commit(m))
    if (session.round.won) break
  }
  assert.ok(session.round.won)
}

test('daily and star rewards are credited once per challenge', () => {
  const s = new Session()
  for (let repeat = 0; repeat < 2; repeat++) {
    s.begin(daily(new Date(2026, 11, 26)))
    win(s)
    s.begin(challenge(0))
    win(s)
  }
  assert.equal(s.data.coins, 100)
  assert.deepEqual(s.data.stars, [0])
})
test('every difficulty-rated deal has a replayable legal solution', () => {
  assert.equal(new Set(deals.flat()).size, 600)
  for (const bank of deals)
    for (const seed of bank) {
      const s = new Session()
      s.begin({ seed, level: 'Test', mode: 'Classic' })
      win(s)
      assert.equal(score(s.board), 52)
    }
})
