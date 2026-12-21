import './mute-auto.mjs'
// 検査: node verify.mjs  （chromium は本物のタッチ＝CDP の touch で全部の操作、webkit は起動・画面・タップの通し）
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium, webkit } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const ROOT = import.meta.dirname, PORT = +(process.env.VPORT || 8894)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0; const results = []
async function t(name, fn) { try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) } catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) } }
const expect = (c, msg) => { if (!c) throw new Error(msg) }
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
async function open(browser, opts = {}, q = '') {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== 'firefox', deviceScaleFactor: 2, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('keep')) localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => p.errs.push('reqfail ' + r.url()))
  await p.goto(URL0 + q); await p.waitForFunction(() => window.__gsReady, null, { timeout: 20000 })
  return p
}
// 本物の指（CDP の touch）
async function finger(p) {
  const cdp = await p.context().newCDPSession(p)
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
  const wait = ms => p.waitForTimeout(ms)
  return {
    async tap(x = 195, y = 600) { await send('touchStart', x, y); await wait(60); await send('touchEnd') },
    async swipe(dx, dy, x = 195, y = 620) { await send('touchStart', x, y); for (let i = 1; i <= 4; i++) await send('touchMove', x + dx * i / 4, y + dy * i / 4); await wait(30); await send('touchEnd') },
    async down(x = 195, y = 620) { await send('touchStart', x, y) },
    async move(x, y) { await send('touchMove', x, y) },
    async up() { await send('touchEnd') },
    async holdSwipe(dx, dy, x = 195, y = 620, ms = 420) { await send('touchStart', x, y); await wait(ms); for (let i = 1; i <= 5; i++) { await wait(16); await send('touchMove', x + dx * i / 5, y + dy * i / 5) } },
  }
}
const evCount = (p, type, i = 0, extra = '') => p.evaluate(([type, i, extra]) => window.gs.S.events.filter(e => e.type === type && e.i === i && (!extra || eval(extra))).length, [type, i, extra])
const fits = p => p.evaluate(() => { const W = innerWidth, H = innerHeight, bad = []; for (const el of document.querySelectorAll('.view:not([hidden]) *')) { if (el.closest('[hidden]')) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) bad.push((el.id || el.className || el.tagName) + ':' + [r.left, r.top, r.right, r.bottom].map(Math.round)) } return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, W, H, bad: bad.slice(0, 4) } })
const overlap = (p, a, b) => p.evaluate(([a, b]) => { const A = document.querySelector(a).getBoundingClientRect(), B = document.querySelector(b).getBoundingClientRect(); return !(A.right <= B.left || B.right <= A.left || A.bottom <= B.top || B.bottom <= A.top) }, [a, b])

