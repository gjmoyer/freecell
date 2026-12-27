import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {deal, play, solve} from '../src/game.ts'
import {deals} from '../src/deals.ts'

test('difficulty starts on Easy, switches deals and restores the chosen level', async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  await page.goto(new URL('../dist/FreeCell.html', import.meta.url).href)
  const control = page.locator('#deal')
  assert.match(await control.innerText(), /Easy/)

  for (const level of ['Medium', 'Hard', 'Expert', 'Master', 'Easy']) {
    await control.click()
    await page.getByRole('button', { name: level, exact: true }).click()
    await page.reload()
    assert.ok((await control.innerText()).includes(level))
  }
})

test('exposed cards stay opaque when hovered', async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference' })
  await page.goto(new URL('../dist/FreeCell.html', import.meta.url).href)

  for (const [width, height] of [[1366, 768], [3840, 2160]]) {
    await page.setViewportSize({ width, height })
    const cards = page.locator('.column .card:last-child')
    for (const card of await cards.all()) {
      await card.hover()
      const color = await card.evaluate(el => {
        // Inspect the first frame even if the browser has already advanced the transition.
        for (const animation of el.getAnimations()) {
          if (animation instanceof CSSTransition && animation.transitionProperty === 'background-color') {
            animation.currentTime = 0
          }
        }
        return getComputedStyle(el).backgroundColor
      })
      assert.equal(color, 'rgb(255, 245, 213)')
    }
  }
})

test('a dropped card settles from its release point', async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference' })
  await page.goto(new URL('../dist/FreeCell.html', import.meta.url).href)

  const card = page.locator('[data-pile="0"] .card').last()
  const cell = page.locator('[data-pile="8"]')
  await card.hover()
  await page.mouse.down()
  await cell.hover()
  const release = await page.locator('.ghost .card').boundingBox()
  assert.ok(release)
  await page.mouse.up()
  const dropped = cell.locator('.card')
  assert.equal(await dropped.count(), 1)
  const start = await dropped.evaluate(el => {
    for (const animation of el.getAnimations()) {
      if (!(animation instanceof CSSTransition)) animation.currentTime = 0
    }
    return el.getBoundingClientRect().toJSON()
  })
  assert.ok(Math.hypot(start.x - release.x, start.y - release.y) < 2, 'Card jumped back to the source')
})

test('a win plays the card celebration before results and allows skipping', async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference' })
  await page.goto(new URL('../dist/FreeCell.html', import.meta.url).href)
  await page.locator('[data-pile="0"] .card').last().click()

  // Load the final move of a game so each run goes through the real Finish control.
  await page.addInitScript(() => {
    const key = 'garden-freecell.v1'
    const save = JSON.parse(localStorage.getItem(key)!)
    const board = Array.from({ length: 16 }, (_, pile) =>
      pile < 12 ? [] : Array.from({ length: 13 }, (_, rank) => 4 * rank + pile - 12),
    )
    board[0].push(board[15].pop()!)
    save.round.history = [board]
    save.round.cursor = 0
    save.round.won = false
    localStorage.setItem(key, JSON.stringify(save))
  })

  const scene = page.locator('dialog.celebration[open]')
  const results = page.locator('dialog[open] #panel [data-action="new"]')
  for (const skip of ['none', 'click', 'Escape']) {
    await page.reload()
    await page.locator('[data-action="finish"]').click()
    await scene.waitFor({ timeout: 2000 })
    assert.equal(await scene.locator('.card').count(), 52)
    assert.equal(await results.count(), 0)
    if (skip === 'click') await page.getByRole('button', { name: 'Skip celebration' }).click()
    if (skip === 'Escape') await page.keyboard.press('Escape')
    await results.waitFor({ timeout: skip === 'none' ? 7000 : 1000 })
    assert.equal(await scene.count(), 0)
    assert.equal(await page.locator('#score').textContent(), '52')
  }
})

test('offline layout, gestures, save, undo, redo and win', {timeout:120000}, async t=>{
  const browser = await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({offline:true, reducedMotion:'reduce'})
  const errors:string[]=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(new URL('../dist/FreeCell.html', import.meta.url).href)
  const pile=(i:number)=>page.locator(`[data-pile="${i}"]`)
  const action=(id:string)=>page.locator(`[data-action="${id}"]`).first().click()
  for(const [width,height] of [[390,844],[844,390],[1366,768],[3840,2160]]){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    const bounds=await page.locator('.column .card:last-child').evaluateAll(cards=>
      cards.map(c=>c.getBoundingClientRect().toJSON()))
    assert.equal(bounds.length,8)
    for(const b of bounds) assert.ok(b.x>=0 && b.right<=width && b.bottom<=height,JSON.stringify({width,height,b}))
    if(width===3840) assert.ok(bounds[0].width>=300)
  }

  await page.setViewportSize({width:1366,height:768})
  await pile(0).locator('.card').last().dragTo(pile(8))
  assert.equal(await pile(8).locator('.card').count(),1)
  await page.reload()
  await action('undo')
  assert.equal(await pile(8).locator('.card').count(),0)
  await action('redo')
  assert.equal(await pile(8).locator('.card').count(),1)
  await action('undo')
  await action('settings')
  await page.locator('[data-pref="quick"]').uncheck()
  await page.keyboard.press('Escape')
  let board=deal(deals[0][0])
  const {path}=solve(board)
  assert.ok(path.length)
  for(const m of path){
    if(await page.locator('[data-action="finish"]').count()){
      await action('finish')
      break
    }
    const src=pile(m.from).locator('.card').nth(board[m.from].length-m.count)
    await src.press('Enter')
    await pile(m.to).evaluate(el=>{
      const dest=el.querySelector<HTMLElement>('.card:last-child') ?? el as HTMLElement
      dest.focus()
    })
    await page.keyboard.press('Enter')
    board=play(board,m)
  }
  await page.locator('dialog[open]').waitFor({timeout:4000})
  assert.equal(await page.locator('.celebration').count(),0)
  assert.equal(await page.locator('#score').textContent(),'52')
  assert.deepEqual(errors,[])
})
