// Run: node ShadowTweaksKBM.test.js (needs Playwright). Set SHOTS to a folder to save screenshots.
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os')
const { subtle } = require('crypto').webcrypto, b64 = x => Buffer.from(x).toString('base64')
// The page gets a signing key and an admin code of its own here, so the real admin codes are not needed.
const testPage = async (dir, code) => {
  const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), salt = Buffer.alloc(16, 1), iv = Buffer.alloc(12, 2)
  const base = await subtle.importKey('raw', Buffer.from(code.replace(/-/g, '')), 'PBKDF2', false, ['deriveKey'])
  const w = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const lock = { pub: b64(await subtle.exportKey('raw', k.publicKey)), admin: [[b64(salt), b64(iv), b64(await subtle.encrypt({ name: 'AES-GCM', iv }, w, await subtle.exportKey('pkcs8', k.privateKey)))]] }
  const html = fs.readFileSync(path.join(__dirname, 'ShadowTweaksKBM.html'), 'utf8'), out = html.replace(/^const LOCK = .*$/m, () => 'const LOCK = ' + JSON.stringify(lock))
  assert.notEqual(html, out); fs.writeFileSync(path.join(dir, 'app.html'), out); fs.writeFileSync(path.join(dir, 'pc.js'), "window.KBMPC='test-pc-1'")
}
;(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 900 } }), errors = []
  p.on('pageerror', e => errors.push(e.message))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kbm-')), ADMIN = 'ADMIN-TESTA-TESTB-TESTC-TESTD'
  await testPage(dir, ADMIN)
  await p.goto('file://' + path.join(dir, 'app.html'))
  const binds = () => p.evaluate(() => KBM.state.list[KBM.state.cur].binds)
  const shot = n => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` })
  const go = id => p.click(`nav [data-go="${id}"]`)

  // Locked: nothing but the lock screen, wrong keys and codes do not open it.
  const status = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#status').textContent), re)
  const msg = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#genmsg').textContent), re)
  const tryKey = async (k, re) => { await p.fill('#key', k); await p.click('#unlock'); await status(re) }
  await p.waitForSelector('#key'); await shot('lock')
  assert.equal(await p.$$eval('nav button', l => l.length), 0)
  await tryKey('KBM-AAAA', 'not right for this PC'); await tryKey('ADMIN-WRONG-WRONG-WRONG-WRONG', 'admin code is not right')
  // Generator: asks for the admin code first, then makes a key for one PC.
  const pc = await p.textContent('#pc')
  await p.keyboard.press('Control+Shift+G'); await p.fill('#admin', 'nope'); await p.keyboard.press('Enter'); await msg('not right')
  await p.fill('#admin', ADMIN.toLowerCase()); await p.click('#adminok'); await p.waitForSelector('#gpc')
  const makeFor = async (code, days) => { await p.fill('#gkey', '', { force: true }).catch(() => {}); await p.fill('#gpc', code); await p.fill('#gname', 'Zo\u00eb <b>'); await p.selectOption('#gdays', days); await p.click('#genmake'); await msg('Made for'); return p.inputValue('#gkey') }
  await p.fill('#gpc', 'ABC'); await p.click('#genmake'); await msg('8 letters')
  const other = await makeFor('ABCD-EFGH', '0'), week = await makeFor(pc, '7'), key = await makeFor(pc, '0'); await shot('generator')
  await p.click('#genclose')
  await tryKey(other, 'not right for this PC')
  const i = key.length - 40; await tryKey(key.slice(0, i) + (key[i] === 'A' ? 'B' : 'A') + key.slice(i + 1), 'not right for this PC')
  // A 7-day key opens now, and is refused after 9 days.
  await tryKey(week, 'Unlocked'); await p.waitForSelector('nav button')
  const late = await b.newPage(); await late.addInitScript(() => { const n = Date.now.bind(Date); Date.now = () => n() + 9 * 864e5 })
  await late.goto(p.url()); await late.fill('#key', week); await late.click('#unlock'); await late.waitForFunction(() => /run out/.test(document.querySelector('#status').textContent)); await late.close()
  await p.evaluate(() => localStorage.removeItem('shadowtweaks-kbm-key')); await p.reload()
  await tryKey(' ' + key.slice(0, 50) + '\n' + key.slice(50), 'Unlocked'); await p.reload(); await p.waitForSelector('nav button')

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
  await p.reload(); await p.waitForSelector('nav button')
  assert.deepEqual(await p.evaluate(() => { const s = KBM.state, q = s.list[s.cur]; return [q.name, q.binds.use, q.opts.mouse.dpi] }), ['Mine', ['KeyG', 'KeyH'], 800])
  await go('sheet'); const s = await p.textContent('pre'); assert(!s.includes('Wall:') && s.includes('Use / pick up: G or H'))
  assert.deepEqual(errors, [])
  await b.close(); fs.rmSync(dir, { recursive: true }); console.log('ok')
})().catch(e => { console.error(e); process.exit(1) })