// ---------------- 静的な検査
await t('後読みの正規表現が無い', () => { const bad = ['index.html', ...['core', 'cpu', 'rig', 'view', 'game', 'i18n'].map(n => `js/${n}.js`)].filter(f => /\(\?<[=!]/.test(readFileSync(ROOT + '/' + f, 'utf8'))); expect(!bad.length, bad.join(',')); return true })
await t('?v= が1種類', () => { const s = readFileSync(ROOT + '/index.html', 'utf8') + execFileSync('cat', ['js/game.js', 'js/view.js', 'js/cpu.js'], { cwd: ROOT }).toString(); const v = new Set([...s.matchAll(/(game|core|cpu|rig|view|i18n)\.js\?v=(\d+)/g)].map(m => m[2])); expect(v.size === 1, [...v].join(',')); return [...v][0] })
await t('音のファイルが全部ある', () => { const s = readFileSync(ROOT + '/js/game.js', 'utf8'); const fs = [...s.matchAll(/'(snd\/[^']+\.mp3)'/g)].map(m => m[1]); const miss = fs.filter(f => { try { readFileSync(ROOT + '/' + f); return false } catch (e) { return true } }); expect(!miss.length, miss.join(',')); return fs.length })
await t('OGP と作者の行', () => { const h = readFileSync(ROOT + '/index.html', 'utf8'), g = readFileSync(ROOT + '/js/game.js', 'utf8'); expect(/og:image/.test(h) && /twitter:card/.test(h), 'ogp'); expect(/@ktomo_dev/.test(g), 'ktomo'); expect(/#WobblySumo/.test(readFileSync(ROOT + '/js/i18n.js', 'utf8')), 'tag'); return true })

const cr = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...GL] })
// ---------------- 画面の大きさ
for (const [W, H] of [[390, 844], [375, 553], [360, 640], [430, 932]]) {
  const p = await open(cr, { viewport: { width: W, height: H } })
  await t(`${W}x${H} タイトルが一画面`, async () => { await p.waitForTimeout(400); const f = await fits(p); expect(f.sw <= W && f.sh <= H && !f.bad.length, JSON.stringify(f)); expect(!(await overlap(p, '.tagline', '.banzuke')), 'タグラインと札が重なる'); return true })
  await p.screenshot({ path: `${ROOT}/shots/v-title-${W}x${H}.png` })
  await t(`${W}x${H} 遊び方が一画面`, async () => { await p.tap('#btnStart'); await p.waitForTimeout(300); const f = await fits(p); expect(!f.bad.length, JSON.stringify(f)); for (let i = 0; i < 2; i++) await p.tap('#btnHowNext'); await p.waitForTimeout(300); const f2 = await fits(p); expect(!f2.bad.length, JSON.stringify(f2)); return true })
  await p.screenshot({ path: `${ROOT}/shots/v-how-${W}x${H}.png` })
  await t(`${W}x${H} 結果が一画面`, async () => { await p.tap('#btnHowNext'); await p.waitForFunction(() => window.gs.cur() === 'battle'); await p.evaluate(() => { window.gs.live.endAt = 0; window.gs.showResult({ winner: 0, kim: 'tsuriotoshi' }) }); await p.waitForTimeout(500); const f = await fits(p); expect(!f.bad.length, JSON.stringify(f)); return true })
  await p.screenshot({ path: `${ROOT}/shots/v-result-${W}x${H}.png` })
  await t(`${W}x${H} エラー0`, () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
  await p.context().close()
}

// ---------------- 本物のタッチで全部の操作
{
  const p = await open(cr, { deviceScaleFactor: 1 }), f = await finger(p)
  const S = expr => p.evaluate(expr)
  async function fresh(o = {}) {
    await S(`window.gs.start(${o.seed || 3}, 'normal'); window.gs.setAI(() => {})`)
    await p.waitForFunction(() => window.gs.S.phase === 'fight', null, { timeout: 5000 })
    if (o.setup) await S(o.setup)
    await p.waitForTimeout(80)
  }
  await fresh()
  await t('払う（上）＝押す', async () => { await f.swipe(0, -90); await p.waitForTimeout(100); const n = await evCount(p, 'push', 0, "e.d==='f'"); expect(n >= 1, 'push ' + n); return n })
  await t('払う（横・下）＝よける・引く', async () => { await p.waitForTimeout(400); await f.swipe(-90, 0); await p.waitForTimeout(400); await f.swipe(0, 90); await p.waitForTimeout(100); const l = await evCount(p, 'push', 0, "e.d==='l'||e.d==='r'"), b = await evCount(p, 'push', 0, "e.d==='b'"); expect(l >= 1 && b >= 1, `side ${l} back ${b}`); return { side: l, back: b } })
  await fresh({ setup: 'window.gs.S.w[0].x=-0.45; window.gs.S.w[1].x=0.45' })
  await t('タップ＝張り手（当たる）', async () => { await f.tap(); await p.waitForTimeout(300); await f.tap(); await p.waitForTimeout(100); const n = await evCount(p, 'slap', 0, 'e.hit'); expect(n >= 1, 'slap ' + n); return n })
  await t('長押し＝抱きつく・離すと放す', async () => { await f.down(); await p.waitForTimeout(450); const h = await S('window.gs.S.w[0].holding'); await f.up(); await p.waitForTimeout(80); const h2 = await S('window.gs.S.w[0].holding'); expect(h && !h2, `hold ${h} after ${h2}`); return await evCount(p, 'hold') })
  await fresh({ setup: 'window.gs.S.w[0].x=-0.45; window.gs.S.w[1].x=0.45; window.gs.S.w[1].bal=0.3' })
  await t('抱いて上＝吊り（足が浮く）', async () => { await f.holdSwipe(0, -80); await p.waitForTimeout(250); const n = await evCount(p, 'tsuri'), lifted = await S("window.gs.S.w[1].mode"), foot = await S('Math.min(window.gs.rigs[1].p[13*3+1], window.gs.rigs[1].p[16*3+1])'); await p.screenshot({ path: `${ROOT}/shots/v-tsuri.png` }); await f.up(); expect(n >= 1 && lifted === 'lifted' && foot > 0.15, `tsuri ${n} mode ${lifted} foot ${foot}`); return { n, foot: +foot.toFixed(2) } })
  await fresh({ setup: 'window.gs.S.w[0].x=-0.45; window.gs.S.w[1].x=0.45; window.gs.S.w[1].bal=0.15' })
  await t('抱いて横＝投げ', async () => { await f.holdSwipe(-90, 0); await p.waitForTimeout(200); await f.up(); const n = await evCount(p, 'nage'); await p.waitForTimeout(500); await p.screenshot({ path: `${ROOT}/shots/v-nage.png` }); expect(n >= 1, 'nage ' + n); return { n, ok: await evCount(p, 'nage', 0, 'e.ok') } })
  // 土俵際: 自分が俵の手前で抱きつき、相手が押してくる → しがみついてぶら下がる → 下に払う＝うっちゃり
  await fresh({ setup: `window.gs.S.w[0].x=-1.75; window.gs.S.w[1].x=-0.9; window.gs.S.w[1].power=1.6; window.gs.S.w[0].yaw=Math.PI/2; window.gs.setAI((S,i)=>{ if(S.phase==='fight'&&S.w[0].mode==='stand'&&S.w[1].mode==='stand'&&S.t-(S.w[1].lastPushAt??-9)>0.65) window.gs.act(S,1,{k:'push',d:'f'}) })` })
  await t('土俵際でしがみつく（ぶら下がる）', async () => { await f.down(); await p.waitForFunction(() => window.gs.S.w[0].mode === 'hang' || window.gs.S.phase !== 'fight', null, { timeout: 9000 }).catch(() => {}); const m = await S('window.gs.S.w[0].mode'); await p.waitForTimeout(350); await p.screenshot({ path: `${ROOT}/shots/v-hang.png` }); const foot = await S('Math.min(window.gs.rigs[0].p[13*3+1], window.gs.rigs[0].p[16*3+1])'); expect(m === 'hang', 'mode ' + m); return { hang: await evCount(p, 'hang'), footY: +foot.toFixed(2) } })
  await t('ぶら下がって下＝うっちゃり', async () => { await f.move(195, 700); await p.waitForTimeout(200); await f.up(); const n = await evCount(p, 'utchari'); await p.waitForTimeout(900); await p.screenshot({ path: `${ROOT}/shots/v-utchari.png` }); expect(n >= 1, 'utchari ' + n); return { n, ok: await evCount(p, 'utchari', 0, 'e.ok'), result: await S('window.gs.S.result && window.gs.S.result.kim') } })
  await t('ぶら下がった握力は時間で切れる', async () => {
    await fresh({ setup: `window.gs.S.w[0].x=-1.75; window.gs.S.w[1].x=-0.9; window.gs.S.w[1].power=1.6; window.gs.setAI((S,i)=>{ if(S.phase==='fight'&&S.w[0].mode==='stand'&&S.w[1].mode==='stand'&&S.t-(S.w[1].lastPushAt??-9)>0.65) window.gs.act(S,1,{k:'push',d:'f'}) })` })
    await f.down(); await p.waitForFunction(() => window.gs.S.phase === 'end', null, { timeout: 9000 }); await f.up()
    const r = await S('window.gs.S.result'); const hangT = await S("(()=>{const e=window.gs.S.events;const a=e.find(x=>x.type==='hang'&&x.i===0),b=e.find(x=>x.type==='hangdrop'&&x.i===0);return a&&b?+(b.t-a.t).toFixed(2):null})()")
    expect(r && (r.loser === 0 || r.doutai), JSON.stringify(r)); return { kim: r.kim, hangSec: hangT }
  })
  await t('結果が出る・もう一番', async () => { await p.waitForSelector('#result:not([hidden])', { timeout: 5000 }); await p.screenshot({ path: `${ROOT}/shots/v-result-live.png` }); await p.tap('#btnAgain'); await p.waitForFunction(() => window.gs.S.phase !== 'end'); return true })
  await t('音を鳴らした後も無音', async () => { const ok = await p.evaluate(() => window.__muteOk ? window.__muteOk() : true); expect(ok, 'mute'); return true })
  await t('タッチ操作でエラー0', () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
  await p.context().close()
}
// ---------------- 人の指で CPU と通しで1番（何もしない＝負ける）
{
  const p = await open(cr)
  await t('何もしないと負ける（ふつう）', async () => { await p.evaluate(() => window.gs.start(11, 'normal')); await p.waitForFunction(() => window.gs.S.phase === 'end', null, { timeout: 30000 }); const r = await p.evaluate(() => window.gs.S.result); expect(r.loser === 0, JSON.stringify(r)); return r.kim })
  await p.context().close()
}
await cr.close()
// ---------------- WebKit
const wk = await webkit.launch()
{
  const p = await open(wk, {}, '?lang=en')
  await t('webkit 起動・英語・はじめる→遊び方→取組', async () => { await p.tap('#btnStart'); for (let i = 0; i < 3; i++) await p.tap('#btnHowNext'); await p.waitForFunction(() => window.gs.cur() === 'battle'); await p.waitForFunction(() => window.gs.S.phase === 'fight', null, { timeout: 6000 }); await p.touchscreen.tap(195, 600); await p.waitForTimeout(200); return await p.evaluate(() => window.gs.S.events.filter(e => e.type === 'slap' && e.i === 0).length) })
  await t('webkit 音を鳴らした後も無音', async () => { expect(await p.evaluate(() => window.__muteOk ? window.__muteOk() : true), 'mute'); return true })
  await t('webkit エラー0', () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
  await p.context().close()
}
await wk.close()
server.kill()
console.log(results.join('\n')); console.log(`\n${pass} ok / ${fail} fail`)
process.exit(fail ? 1 : 0)
