import {
  deal, finishMoves, hintPath, legal, moves, play, positionKey, score, type Board, type Move,
} from './game.ts'
import { deals } from './deals.ts'

export const levels = ['Easy', 'Medium', 'Hard', 'Expert', 'Master'] as const
export const themes = ['Garden', 'Lagoon', 'Twilight', 'Evergreen'] as const
export const packs = ['First light', 'Coral coast', 'Royal garden'] as const
type Goal =
  | { kind: 'win' }
  | { kind: 'collect'; amount: number }
  | { kind: 'suit'; index: number; amount: number }
type Level = (typeof levels)[number] | 'Random' | 'Numbered'
export type Game = { seed: number; level: Level } & (
  | { mode: 'Classic' }
  | { mode: 'Daily'; date: string; goal: Goal }
  | { mode: 'Stars'; index: number; goal: Goal }
)
export type Preferences = {
  theme: (typeof themes)[number]
  auto: boolean
  quick: boolean
  sound: boolean
  large: boolean
  timer: boolean
  motion: boolean
}
export type Round = {
  game: Game
  history: Board[]
  cursor: number
  elapsed: number
  actions: number
  hints: number
  won: boolean
}
function newRound(game: Game): Round {
  return { game, history: [deal(game.seed)], cursor: 0, elapsed: 0, actions: 0, hints: 0, won: false }
}
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function daily(date: Date): Game {
  const id = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
  const tier = id % 5
  const goal: Goal =
    id % 3 === 0
      ? { kind: 'win' }
      : id % 3 === 1
        ? { kind: 'collect', amount: 16 + tier * 6 }
        : { kind: 'suit', index: id % 4, amount: 7 + tier }
  return {
    mode: 'Daily',
    date: dateKey(date),
    seed: deals[tier][Math.floor(id / 5) % 120],
    level: levels[tier],
    goal,
  }
}
export function challenge(index: number): Game {
  const tier = Math.min(4, Math.floor(index / 4))
  const goal: Goal =
    index % 3 === 2
      ? { kind: 'win' }
      : index % 3 === 0
        ? { kind: 'collect', amount: 12 + index * 2 }
        : { kind: 'suit', index: index % 4, amount: 6 + tier }
  return { mode: 'Stars', index, seed: deals[tier][119 - index], level: levels[tier], goal }
}

function fresh() {
  return {
    version: 2,
    revision: 0,
    round: newRound({ seed: deals[0][0], level: levels[0], mode: 'Classic' }),
    prefs: {
      theme: 'Garden',
      auto: true,
      quick: true,
      sound: true,
      large: false,
      timer: true,
      motion: true,
    } as Preferences,
    stats: { wins: 0, losses: 0, streak: 0, longest: 0, bestTime: 0, bestMoves: 0 },
    dates: [] as string[],
    stars: [] as number[],
    bonuses: [] as string[],
    coins: 0,
  }
}
type Save = ReturnType<typeof fresh>
export const saveKey = 'garden-freecell.v1'
export type SaveKind = 'game' | 'clock'

function validBoard(b: Board) {
  return (
    Array.isArray(b) &&
    b.length === 16 &&
    b.every(
      (pile, i) =>
        Array.isArray(pile) &&
        (i < 8 || i >= 12 || pile.length <= 1) &&
        pile.every((c, j) => Number.isInteger(c) && c >= 0 && c < 52 && (i < 12 || c === 4 * j + i - 12)),
    ) &&
    new Set(b.flat()).size === 52 &&
    b.flat().length === 52
  )
}

function validGame(game: Game) {
  if (!Number.isSafeInteger(game.seed) || game.seed < 1 || game.seed > 999999999) return false
  switch (game.mode) {
    case 'Classic':
      return [...levels, 'Numbered', 'Random'].includes(game.level)
    case 'Daily': {
      const date = new Date(game.date + 'T12:00:00')
      if (!Number.isFinite(date.getTime()) || date.getFullYear() < 1970) return false
      return JSON.stringify(daily(date)) === JSON.stringify(game)
    }
    case 'Stars':
      return (
        Number.isInteger(game.index) &&
        game.index >= 0 &&
        game.index < 18 &&
        JSON.stringify(challenge(game.index)) === JSON.stringify(game)
      )
    default:
      return false
  }
}

function readSave(): Save | undefined {
  const raw = localStorage.getItem(saveKey)
  if (!raw) return
  try {
    const data = JSON.parse(raw) as Save
    if (!data || typeof data !== 'object') return
    if (!Number.isSafeInteger(data.revision) || data.revision < 0) data.revision = 0
    return data
  } catch {
    return
  }
}

function restore(): Save {
  const defaults = fresh()
  try {
    const data = readSave()
    if (!data) return defaults
    defaults.revision = data.revision
    const { round: r, prefs, stats, dates, stars, bonuses, coins } = data
    const counters = [
      r.elapsed,
      r.hints,
      r.actions,
      coins,
      ...Object.keys(defaults.stats).map((k) => stats[k as keyof typeof stats]),
    ]
    if (
      !validGame(r.game) ||
      !Array.isArray(r.history) ||
      !Number.isInteger(r.cursor) ||
      !r.history[r.cursor] ||
      !r.history.every(validBoard) ||
      typeof r.won !== 'boolean' ||
      !themes.includes(prefs.theme) ||
      Object.keys(defaults.prefs).some(
        (k) => k !== 'theme' && typeof prefs[k as keyof Preferences] !== 'boolean',
      ) ||
      ![dates, bonuses].every(
        (list) => Array.isArray(list) && list.every((item) => typeof item === 'string'),
      ) ||
      !Array.isArray(stars) ||
      !stars.every((i) => Number.isInteger(i) && i >= 0 && i < 18) ||
      !counters.every((n) => Number.isFinite(n) && n >= 0)
    )
      return defaults
    // Upgrade the previous opening deal only if the player never made a move.
    if (!data.version && r.game.mode === 'Classic' && r.game.seed === 10019 && !r.actions && !stats.wins && !stats.losses) {
      data.round = defaults.round
    }
    data.version = defaults.version
    return data
  } catch {
    return defaults
  }
}

