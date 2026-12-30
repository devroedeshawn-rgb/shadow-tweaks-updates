// Run: node ShadowTweaksKBM.test.js (needs Playwright). Set SHOTS to a folder to save screenshots.
const { chromium } = require('playwright'), assert = require('assert'), path = require('path')
;(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 900 } }), errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.goto('file://' + path.join(__dirname, 'ShadowTweaksKBM.html'))
  const binds = () => p.evaluate(() => KBM.state.list[KBM.state.cur].binds)
  const shot = n => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` })
  const go = id => p.click(`nav [data-go="${id}"]`)

  // No preset gives one input two actions at once, also with custom binds of a device off.
  assert.deepEqual(await p.evaluate(() => Object.keys(KBM.PRESETS).flatMap(k => KBM.clashes(KBM.make(k)).map(c => [k, ...c]))), [])
  await shot('home')
  // Every page draws, on a wide and a narrow screen, without sideways scrolling.
  for (const w of [1400, 390]) {
    await p.setViewportSize({ width: w, height: 900 })
    for (const id of await p.$$eval('nav [data-go]', l => l.map(x => x.dataset.go))) {
      await go(id)
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth), `${id} too wide at ${w}`)
      if (w === 1400 || id === 'home') await shot(`${id}-${w}`)
    }
  }
  await p.setViewportSize({ width: 1400, height: 900 })
  // A key moves away from the action it would overlap with, and Undo brings it back.
  await go('single'); await p.click('[data-key="edit"][data-slot="0"]'); await p.keyboard.press('q')
  assert.deepEqual([(await binds()).edit, (await binds()).wall], [['KeyQ'], []])
  await p.click('#undo'); assert.deepEqual((await binds()).wall, ['KeyQ'])
  // Mouse button, wheel, cancel and remove.
  await p.click('[data-key="edit"][data-slot="1"]'); await p.mouse.wheel(0, 100); await p.waitForTimeout(50)
  assert.deepEqual((await binds()).edit, ['KeyF', 'WheelDown'])
  await p.click('[data-key="edit"][data-slot="1"]'); await p.mouse.click(700, 450, { button: 'middle' }); await p.waitForTimeout(100)
  assert.deepEqual((await binds()).edit, ['KeyF', 'Mouse1'])
  await p.click('[data-key="edit"][data-slot="1"]'); await p.keyboard.press('Escape'); assert.equal((await binds()).edit.length, 2)
  await p.click('[data-key="edit"][data-slot="1"]'); await p.keyboard.press('Backspace'); assert.deepEqual((await binds()).edit, ['KeyF'])
  // Switch off, wheel picker, tests.
  await p.click('#on'); assert(await p.$eval('fieldset', f => f.disabled)); await p.click('#on')
  await go('wheel'); await p.selectOption('#b-WheelUp', 'use'); assert.deepEqual([(await binds()).use, (await binds()).resetEdit], [['KeyE', 'WheelUp'], ['Mouse2']])
  await go('delay'); await p.click('[data-test="delay"]'); await p.waitForTimeout(100); assert.match(await p.textContent('#dout'), /ms$/)
  await go('kbrate'); await p.click('[data-test="kb"]'); for (const k of 'asdfghjkl') await p.keyboard.press(k); assert.match(await p.textContent('#kbout'), /Hz or more/)
  await go('mrate'); const m = await (await p.$('#mpad')).boundingBox()
  for (let i = 0; i < 80; i++) { await p.mouse.move(m.x + 40 + i % 20 * 5, m.y + 40 + i % 9 * 5); await p.waitForTimeout(8) }
  assert.match(await p.textContent('#mout'), /^\d+ Hz$/)
  // Profiles: create, hostile import, reload.
  await go('profiles'); await p.fill('#newname', '<img src=x onerror=boom()>'); await p.click('#add')
  assert.equal(await p.$('main img'), null)
  await p.fill('#io', '{"base":"constructor"}'); await p.click('#import'); assert.match(await p.textContent('#status'), /not a Shadow/)
  await p.fill('#io', JSON.stringify({ base: 'zero', name: 'Mine', binds: { use: ['"><b>', 'KeyG', 'KeyH', 'KeyJ'] }, opts: { mouse: { dpi: 9e9 } } })); await p.click('#import')
  await p.reload()
  assert.deepEqual(await p.evaluate(() => { const s = KBM.state, q = s.list[s.cur]; return [q.name, q.binds.use, q.opts.mouse.dpi] }), ['Mine', ['KeyG', 'KeyH'], 800])
  await go('sheet'); const s = await p.textContent('pre'); assert(!s.includes('Wall:') && s.includes('Use / pick up: G or H'))
  assert.deepEqual(errors, [])
  await b.close(); console.log('ok')
})().catch(e => { console.error(e); process.exit(1) })
