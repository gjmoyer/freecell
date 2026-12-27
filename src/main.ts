import { legal, moves, score, solve, finishMoves, type Move } from './game.ts'
import { deals } from './deals.ts'
import { icon, pip } from './art.ts'
import { Session, challenge, daily, levels, themes, type Game, type Preferences } from './session.ts'
import { Table } from './table.ts'
import { celebrate } from './celebration.ts'
import {
  button,
  tool,
  objective,
  classic,
  difficulty,
  calendar,
  stars,
  preview,
  settings,
  statistics,
  rules,
  time,
  victory,
} from './panels.ts'

const byId = (id: string) => document.getElementById(id)!
const session = new Session()
const dialog = document.querySelector('dialog')!
const footer = document.querySelector('footer')!
const tools = byId('tools')
const notice = byId('notice')
let noticeTimer = 0
let month = new Date()
month.setDate(1)
let pending: Game
let audio: AudioContext | undefined
let finishTimer = 0
let started = false
let last = performance.now()
let lastSave = 0

function notify(message: string) {
  notice.textContent = message
  notice.classList.add('visible')
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => notice.classList.remove('visible'), 3000)
}
function save() {
  if (!session.save()) notify('Browser storage unavailable. Progress is temporary.')
  lastSave = performance.now()
}
function sound(win = false) {
  if (!session.prefs.sound || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
  } catch {
    return
  }
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  const t = audio.currentTime
  tone.type = 'triangle'
  tone.frequency.setValueAtTime(win ? 750 : 320, t)
  tone.frequency.exponentialRampToValueAtTime(win ? 1150 : 90, t + 0.065)
  gain.gain.setValueAtTime(0.05, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (win ? 0.55 : 0.08))
  tone.connect(gain).connect(audio.destination)
  tone.start()
  tone.stop(t + 0.6)
}
function tick() {
  const now = performance.now()
  if (started && !dialog.open && !session.round.won && !document.hidden) {
    session.round.elapsed += now - last
    byId('clock').textContent = time(session.round.elapsed)
    if (now - lastSave > 5000) save()
  }
  last = now
}
function show(title: string, body: string) {
  tick()
  table.clear()
  byId('panel').innerHTML =
    `<div class="heading"><h2 id="title">${title}</h2>${tool('close', 'Close', 'close')}</div>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector<HTMLElement>('.heading button')!.focus()
}
function close() {
  dialog.close()
  last = performance.now()
}
function header() {
  byId('logo').innerHTML = pip(3)
  byId('timer').insertAdjacentHTML('afterbegin', icon('clock'))
  byId('timer').insertAdjacentHTML('beforeend', icon('pause'))
  tools.innerHTML =
    tool('stats', 'Statistics', 'stats') +
    tool('settings', 'Settings', 'settings') +
    tool('help', 'How to play', 'help') +
    (document.fullscreenEnabled
      ? tool('full', 'Toggle fullscreen', document.fullscreenElement ? 'exit' : 'fullscreen')
      : '')
}

function render(animate = false) {
  const { round: r, prefs } = session
  document.body.dataset.theme = prefs.theme
  document.body.classList.toggle('large', prefs.large)
  byId('timer').hidden = !prefs.timer
  byId('timer').toggleAttribute('disabled', !!finishTimer)
  byId('clock').textContent = time(r.elapsed)
  byId('moves').textContent = String(r.actions)
  byId('score').textContent = String(score(session.board))
  const g = r.game
  const deal = byId('deal')
  if (g.mode === 'Classic') {
    deal.dataset.action = 'difficulty'
    deal.innerHTML = `Game #${g.seed}<span>Difficulty <b>${g.level}</b>${icon('right')}</span>`
    deal.title = 'Choose a difficulty for a new deal'
  } else {
    deal.dataset.action = 'new'
    deal.textContent = `${g.mode === 'Daily' ? 'Daily' : '★ ' + (g.index + 1)}  ·  ${objective(g)}`
    deal.title = 'New Game'
  }
  table.quick = prefs.quick
  table.motion = prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches
  table.render(session.board, animate)
  const finish = finishMoves(session.board).length > 0 && !r.won
  footer.innerHTML =
    button('new', 'New Game', 'gold', 'new') +
    button('restart', 'Restart', '', 'restart') +
    button('undo', 'Undo', '', 'undo') +
    (r.cursor < r.history.length - 1 ? button('redo', 'Redo', '', 'redo') : '') +
    (finish ? button('finish', 'Finish', 'gold', 'finish') : button('hint', 'Hint', '', 'hint'))
  footer.querySelector<HTMLButtonElement>('[data-action=undo]')!.disabled = !r.cursor || r.won
  footer.querySelector<HTMLButtonElement>('[data-action=hint]')?.toggleAttribute('disabled', r.won)
  footer.querySelectorAll('button').forEach((el) => (el.disabled ||= !!finishTimer))
}

function stopFinish() {
  clearInterval(finishTimer)
  finishTimer = 0
}

async function showWin() {
  if (table.motion && score(session.board) === 52) {
    await celebrate(byId('board'))
  }
  show('You won!', victory(session))
}

function commit(move: Move, auto = session.prefs.auto) {
  tick()
  if (!session.commit(move, auto)) return
  started = true
  notice.classList.remove('visible')
  sound(session.round.won)
  if (session.round.won) stopFinish()
  render(true)
  save()
  if (session.round.won) {
    void showWin()
  } else if (!moves(session.board).length) {
    show(
      'No more moves',
      '<p>Undo a move or try another deal.</p>' +
        button('undo', 'Undo', 'gold wide', 'undo') +
        button('new', 'New Game', 'wide'),
    )
  }
}
const table = new Table(
  byId('board'),
  (m) => {
    if (!finishTimer) commit(m)
  },
  notify,
)

