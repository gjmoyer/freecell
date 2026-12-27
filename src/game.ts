export type Board = number[][] // columns 0–7, cells 8–11, foundations 12–15
export type Move = Readonly<{ from: number; to: number; count: number }>
export const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const suits = ['Clubs', 'Diamonds', 'Hearts', 'Spades'] as const
export const rank = (card: number) => Math.floor(card / 4)
export const suit = (card: number) => card % 4
export const red = (card: number) => [1, 2].includes(suit(card))
export const name = (card: number) => ranks[rank(card)] + ' of ' + suits[suit(card)]
export const score = (board: Board) => board.slice(12).reduce((n, p) => n + p.length, 0)
export const top = (pile: number[]) => pile[pile.length - 1]

export function deal(seed: number): Board {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  const board: Board = Array.from({ length: 16 }, () => [])
  for (let i = 0; i < 52; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor((seed / 2 ** 32) * deck.length)
    board[i % 8].push(deck[j])
    const last = deck.pop()!
    if (j < deck.length) deck[j] = last
  }
  return board
}

function fits(card: number, base: number) {
  return rank(card) + 1 === rank(base) && red(card) !== red(base)
}

export function runLength(pile: number[]) {
  let n = 1
  while (n < pile.length && fits(pile[pile.length - n], pile[pile.length - n - 1])) n++
  return Math.min(n, pile.length)
}

export function capacity(b: Board, to: number) {
  const empty = (pile: number[]) => !pile.length
  const cells = b.slice(8, 12).filter(empty).length
  const columns = b.slice(0, 8).filter(empty).length - Number(to < 8 && empty(b[to]))
  return (cells + 1) * 2 ** columns
}

export function legal(b: Board, { from, to, count }: Move) {
  if (!Number.isInteger(count) || !b[from] || !b[to]) return false
  if (from === to || from >= 12 || count < 1 || count > runLength(b[from])) return false
  const card = b[from][b[from].length - count]
  if (to >= 12) return count === 1 && suit(card) === to - 12 && rank(card) === b[to].length
  if (to >= 8) return count === 1 && !b[to].length
  return (!b[to].length || fits(card, top(b[to]))) && count <= capacity(b, to)
}

// Equivalent empty cells and columns need just one representative in the search.
export function moves(b: Board): Move[] {
  const result: Move[] = []
  const cell = b.findIndex((p, i) => i >= 8 && i < 12 && !p.length)
  const space = b.findIndex((p, i) => i < 8 && !p.length)
  for (let from = 0; from < 12; from++) {
    if (!b[from].length) continue
    const home = { from, to: 12 + suit(top(b[from])), count: 1 }
    if (legal(b, home)) result.push(home)
    for (let to = 0; to < 8; to++) {
      if (to === from || (!b[to].length && to !== space)) continue
      const max = Math.min(runLength(b[from]), capacity(b, to))
      for (let count = max; count >= 1; count--) {
        if (!b[to].length && count === b[from].length && from < 8) continue
        if (legal(b, { from, to, count })) result.push({ from, to, count })
      }
    }
    if (from < 8 && cell >= 0) result.push({ from, to: cell, count: 1 })
  }
  return result
}

function transfer(b: Board, { from, to, count }: Move) {
  b[to].push(...b[from].splice(-count))
}

export function promote(b: Board, finish = false) {
  const sequence: Move[] = []
  while (true) {
    const from = b.slice(0, 12).findIndex((p) => {
      if (!p.length) return false
      const c = top(p)
      // Keep a card available until neither opposite suit can need it as a base.
      return (
        b[12 + suit(c)].length === rank(c) &&
        (finish || b.slice(12).every((home, s) => red(s) === red(c) || home.length >= rank(c)))
      )
    })
    if (from < 0) return sequence
    const move = { from, to: 12 + suit(top(b[from])), count: 1 }
    transfer(b, move)
    sequence.push(move)
  }
}

export function play(board: Board, move: Move, auto = true) {
  if (!legal(board, move)) throw new RangeError('Illegal card move')
  const next = board.map((p) => p.slice())
  transfer(next, move)
  if (auto) promote(next)
  return next
}

export function finishMoves(board: Board) {
  const copy = board.map((p) => p.slice())
  const sequence = promote(copy, true)
  return score(copy) === 52 ? sequence : []
}

function value(b: Board) {
  let v = score(b) * 10
  for (let i = 0; i < 12; i++) {
    const p = b[i]
    if (!p.length) v += i < 8 ? 10 : 5
    for (let j = 1; j < p.length; j++) {
      if (fits(p[j], p[j - 1])) v += 3
      if (rank(p[j - 1]) === b[12 + suit(p[j - 1])].length) v -= 3
    }
  }
  return v
}

// Reordering columns or free cells doesn't change the available moves.
export function positionKey(b: Board) {
  const columns = b.slice(0, 8).map((p) => p.join('.')).sort().join('/')
  return columns + '|' + b.slice(8, 12).flat().sort().join('.')
}

export function solve(start: Board, limit = 1200, auto = true) {
  const seen = new Set<string>()
  const path: Move[] = []
  function search(b: Board): boolean {
    if (score(b) === 52) return true
    if (seen.size >= limit || path.length >= 90) return false
    const key = positionKey(b)
    if (seen.has(key)) return false
    seen.add(key)
    const options = moves(b)
      .filter(({ from, to, count }) => {
        // Splitting a built sequence between occupied columns rarely progresses.
        return to >= 12 || (!b[to].length && to < 8) || count === runLength(b[from])
      })
      .map((move) => {
        const next = play(b, move, auto)
        return { move, next, weight: value(next) }
      })
      .sort((a, b) => b.weight - a.weight)
    for (const option of options) {
      path.push(option.move)
      if (search(option.next)) return true
      path.pop()
      if (seen.size >= limit) break
    }
    return false
  }
  return { path: search(start) ? path : [], explored: seen.size }
}

export function hintPath(start: Board, auto: boolean) {
  const { path } = solve(start, 700)
  if (auto) return path
  // Show each safe promotion explicitly when the player moves cards home manually.
  let board = start
  return path.flatMap((move) => {
    board = play(board, move, false)
    return [move, ...promote(board)]
  })
}