export class Session {
  data = restore()
  private savedRound = this.data.round
  // History snapshots are immutable. Undo and redo can reuse their exact solution steps.
  private plans = new WeakMap<Board, { auto: boolean; path: Move[]; index: number }>()
  get round() {
    return this.data.round
  }
  get board() {
    return this.round.history[this.round.cursor]
  }
  get prefs() {
    return this.data.prefs
  }

  isStale() {
    try {
      return (readSave()?.revision ?? 0) !== this.data.revision
    } catch {
      return false
    }
  }

  save(kind: SaveKind = 'game') {
    try {
      const stored = readSave()
      if ((stored?.revision ?? 0) !== this.data.revision) return 'conflict'
      // Timer updates alone shouldn't invalidate a second copy of the same position.
      if (kind === 'clock') {
        if (!stored?.round || stored.round.elapsed >= this.round.elapsed) return 'unchanged'
        stored.round.elapsed = this.round.elapsed
        localStorage.setItem(saveKey, JSON.stringify(stored))
      } else {
        // Keep the latest clock for this round without carrying it across a restart.
        const elapsed = stored?.round?.elapsed ?? 0
        if (this.round === this.savedRound && !this.round.won && Number.isFinite(elapsed))
          this.round.elapsed = Math.max(this.round.elapsed, elapsed)
        const revision = this.data.revision + 1
        localStorage.setItem(saveKey, JSON.stringify({ ...this.data, revision }))
        this.data.revision = revision
        this.savedRound = this.round
      }
      return 'saved'
    } catch {
      return 'unavailable'
    }
  }

  begin(game: Game, restart = false) {
    const { round: r, stats } = this.data
    if (!restart && r.game.mode === 'Classic' && r.actions && !r.won) {
      stats.losses++
      stats.streak = 0
    }
    this.data.round = newRound(game)
  }

  hint() {
    if (this.round.won) return
    const { auto } = this.prefs
    let plan = this.plans.get(this.board)
    if (plan?.auto !== auto) {
      plan = { auto, path: hintPath(this.board, auto), index: 0 }
      this.plans.set(this.board, plan)
    }
    const step = plan.path[plan.index]
    if (step) return step

    // A bounded search can fail. Don't suggest cycling through previous positions.
    const seen = new Set(this.round.history.slice(0, this.round.cursor + 1).map(positionKey))
    const available = moves(this.board).filter(
      (m) => !seen.has(positionKey(play(this.board, m, auto))),
    )
    return available.find((m) => m.to >= 12) ?? available.find((m) => m.to < 8) ?? available[0]
  }

  commit(move: Move, auto = this.prefs.auto) {
    if (this.round.won || !legal(this.board, move)) return false
    const next = play(this.board, move, auto)
    const plan = this.plans.get(this.board)
    if (plan?.auto === auto) {
      const step = plan.path[plan.index]
      if (step && step.from === move.from && step.to === move.to && step.count === move.count)
        this.plans.set(next, { ...plan, index: plan.index + 1 })
    }
    this.record(next)
    return true
  }

  finish() {
    const frames: Board[] = []
    if (this.round.won) return frames
    let board = this.board
    for (const move of finishMoves(board)) {
      board = play(board, move, false)
      frames.push(board)
      if (this.completed(board)) break
    }
    if (frames.length) this.record(board)
    return frames
  }

  private record(next: Board) {
    const r = this.round
    r.history.splice(++r.cursor, Infinity, next)
    r.actions++
    if (this.completed()) this.win()
  }

  completed(board = this.board) {
    const { game } = this.round
    if (game.mode === 'Classic' || game.goal.kind === 'win') return score(board) === 52
    if (game.goal.kind === 'collect') return score(board) >= game.goal.amount
    return board[12 + game.goal.index].length >= game.goal.amount
  }

  private win() {
    const { round: r, stats, stars, dates, bonuses } = this.data
    r.won = true
    const game = r.game
    if (game.mode === 'Classic') {
      stats.wins++
      stats.longest = Math.max(stats.longest, ++stats.streak)
      if (!stats.bestTime || r.elapsed < stats.bestTime) stats.bestTime = r.elapsed
      if (!stats.bestMoves || r.actions < stats.bestMoves) stats.bestMoves = r.actions
    }
    if (game.mode === 'Stars' && !stars.includes(game.index)) stars.push(game.index)
    if (game.mode === 'Daily' && !dates.includes(game.date)) {
      dates.push(game.date)
      this.data.coins += 100
      const month = game.date.slice(0, 7)
      const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
      if (!bonuses.includes(month) && dates.filter((d) => d.startsWith(month)).length === days) {
        bonuses.push(month)
        this.data.coins += 500
      }
    }
  }
}
