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
await t('後読みの正規表現が無い', () => { const bad = ['index.html', ...['core', 'cpu', 'rig', 'view', 'game', 'i18n', 'pad'].map(n => `js/${n}.js`)].filter(f => /\(\?<[=!]/.test(readFileSync(ROOT + '/' + f, 'utf8'))); expect(!bad.length, bad.join(',')); return true })
await t('?v= が1種類', () => { const s = readFileSync(ROOT + '/index.html', 'utf8') + execFileSync('cat', ['js/game.js', 'js/view.js', 'js/cpu.js', 'js/pad.js', 'js/rig.js'], { cwd: ROOT }).toString(); const v = new Set([...s.matchAll(/(game|core|cpu|rig|view|i18n|pad)\.js\?v=(\d+)/g)].map(m => m[2])); expect(v.size === 1, [...v].join(',')); return [...v][0] })
await t('音のファイルが全部ある', () => { const s = readFileSync(ROOT + '/js/game.js', 'utf8'); const fs = [...s.matchAll(/'(snd\/[^']+\.mp3)'/g)].map(m => m[1]); const miss = fs.filter(f => { try { readFileSync(ROOT + '/' + f); return false } catch (e) { return true } }); expect(!miss.length, miss.join(',')); return fs.length })
await t('OGP と作者の行', () => { const h = readFileSync(ROOT + '/index.html', 'utf8'), g = readFileSync(ROOT + '/js/game.js', 'utf8'); expect(/og:image/.test(h) && /twitter:card/.test(h), 'ogp'); expect(/@ktomo_dev/.test(g), 'ktomo'); expect(/#WobblySumo/.test(readFileSync(ROOT + '/js/i18n.js', 'utf8')), 'tag'); return true })

const cr = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...GL] })
// ---------------- 画面の大きさ
for (const [W, H] of [[390, 844], [375, 553], [360, 640], [430, 932]]) {
  const p = await open(cr, { viewport: { width: W, height: H } })
  await t(`${W}x${H} タイトルが一画面`, async () => { await p.waitForTimeout(400); const f = await fits(p); expect(f.sw <= W && f.sh <= H && !f.bad.length, JSON.stringify(f)); expect(!(await overlap(p, '.tagline', '.banzuke')), 'タグラインと札が重なる'); return true })
  await p.screenshot({ path: `${ROOT}/shots/v-title-${W}x${H}.png` })
  await t(`${W}x${H} 遊び方が一画面`, async () => { await p.tap('#btnStart'); await p.waitForTimeout(300); const f = await fits(p); expect(!f.bad.length, JSON.stringify(f)); for (let i = 0; i < 3; i++) await p.tap('#btnHowNext'); await p.waitForTimeout(300); const f2 = await fits(p); expect(!f2.bad.length, JSON.stringify(f2)); return true })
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
// ---------------- 技のボタン（本物のタッチで押す）と、四角い台の負け方
for (const [W, H] of [[375, 553], [390, 844]]) {
  const p = await open(cr, { viewport: { width: W, height: H }, deviceScaleFactor: 1 }), f = await finger(p)
  const S = expr => p.evaluate(expr)
  const btn = k => `#pad [data-k=${k}]`
  const tapBtn = async k => { const b = await p.locator(btn(k)).boundingBox(); await f.tap(b.x + b.width / 2, b.y + b.height / 2) }
  async function fresh(setup = '') {
    await S(`window.gs.start(3, 'normal'); window.gs.setAI(() => {})`)
    await p.waitForFunction(() => window.gs.S.phase === 'fight', null, { timeout: 5000 })
    if (setup) await S(setup)
    await p.waitForTimeout(100)
  }
  const NEAR = 'window.gs.S.w[0].x=-0.45; window.gs.S.w[1].x=0.45;'
  await fresh()
  await t(`${W}x${H} ボタン6つが画面に収まり、タイトルや力士を隠さない`, async () => {
    const r = await S(`(()=>{const pd=document.getElementById('pad').getBoundingClientRect(),bs=[...document.querySelectorAll('#pad button')].map(b=>b.getBoundingClientRect()),H=innerHeight,W=innerWidth
      const hud=document.querySelector('.hud').getBoundingClientRect()
      const hide=[0,1].map(i=>{const g=window.gs;let mx=0;for(const j of [0,2,4,13,16,7,10]){const q=g.screenOf(i,j);mx=Math.max(mx,q[1])}return mx})
      return {n:bs.length,minW:Math.min(...bs.map(b=>b.width)),minH:Math.min(...bs.map(b=>b.height)),right:Math.max(...bs.map(b=>b.right)),left:Math.min(...bs.map(b=>b.left)),bottom:pd.bottom,top:pd.top,H,W,hudBottom:hud.bottom,lowest:hide}})()`)
    expect(r.n === 6 && r.minW >= 44 && r.minH >= 44 && r.left >= 0 && r.right <= r.W && r.bottom <= r.H, JSON.stringify(r))
    expect(Math.max(...r.lowest) < r.top - 4, '力士がボタンに隠れる ' + JSON.stringify(r)); return { minW: Math.round(r.minW), top: Math.round(r.top), lowest: r.lowest.map(Math.round) }
  })
  await p.screenshot({ path: `${ROOT}/shots/v-pad-${W}x${H}.png` })
  await t('押せない技は薄い（遠い時は吊り・投げ・うっちゃり）', async () => { const c = await S(`[...document.querySelectorAll('#pad button')].map(b=>b.dataset.k+':'+(b.classList.contains('off')?'off':'on')).join(' ')`); expect(/tsuri:off nage:off utchari:off/.test(c) && /push:on slap:on hold:on/.test(c), c); return c })
  await t('ボタン 押す', async () => { await tapBtn('push'); await p.waitForTimeout(100); const n = await evCount(p, 'push', 0, "e.d==='f'"); expect(n === 1, 'push ' + n); return n })
  await fresh(NEAR)
  await t('押せる技は濃い（近い時）', async () => { const c = await S(`[...document.querySelectorAll('#pad button')].map(b=>b.dataset.k+':'+(b.classList.contains('off')?'off':'on')).join(' ')`); expect(/tsuri:on nage:on/.test(c) && /utchari:off/.test(c), c); return c })
  await t('ボタン 張り手', async () => { await tapBtn('slap'); await p.waitForTimeout(80); const n = await evCount(p, 'slap', 0); expect(n === 1, 'slap ' + n); return n })
  await t('ボタン 抱く（押すと抱く・もう一度で放す）', async () => { await tapBtn('hold'); await p.waitForTimeout(250); const h = await S('window.gs.S.w[0].holding'), on = await S("document.querySelector('#pad [data-k=hold]').classList.contains('on')"); await tapBtn('hold'); await p.waitForTimeout(100); const h2 = await S('window.gs.S.w[0].holding'); expect(h && on && !h2, `hold ${h} on ${on} after ${h2}`); return true })
  await fresh(NEAR + 'window.gs.S.w[1].bal=0.3; window.gs.S.rnd=()=>0.9')
  await t('ボタン 吊り（1回押すだけで抱いて吊る→足が浮く）', async () => { await tapBtn('tsuri'); await p.waitForTimeout(500); const n = await evCount(p, 'tsuri', 0, 'e.ok'), m = await S('window.gs.S.w[1].mode'), foot = await S('Math.min(window.gs.rigs[1].p[13*3+1], window.gs.rigs[1].p[16*3+1])'); await p.screenshot({ path: `${ROOT}/shots/v-pad-tsuri-${W}x${H}.png` }); expect(n === 1 && m === 'lifted' && foot > 0.15, `ok ${n} mode ${m} foot ${foot}`); return { foot: +foot.toFixed(2) } })
  await t('吊った後、台の外まで運ぶと自動で放して落とす（抱く押しっぱなしにならない）', async () => { await p.waitForFunction(() => !window.gs.S.w[0].lift || window.gs.S.phase !== 'fight', null, { timeout: 4000 }); await p.waitForTimeout(300); const h = await S('window.gs.pad.hold'); expect(!h, 'hold still on'); return true })
  await fresh(NEAR + 'window.gs.S.w[1].bal=0.15; window.gs.S.rnd=()=>0.9')
  await t('ボタン 投げ（1回押すだけで投げる）', async () => { await tapBtn('nage'); await p.waitForTimeout(400); const n = await evCount(p, 'nage', 0), ok = await evCount(p, 'nage', 0, 'e.ok'), h = await S('window.gs.pad.hold'); expect(n === 1 && ok === 1 && !h, `nage ${n} ok ${ok} hold ${h}`); return { n, ok } })
  await fresh(`window.gs.S.w[0].x=-1.75; window.gs.S.w[1].x=-0.9; window.gs.S.w[1].power=1.6; window.gs.S.w[0].yaw=Math.PI/2; window.gs.setAI((S,i)=>{ if(S.phase==='fight'&&S.w[0].mode==='stand'&&S.w[1].mode==='stand'&&S.t-(S.w[1].lastPushAt??-9)>0.65) window.gs.act(S,1,{k:'push',d:'f'}) })`)
  await t('台の縁で 抱く→ぶら下がり→ボタン うっちゃり', async () => { await tapBtn('hold'); await p.waitForFunction(() => window.gs.S.w[0].mode === 'hang' || window.gs.S.phase !== 'fight', null, { timeout: 9000 }); expect(await S('window.gs.S.w[0].mode') === 'hang', 'not hang'); const off = await S("document.querySelector('#pad [data-k=utchari]').classList.contains('off')"); expect(!off, 'utchari dim'); await tapBtn('utchari'); await p.waitForTimeout(250); const n = await evCount(p, 'utchari', 0); expect(n >= 1, 'utchari ' + n); return { n, ok: await evCount(p, 'utchari', 0, 'e.ok') } })
  await t('ボタン操作でエラー0', () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
  await p.context().close()
}
{
  const p = await open(cr, { deviceScaleFactor: 1 }), S = e => p.evaluate(e)
  const start = async () => { await S(`window.gs.start(4, 'normal'); window.gs.setAI(() => {})`); await p.waitForFunction(() => window.gs.S.phase === 'fight') }
  await t('片足が台から出ただけでは負けない', async () => { await start(); await S('window.gs.S.w[0].x=-2.45; window.gs.S.w[0].z=0; window.gs.S.w[1].x=0.6'); await p.waitForTimeout(1500); const r = await S('({ph:window.gs.S.phase,m:window.gs.S.w[0].mode,x:window.gs.S.w[0].x})'); expect(r.ph === 'fight' && r.m === 'stand', JSON.stringify(r)); return r })
  await t('縁でぶら下がっているだけでは負けない（握力が続く間）', async () => { await start(); await S(`window.gs.S.w[0].x=-1.9; window.gs.S.w[1].x=-1.0; window.gs.S.w[0].yaw=Math.PI/2; window.gs.act(window.gs.S,0,{k:'hold',on:true})`); await p.waitForTimeout(300); await S(`window.gs.S.w[0].x=-2.45; window.gs.S.w[1].x=-1.55`); await p.waitForTimeout(500); const r = await S('({m:window.gs.S.w[0].mode,ph:window.gs.S.phase,grip:window.gs.S.w[0].grip})'); expect(r.m === 'hang' && r.ph === 'fight', JSON.stringify(r)); return r })
  await t('体が台から完全に落ちたら負け', async () => { await start(); await S('window.gs.S.w[0].x=-2.8; window.gs.S.w[0].z=0; window.gs.S.w[1].x=0.6'); await p.waitForFunction(() => window.gs.S.phase === 'end', null, { timeout: 4000 }); const r = await S('window.gs.S.result'); expect(r.loser === 0 && r.out, JSON.stringify(r)); return r.kim })
  await t('角（斜め）の外でも完全に出たら負け', async () => { await start(); await S('window.gs.S.w[0].x=-2.7; window.gs.S.w[0].z=2.7; window.gs.S.w[1].x=0.6'); await p.waitForFunction(() => window.gs.S.phase === 'end', null, { timeout: 4000 }); const r = await S('window.gs.S.result'); expect(r.loser === 0, JSON.stringify(r)); return r.kim })
  await t('同時に落ちたら同体', async () => { await start(); await S('window.gs.S.w[0].x=-2.8; window.gs.S.w[1].x=2.8'); await p.waitForFunction(() => window.gs.S.phase === 'end', null, { timeout: 4000 }); const r = await S('window.gs.S.result'); expect(r.doutai, JSON.stringify(r)); return r.kim })
  await t('円の描画が無い（俵・蛇の目）', async () => { const n = await S(`(()=>{let c=0;window.gs.view.scene.traverse(o=>{const g=o.geometry&&o.geometry.type;if(g==='RingGeometry'||g==='CapsuleGeometry'&&o.position.y===0.05)c++});return c})()`); expect(n === 0, 'circles ' + n); return n })
  await t('台から落ちた体が下に落ちる（足が台より低い）', async () => { await start(); await S('(()=>{const g=window.gs;g.pause(true);g.S.w[0].x=-1.9;g.S.w[1].x=-1.0;g.S.w[1].power=1.6;for(let k=0;k<500&&g.S.phase!=="end";k++){if(k%40===0)g.act(g.S,1,{k:"push",d:"f"});g.step(1)}g.step(150)})()'); const y = await S('Math.min(...[0,1,2,13,16].map(j=>window.gs.rigs[0].p[j*3+1]))'); expect(y < -0.2, 'y ' + y); return +y.toFixed(2) })
  await t('エラー0', () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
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
  await t('webkit 起動・英語・はじめる→遊び方→取組', async () => { await p.tap('#btnStart'); for (let i = 0; i < 4; i++) await p.tap('#btnHowNext'); await p.waitForFunction(() => window.gs.cur() === 'battle'); await p.waitForFunction(() => window.gs.S.phase === 'fight', null, { timeout: 6000 }); await p.touchscreen.tap(195, 600); await p.waitForTimeout(200); return await p.evaluate(() => window.gs.S.events.filter(e => e.type === 'slap' && e.i === 0).length) })
  await t('webkit 音を鳴らした後も無音', async () => { expect(await p.evaluate(() => window.__muteOk ? window.__muteOk() : true), 'mute'); return true })
  await t('webkit エラー0', () => { expect(!p.errs.length, p.errs.join(' | ')); return true })
  await p.context().close()
}
await wk.close()
server.kill()
console.log(results.join('\n')); console.log(`\n${pass} ok / ${fail} fail`)
process.exit(fail ? 1 : 0)
