import { legal, moves, name, runLength, suits, type Board, type Move } from './game.ts'
import { face, pip } from './art.ts'

type Pick = PickSource & { index: number }
type PickSource = { from: number; count: number }
type Drag = { startX: number; startY: number; source: Pick; ghost?: HTMLElement; dx: number; dy: number }
const order = [8, 9, 10, 11, 15, 14, 12, 13, 0, 1, 2, 3, 4, 5, 6, 7]
const pileAt = (el: Element | null) => el?.closest<HTMLElement>('[data-pile]')
const cardAt = (el: Element | null) => el?.closest<HTMLElement>('.card')
const label = (i: number) =>
  i < 8 ? 'Column ' + (i + 1) : i < 12 ? 'Free cell ' + (i - 7) : suits[i - 12] + ' foundation'

export class Table {
  private piles: HTMLElement[] = []
  private selected?: Pick
  private drag?: Drag
  private mutedClick = false
  private hintTimer = 0
  private hinted?: Move
  private board: Board = []
  private node: HTMLElement
  private commit: (m: Move) => void
  private notify: (text: string) => void
  quick = true
  motion = true

  constructor(node: HTMLElement, commit: (m: Move) => void, notify: (text: string) => void) {
    this.node = node
    this.commit = commit
    this.notify = notify
    for (const i of order) {
      const pile = document.createElement('div')
      pile.dataset.pile = String(i)
      pile.className = 'pile ' + (i < 8 ? 'column' : i < 12 ? 'cell' : 'home')
      pile.innerHTML = `<div class="slot">${i < 8 ? '' : i < 12 ? '<i></i>' : pip(i - 12)}</div>`
      node.append(pile)
      this.piles[i] = pile
    }
    node.addEventListener('pointerdown', (e) => this.down(e))
    node.addEventListener('pointermove', (e) => this.move(e))
    node.addEventListener('pointerup', (e) => this.up(e))
    node.addEventListener('pointercancel', () => this.clear())
    node.addEventListener('click', (e) => {
      if (this.mutedClick && e.detail) return
      const pile = pileAt(e.target as Element)
      if (pile) this.tap(Number(pile.dataset.pile), cardAt(e.target as Element))
    })
    node.addEventListener('keydown', (e) => this.key(e))
    new ResizeObserver(() => this.layout()).observe(node)
  }

