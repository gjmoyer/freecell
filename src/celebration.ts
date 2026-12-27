import { face } from './art.ts'

// Deal the foundations into four fans, then sweep them off the table in a wave.
export async function celebrate(board: HTMLElement) {
  const scene = document.createElement('dialog')
  scene.className = 'celebration'
  scene.setAttribute('aria-label', 'You won!')
  scene.innerHTML = `<div aria-hidden="true">✦ <strong>You won!</strong> ✦</div>
    <button aria-label="Skip celebration"><span>Skip ›</span></button>`

  const origins = [...board.querySelectorAll<HTMLElement>('.home')].map(pile => ({
    suit: Number(pile.dataset.pile) - 12,
    rect: pile.getBoundingClientRect(),
  }))
  const flights: Animation[] = []
  for (const [row, { suit, rect }] of origins.entries()) {
    for (let i = 0; i < 13; i++) {
      const card = document.createElement('span')
      card.className = 'card'
      card.setAttribute('aria-hidden', 'true')
      card.innerHTML = face((12 - i) * 4 + suit)
      scene.append(card)

      const offset = (i - 6) / 6
      const x = 50 + 35 * offset
      const y = 33 + row * 12 + 9 * offset ** 2
      const tilt = 17 * offset
      const fan = `translate(${x}vw, ${y}dvh) rotate(${tilt}deg)`
      const delay = 220 + row * 270 + i * 62
      const duration = 4100 + i * 50 + row * 95 - delay
      flights.push(card.animate([
        {
          transform: `translate(${rect.x + rect.width / 2}px, ${rect.y + rect.height / 2}px)`,
          easing: 'ease-out',
        },
        {
          offset: 440 / duration,
          transform: `translate(${x}vw, ${y - 9}dvh) rotate(${tilt - 32}deg)`,
          easing: 'ease-in-out',
        },
        { offset: 830 / duration, transform: fan },
        { offset: 1 - 650 / duration, transform: fan, easing: 'ease-in' },
        { transform: `translate(${x + offset * 12}vw, 130dvh) rotate(${tilt * 7}deg)` },
      ], { delay, duration, fill: 'forwards' }))
    }
  }

  const closed = new Promise<void>(resolve => {
    scene.addEventListener('close', () => resolve(), { once: true })
  })
  scene.addEventListener('click', () => scene.close())
  document.body.append(scene)
  scene.showModal()
  try {
    await Promise.race([closed, Promise.all(flights.map(flight => flight.finished))])
  } finally {
    scene.close()
    scene.remove()
  }
}
