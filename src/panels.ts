import { icon, pip, type Icon } from './art.ts'
import { ranks, suits, score } from './game.ts'
import { levels, themes, dateKey, packs, type Game, type Preferences, type Session } from './session.ts'

export const time = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((x) => String(x).padStart(2, '0')).join(':')
export const button = (action: string, text: string, cls = '', symbol?: Icon) =>
  `<button class="${cls}" data-action="${action}">${symbol ? icon(symbol) : ''}${text}</button>`
export const tool = (action: string, text: string, symbol: Icon) =>
  `<button data-action="${action}" title="${text}" aria-label="${text}">${icon(symbol)}</button>`

export function objective(g: Game) {
  if (g.mode === 'Classic' || g.goal.kind === 'win') return 'Complete all four foundations'
  if (g.goal.kind === 'collect') return `Send ${g.goal.amount} cards to the foundations`
  return `Build ${suits[g.goal.index]} through ${ranks[g.goal.amount - 1]}`
}

function tabs(active: string) {
  return (
    '<div class="tabs">' +
    [
      ['new', 'Classic'],
      ['daily', 'Daily'],
      ['stars', 'Star Club'],
    ]
      .map(([id, t]) => button(id, t, id === active ? 'active' : ''))
      .join('') +
    '</div>'
  )
}
export function difficulty(s: Session) {
  const { game, actions, won } = s.round
  const message = actions && !won
    ? 'Choosing a level starts a new deal. ' + (game.mode === 'Classic'
      ? 'Leaving this game counts as a loss.'
      : 'Your current challenge progress will be lost.')
    : 'Choose a level to start a new deal.'
  return (
    `<p>${message}</p><div class="choices">${levels
      .map((level, i) =>
        button('level-' + i, level, 'row' + (game.level === level ? ' current' : ''), 'right'),
      )
      .join('')}
      ${button('random', 'Random', 'row', 'new')}</div>`
  )
}
export function classic(s: Session) {
  return (
    tabs('new') +
    '<h3>Choose difficulty</h3>' +
    difficulty(s) +
    `<h3>Play a numbered deal</h3>
    <form><input type="number" min="1" max="999999999" required aria-label="Deal number" placeholder="1 – 999999999"><button class="gold">Play</button></form>
    <p>Each number shuffles a unique local game. Rated deals have verified solutions.</p>`
  )
}
export function calendar(session: Session, month: Date) {
  const year = month.getFullYear(),
    m = month.getMonth()
  const first = new Date(year, m, 1)
  const days = new Date(year, m + 1, 0).getDate()
  const today = new Date()
  const { dates, coins } = session.data
  const count = dates.filter((d) => d.startsWith(dateKey(first).slice(0, 7))).length
  let html =
    tabs('daily') +
    `<div class="month">${year === 1970 && m === 0 ? '<i></i>' : tool('prev', 'Previous month', 'left')}
    <b>${first.toLocaleString('en', { month: 'long', year: 'numeric' })}</b>
    ${month < new Date(today.getFullYear(), today.getMonth(), 1) ? tool('next', 'Next month', 'right') : '<i></i>'}</div>
    <div class="calendar">${[...'SMTWTFS'].map((day) => '<small>' + day + '</small>').join('')}${'<i></i>'.repeat(first.getDay())}`
  for (let i = 1; i <= days; i++) {
    const d = new Date(year, m, i)
    const done = dates.includes(dateKey(d))
    html += `<button data-action="day-${i}" class="${done ? 'done' : ''} ${dateKey(d) === dateKey(today) ? 'today' : ''}" ${d > today ? 'disabled' : ''}>${i}${done ? '✓' : ''}</button>`
  }
  return (
    html +
    `</div><h3>${count} / ${days} complete · ${coins} coins</h3>
    <p>Earn 100 coins per day and 500 extra for the whole month. Choose a date to see its goal.</p>
    ${button('today', 'Today’s challenge', 'gold wide')}`
  )
}
export function stars(s: Session) {
  const earned = s.data.stars
  return (
    tabs('stars') +
    `<h3>★ ${earned.length} of 18 stars earned</h3>` +
    packs
      .map((title, i) => {
        if (earned.length < i * 4) return `<p>${title} · Unlock with ${i * 4} stars</p>`
        return (
          `<h3>${title}</h3><div class="pack">` +
          Array.from({ length: 6 }, (_, j) => {
            const index = i * 6 + j
            return button(
              'star-' + index,
              earned.includes(index) ? '★' : String(index + 1),
              earned.includes(index) ? 'done' : '',
            )
          }).join('') +
          '</div>'
        )
      })
      .join('') +
    '<p>Complete each goal to earn a star and unlock more packs.</p>'
  )
}
export function preview(game: Game) {
  const intro =
    game.mode === 'Daily'
      ? game.date
      : game.mode === 'Stars'
        ? 'Challenge ' + (game.index + 1)
        : 'Classic'
  return `<h3>${intro} · ${game.level}</h3><p class="objective">${objective(game)}.</p>
    ${button('begin', 'Start game', 'gold wide')}`
}
export function settings(prefs: Preferences) {
  const options = {
    auto: 'Auto-play safe cards to foundations',
    quick: 'Single tap to move',
    large: 'Large print',
    timer: 'Show timer',
    sound: 'Sound effects',
    motion: 'Card animations',
  } as const satisfies Record<Exclude<keyof Preferences, 'theme'>, string>
  return (
    '<h3>Table theme</h3><div class="themes">' +
    themes
      .map((theme, i) => button('theme-' + i, theme, prefs.theme === theme ? 'active' : ''))
      .join('') +
    '</div>' +
    Object.entries(options)
      .map(
        ([key, text]) =>
          `<label class="row">${text}<input type="checkbox" data-pref="${key}" ${prefs[key as keyof Preferences] ? 'checked' : ''}></label>`,
      )
      .join('') +
    button('done', 'Done', 'wide gold')
  )
}
export function statistics(s: Session) {
  const { stats: v, coins, dates, stars } = s.data
  const total = v.wins + v.losses
  const rows = [
    ['Games finished', total],
    ['Wins', v.wins],
    ['Win rate', total ? Math.round((100 * v.wins) / total) + '%' : '—'],
    ['Current streak', v.streak],
    ['Best streak', v.longest],
    ['Best time', v.bestTime ? time(v.bestTime) : '—'],
    ['Fewest moves', v.bestMoves || '—'],
    ['Daily wins', dates.length],
    ['Coins', coins],
    ['Stars', stars.length],
  ]
  return (
    '<h3>Classic</h3>' +
    rows
      .map(
        ([k, v], i) => (i === 7 ? '<h3>Challenges</h3>' : '') + `<div class="row">${k}<b>${v}</b></div>`,
      )
      .join('') +
    '<p>Leaving a started classic game for another deal counts as a loss.</p>'
  )
}
export const rules = `
  <div class="symbols">${[3, 2, 0, 1].map(pip).join('')}</div>
  <h3>Build the foundations</h3><p>Move all 52 cards to the four suit spaces at the top right, from ace through king. Each card there earns one point. Foundation moves are final unless you undo.</p>
  <h3>Arrange the columns</h3><p>Stack cards one rank lower in alternating colors. Any card can start an empty column. Park one exposed card in each of the four free cells at the top left.</p>
  <h3>Move a sequence</h3><p>Drag a descending run by its top card. Its maximum length is (empty cells + 1) × 2 per empty column, excluding the destination. With two empty cells and one spare column you can move six cards.</p>
  <h3>Controls</h3><p>Tap for an automatic move or turn off single tap to select a card and then its destination. With single tap on, tap a highlighted card to follow the hint. Safe cards move home automatically by default. Change both in Settings.</p><p>Use arrows to navigate, Space to play, Z to undo, Y to redo, H for a hint and Escape to cancel or pause. Tap the clock to pause. Moves count player actions, including replayed moves. Finish counts as one move.</p>`
export function victory(s: Session) {
  const r = s.round
  const prize =
    r.game.mode === 'Daily'
      ? 'Daily challenge complete'
      : r.game.mode === 'Stars'
        ? '★ Star challenge complete'
        : 'All four suits complete'
  return `<div class="symbols">${[3, 2, 0, 1].map(pip).join('')}</div><h3>${prize}</h3>
    <p>${time(r.elapsed)} · ${r.actions} moves · ${r.hints} hints · Score ${score(s.board)}</p>
    ${button('new', 'New Game', 'gold wide', 'new')}${button('restart', 'Play again', 'wide', 'restart')}`
}
