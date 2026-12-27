import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deal, capacity, legal, play, promote, solve, score, type Board } from '../src/game.ts'
import { deals } from '../src/deals.ts'
import { Session, challenge, daily, levels, saveKey } from '../src/session.ts'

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
  for (const [tier, bank] of deals.entries())
    for (const seed of bank) {
      const s = new Session()
      s.begin({ seed, level: levels[tier], mode: 'Classic' })
      win(s)
      assert.equal(score(s.board), 52)
    }
})

for (const auto of [true, false]) {
  test(`following hints solves all 600 rated deals with auto-play ${auto ? 'on' : 'off'}`, () => {
    const s = new Session()
    s.prefs.auto = auto
    for (const [tier, bank] of deals.entries()) {
      for (const seed of bank) {
        s.begin({ seed, level: levels[tier], mode: 'Classic' })
        const seen = new Set<string>()
        while (!s.round.won) {
          const key = JSON.stringify(s.board)
          assert.ok(!seen.has(key), 'Hint loop on deal ' + seed)
          seen.add(key)
          const move = s.hint()
          assert.ok(move && s.commit(move), 'No valid hint on deal ' + seed)
        }
        assert.equal(score(s.board), 52)
      }
    }
  })
}

test('hints follow history, changed preferences and alternate play', () => {
  const s = new Session()
  const first = s.hint()!
  assert.deepEqual(s.hint(), first)
  assert.ok(s.commit(first))
  const second = s.hint()
  s.round.cursor--
  assert.deepEqual(s.hint(), first)
  s.round.cursor++
  assert.deepEqual(s.hint(), second)
  s.round.cursor--
  s.prefs.auto = false
  assert.ok(s.commit({ from: 0, to: 8, count: 1 }))
  assert.ok(legal(s.board, s.hint()!))
  assert.equal(s.round.history.length, 2)
})

test('Finish records one action and stops at a challenge goal', () => {
  const s = new Session()
  assert.deepEqual(s.finish(), [])
  assert.equal(s.round.actions, 0)
  const board: Board = Array.from({ length: 16 }, () => [])
  for (let i = 51; i >= 0; i--) board[i % 4].push(i)
  s.round.history = [board]
  s.round.actions = 64
  assert.equal(s.finish().length, 52)
  assert.equal(s.round.actions, 65)
  assert.equal(s.data.stats.bestMoves, 65)
  assert.equal(s.round.history.length, 2)
  assert.equal(s.data.stats.wins, 1)
  assert.deepEqual(s.finish(), [])
  assert.equal(s.data.stats.wins, 1)
  s.begin(challenge(0))
  s.round.history = [board]
  assert.equal(s.finish().length, 12)
  assert.equal(score(s.board), 12)
  assert.deepEqual(s.data.stars, [0])
  assert.equal(s.round.actions, 1)
})

test('legacy saves survive clock updates and reject stale writes', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const legacy = new Session()
  legacy.data.coins = 300
  assert.ok(legacy.commit({ from: 0, to: 8, count: 1 }))
  storage.set(saveKey, JSON.stringify({ ...legacy.data, revision: undefined }))
  const first = new Session()
  const second = new Session()
  assert.deepEqual(first.board, legacy.board)
  first.round.elapsed = 5000
  assert.equal(first.save('clock'), 'saved')
  assert.equal(second.isStale(), false)
  assert.equal(second.save('clock'), 'unchanged')
  assert.equal(new Session().round.elapsed, 5000)
  second.prefs.quick = false
  assert.equal(second.save(), 'saved')
  assert.equal(first.isStale(), true)
  assert.equal(first.save('clock'), 'conflict')
  assert.equal(first.save(), 'conflict')
  const restored = new Session()
  assert.equal(restored.prefs.quick, false)
  assert.equal(restored.data.coins, 300)
  assert.equal(restored.round.elapsed, 5000)
  restored.begin(restored.round.game, true)
  assert.equal(restored.save(), 'saved')
  assert.equal(new Session().round.elapsed, 0)
})
