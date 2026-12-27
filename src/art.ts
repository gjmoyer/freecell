import { rank, ranks, suit, red } from './game.ts'

const icons = {
  clock: 'M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  stats: 'M3 20V10h4v10zM10 20V4h4v16zM17 20V7h4v13z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 5 2.25c-1 .75-2 1-2 2.75M12 17v.1',
  settings:
    'M10 2h4l.6 2.5 2.3 1.3 2.4-.7 2 3.5-1.8 1.8v3.2l1.8 1.8-2 3.5-2.4-.7-2.3 1.3L14 22h-4l-.6-2.5-2.3-1.3-2.4.7-2-3.5 1.8-1.8v-3.2L2.7 8.6l2-3.5 2.4.7 2.3-1.3z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  fullscreen: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  exit: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
  undo: 'M9 5L3 11l6 6M3 11h11q7 0 7 8',
  redo: 'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
  restart: 'M3 4v6h6M3.4 9a9 9 0 1 1 .6 8',
  hint: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 20h4M11 23h2',
  new: 'M3 7h4c4 0 6 10 10 10h4m-4-4 4 4-4 4M3 17h4q1 0 3-2M14 9q2-2 3-2h4m-4-4 4 4-4 4',
  close: 'M6 6l12 12M18 6 6 18',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  pause: 'M9 6v12M15 6v12',
  finish: 'M2 12l6 6L22 4M4 5l2 2M18 17l2 2',
  plus: 'M5 12h14M12 5v14',
}
export type Icon = keyof typeof icons
export function icon(key: Icon) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="${icons[key]}"/></svg>`
}
const paths = [
  'M49 62C46 84 6 83 5 56Q5 33 34 36C21 22 31 2 50 2C69 2 79 22 66 36Q95 33 95 56C94 83 54 84 51 62Q52 85 69 97H31Q48 85 49 62',
  'M50 0L90 50 50 100 10 50Z',
  'M50 96C37 76 2 55 2 30C2 0 34-4 50 19C66-4 98 0 98 30C98 55 63 76 50 96Z',
  'M50 1C38 20 4 36 4 59C4 83 36 90 48 68Q46 87 31 98H69Q54 87 52 68C64 90 96 83 96 59C96 36 62 20 50 1Z',
]
export function pip(s: number) {
  return `<svg viewBox="0 0 100 100" aria-hidden="true" fill="currentColor"><path d="${paths[s]}"/></svg>`
}
export function face(c: number) {
  const r = rank(c)
  const corner = `<span class="corner">${ranks[r]}${pip(suit(c))}</span>`
  const middle =
    r < 10
      ? pip(suit(c))
      : `<span class="court" style="background-position:${(r - 10) * 50}% center"></span>`
  return `<div class="face ${red(c) ? 'red' : ''}">${corner}${middle}${corner}</div>`
}