function start(game: Game, restart = false) {
  stopFinish()
  session.begin(game, restart)
  started = false
  close()
  notice.classList.remove('visible')
  render()
  save()
}
function random(level = -1) {
  let seed: number
  do {
    seed =
      level < 0
        ? 1 + Math.floor(Math.random() * 999999999)
        : deals[level][Math.floor(Math.random() * deals[level].length)]
  } while (seed === session.round.game.seed)
  start({ mode: 'Classic', seed, level: levels[level] ?? 'Random' })
}
function hint() {
  const available = moves(session.board)
  const solution = solve(session.board, 700, session.prefs.auto)
  const choice =
    solution.path[0] ??
    available.find((m) => m.to >= 12) ??
    available.find((m) => m.to < 8) ??
    available[0]
  if (!choice) return notify('No moves left. Undo or restart this deal.')
  session.round.hints++
  table.hint(choice)
  save()
}
function history(direction: number) {
  const r = session.round
  if (r.won || !r.history[r.cursor + direction]) return
  close()
  r.cursor += direction
  render(true)
  save()
}
function pause() {
  if (!session.round.won)
    show(
      'Paused',
      `<p>Game #${session.round.game.seed} · ${time(session.round.elapsed)}</p>` +
        button('close', 'Resume', 'gold wide'),
    )
}
function action(id: string) {
  if (finishTimer) return
  const [command, n] = id.split('-')
  const index = Number(n)
  switch (command) {
    case 'close':
    case 'done':
      close()
      break
    case 'new':
      show('New Game', classic(session))
      break
    case 'difficulty':
      show('Choose difficulty', difficulty(session))
      break
    case 'random':
      random()
      break
    case 'level':
      random(index)
      break
    case 'restart':
      if (!session.round.actions || session.round.won) return start(session.round.game, true)
      show(
        'Restart deal?',
        '<p>Reset the board, timer and moves for this deal.</p>' +
          button('confirm', 'Restart', 'gold wide', 'restart') +
          button('close', 'Cancel', 'wide'),
      )
      break
    case 'confirm':
      start(session.round.game, true)
      break
    case 'undo':
      history(-1)
      break
    case 'redo':
      history(1)
      break
    case 'hint':
      hint()
      break
    case 'pause':
      pause()
      break
    case 'stats':
      show('Statistics', statistics(session))
      break
    case 'help':
      show('How to play', rules)
      break
    case 'theme':
      session.prefs.theme = themes[index]
      render()
      save()
      action('settings')
      break
    case 'settings':
      show('Settings', settings(session.prefs))
      break
    case 'prev':
    case 'next':
      month.setMonth(month.getMonth() + (command === 'prev' ? -1 : 1))
      action('daily')
      break
    case 'daily':
      show('Daily Challenges', calendar(session, month))
      break
    case 'stars':
      show('Star Club', stars(session))
      break
    case 'day':
    case 'today':
    case 'star':
      pending =
        command === 'star'
          ? challenge(index)
          : daily(
              command === 'today' ? new Date() : new Date(month.getFullYear(), month.getMonth(), index),
            )
      show(
        command === 'star' ? 'Star Club' : 'Daily Challenge',
        preview(pending) + button(command === 'star' ? 'stars' : 'daily', 'Back', 'wide'),
      )
      break
    case 'begin':
      start(pending)
      break
    case 'full':
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => notify('Fullscreen unavailable.'))
      break
    case 'finish': {
      const queue = finishMoves(session.board)
      finishTimer = window.setInterval(
        () => {
          const move = queue.shift()
          if (move && legal(session.board, move)) commit(move, false)
          else stopFinish()
        },
        table.motion ? 110 : 20,
      )
      break
    }
  }
}

document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-action]')
  if (el) action(el.dataset.action!)
  else if (e.target === dialog) close()
  else if (!(e.target as Element).closest('#board')) table.clear()
})
dialog.addEventListener('submit', (e) => {
  e.preventDefault()
  const seed = dialog.querySelector('input')!.valueAsNumber
  const tier = deals.findIndex((bank) => bank.includes(seed))
  start({ mode: 'Classic', seed, level: levels[tier] ?? 'Numbered' })
})
dialog.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement
  const pref = el.dataset.pref as Exclude<keyof Preferences, 'theme'>
  if (!pref) return
  session.prefs[pref] = el.checked
  render()
  save()
})
dialog.addEventListener('close', () => {
  last = performance.now()
})
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.altKey || e.repeat || finishTimer || session.round.won) return
  if (e.key === 'Escape' && !(e.target as Element).closest('#board')) return pause()
  const key = e.key.toLowerCase()
  if (key === 'z' || key === 'y' || (key === 'h' && !e.metaKey && !e.ctrlKey)) {
    e.preventDefault()
    action(key === 'h' ? 'hint' : key === 'y' || e.shiftKey ? 'redo' : 'undo')
  }
})
document.addEventListener('fullscreenchange', () => {
  byId('timer')
    .querySelectorAll('svg')
    .forEach((s) => s.remove())
  header()
})
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  save()
})
window.addEventListener('pagehide', save)
header()
started = !!session.round.actions
render()
if (session.round.won) show('You won!', victory(session))
setInterval(tick, 250)