  render(board: Board, animate = false) {
    const focused = pileAt(document.activeElement)
    const positions = new Map<string, DOMRect>()
    if (animate && this.motion) {
      // During a drop, measure the dragged copies instead of their dimmed originals.
      this.node
        .querySelectorAll<HTMLElement>('.card:not(.held)')
        .forEach((el) => positions.set(el.dataset.id!, el.getBoundingClientRect()))
    }
    this.clear()
    this.board = board
    board.forEach((pile, i) => {
      const el = this.piles[i]
      el.style.setProperty('--size', String(pile.length))
      el.querySelectorAll('.card').forEach((c) => c.remove())
      el.setAttribute('aria-label', label(i) + (pile.length ? '' : ', empty'))
      el.tabIndex = pile.length ? -1 : 0
      el.setAttribute('role', 'group')
      pile.forEach((card, index) => {
        const button = document.createElement('button')
        button.className = 'card'
        button.dataset.id = String(card)
        button.dataset.index = String(index)
        button.setAttribute('aria-label', name(card) + ', ' + label(i))
        button.tabIndex = index === pile.length - 1 ? 0 : -1
        button.innerHTML = face(card)
        el.append(button)
      })
    })
    this.layout()
    if (focused && this.node.contains(focused)) this.focusPile(focused)
    if (positions.size) {
      this.node.querySelectorAll<HTMLElement>('.card').forEach((el) => {
        const before = positions.get(el.dataset.id!)
        if (!before || !before.width || el.hidden) return
        const after = el.getBoundingClientRect()
        const x = before.x - after.x,
          y = before.y - after.y
        if (!x && !y) return
        el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], {
          duration: 160,
          easing: 'ease-out',
        })
      })
    }
  }

  private layout() {
    const rect = this.piles[0].getBoundingClientRect()
    const h = this.piles[0].firstElementChild!.getBoundingClientRect().height
    const longest = Math.max(1, ...this.board.slice(0, 8).map((p) => p.length - 1))
    const gap = Math.min(
      Math.max(rect.width * 0.32, Math.min(rect.height * 0.135, rect.width * 0.88)),
      (rect.height - h) / Math.max(6, longest),
    )
    this.node.style.setProperty('--step', gap + 'px')
    const index = Math.min(rect.width * 0.235, gap * 0.74)
    this.node.style.setProperty('--index', index + 'px')
    this.piles.forEach((pile, i) => {
      pile.querySelectorAll<HTMLElement>('.card').forEach((el, j) => {
        el.style.top = (i >= 12 ? 0 : j * gap) + 'px'
        el.hidden = i >= 12 && j < this.board[i].length - 1
      })
    })
  }

  private pick(from: number, el?: HTMLElement | null): Pick | undefined {
    const p = this.board[from]
    if (from >= 12 || !p.length) return
    const index = el ? Number(el.dataset.index) : p.length - 1
    return { from, index, count: p.length - index }
  }

  private tap(from: number, el?: HTMLElement | null) {
    const pick = this.pick(from, el)
    if (this.selected) {
      const move = { ...this.selected, to: from }
      this.clear()
      if (move.from === from) return
      if (legal(this.board, move)) return this.commit(move)
      this.notify('Choose an opposite color one rank higher or an empty space.')
      return
    }
    const hinted = this.hinted
    this.clear()
    if (!pick) return
    if (this.quick && hinted?.from === from && pick.count <= hinted.count)
      return this.commit(hinted)
    if (pick.count > runLength(this.board[from])) {
      this.notify('Select a descending run of alternating colors.')
      return
    }
    const choices = moves(this.board).filter((m) => m.from === from && m.count === pick.count)
    if (this.quick && choices.length) {
      const best = choices.find((m) => m.to >= 12) ?? choices.find((m) => m.to < 8) ?? choices[0]
      return this.commit(best)
    }
    this.selected = pick
    this.mark(pick)
  }

  private mark(source: PickSource, hint?: number) {
    const { from, count } = source
    const cards = [...this.piles[from].querySelectorAll('.card')].slice(-count)
    for (const c of cards) c.classList.add(hint === undefined ? 'selected' : 'hinted')
    this.piles.forEach((el, to) => {
      if (hint === to) el.classList.add('target')
      else if (hint === undefined && legal(this.board, { from, to, count })) el.classList.add('possible')
    })
  }

  hint(m: Move) {
    this.clear()
    this.hinted = m
    this.mark(m, m.to)
    this.notify(`Move ${name(this.board[m.from].at(-m.count)!)} to ${label(m.to).toLowerCase()}.`)
    this.hintTimer = window.setTimeout(() => this.clear(), 4000)
  }

  clear() {
    clearTimeout(this.hintTimer)
    this.hinted = undefined
    this.drag?.ghost?.remove()
    this.drag = undefined
    this.selected = undefined
    this.node
      .querySelectorAll('.selected,.possible,.target,.hinted,.held,.over')
      .forEach((el) => el.classList.remove('selected', 'possible', 'target', 'hinted', 'held', 'over'))
  }

  private down(e: PointerEvent) {
    if (e.button || !e.isPrimary) return
    clearTimeout(this.hintTimer)
    this.mutedClick = false
    const el = cardAt(e.target as Element)
    if (!el) return
    const from = Number(pileAt(el)!.dataset.pile)
    const source = this.pick(from, el)
    if (!source || source.count > runLength(this.board[from])) return
    const rect = el.getBoundingClientRect()
    this.drag = {
      startX: e.clientX,
      startY: e.clientY,
      source,
      dx: e.clientX - rect.x,
      dy: e.clientY - rect.y,
    }
    el.setPointerCapture(e.pointerId)
  }

  private move(e: PointerEvent) {
    const d = this.drag
    if (!d || !e.isPrimary) return
    const { source: s } = d
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return
      this.clear()
      this.drag = d
      this.mutedClick = true
      this.mark(s)
      const ghost = document.createElement('div')
      ghost.className = 'ghost'
      const pile = this.piles[s.from]
      const cards = [...pile.querySelectorAll<HTMLElement>('.card')].slice(-s.count)
      cards.forEach((card) => {
        const copy = card.cloneNode(true) as HTMLElement
        copy.style.top = parseFloat(card.style.top) - parseFloat(cards[0].style.top) + 'px'
        ghost.append(copy)
        card.classList.add('held')
      })
      this.node.append(ghost)
      d.ghost = ghost
    }
    d.ghost.style.transform = `translate(${e.clientX - d.dx}px,${e.clientY - d.dy}px)`
    this.node.querySelector('.over')?.classList.remove('over')
    pileAt(document.elementFromPoint(e.clientX, e.clientY))?.classList.add('over')
  }

  private up(e: PointerEvent) {
    if (!this.drag || !e.isPrimary) return
    const { source, ghost } = this.drag
    if (!ghost) {
      this.drag = undefined
      return
    }
    const target = pileAt(document.elementFromPoint(e.clientX, e.clientY))
    if (target) {
      const to = Number(target.dataset.pile)
      const m = { from: source.from, count: source.count, to }
      if (legal(this.board, m)) this.commit(m)
      else if (to !== source.from) this.notify('That move is unavailable.')
    }
    // A successful render clears the drag after measuring it. Clean up rejected drops too.
    if (this.drag) this.clear()
  }

  private focusPile(dest: HTMLElement) {
    const focus = dest.querySelector<HTMLElement>('.card:last-child') ?? dest
    focus.focus({ preventScroll: true })
  }

  private key(e: KeyboardEvent) {
    const pile = pileAt(e.target as Element)
    if (!pile) return
    const focused = Number(pile.dataset.pile)
    if (e.key === 'Escape') return this.clear()
    const activate = e.key === ' ' || e.key === 'Enter'
    if (!e.key.startsWith('Arrow') && !activate) return
    e.preventDefault()
    if (activate && e.repeat) return
    if (activate) return this.tap(focused, cardAt(e.target as Element))
    let pos = order.indexOf(focused)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      pos = (pos + (e.key === 'ArrowLeft' ? 15 : 1)) % 16
    else {
      const el = e.target as HTMLElement
      const next = e.key === 'ArrowUp' ? el.previousElementSibling : el.nextElementSibling
      if (pos >= 8 && next?.classList.contains('card')) return (next as HTMLElement).focus()
      pos = (pos + 8) % 16
    }
    this.focusPile(this.piles[order[pos]])
  }
}
