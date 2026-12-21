window.__jsUp = true
import { createBout, step as coreStep, act, DT, R, KIMARITE } from './core.js?v=2'
import { makeAI, DIFF } from './cpu.js?v=2'
import { makePad } from './pad.js?v=2'
import { Rig, separate } from './rig.js?v=2'
import { makeView } from './view.js?v=2'
import { t, lang, setLang, apply as applyLang, onLang } from './i18n.js?v=2'

const $ = id => document.getElementById(id)
const Snd = window.Snd
Snd.def({
  slap: ['snd/slap1.mp3', 'snd/slap2.mp3', 'snd/slap3.mp3'], grunt: ['snd/grunt1.mp3', 'snd/grunt2.mp3', 'snd/grunt3.mp3'], swish: ['snd/swish1.mp3', 'snd/swish2.mp3'],
  bump: ['snd/bump1.mp3', 'snd/bump2.mp3'], fall: ['snd/fall1.mp3', 'snd/fall2.mp3'], ooh: 'snd/ooh.mp3', cheer: 'snd/cheer.mp3', taku: 'snd/taku.mp3', hane: 'snd/hane.mp3',
  win: 'snd/win.mp3', lose: 'snd/lose.mp3', hakkeyoi: 'snd/v_hakkeyoi.mp3', nokotta: 'snd/v_nokotta.mp3',
  ...Object.fromEntries(KIMARITE.map(k => ['k_' + k, `snd/k_${k}.mp3`])),
})
const store = { get(k, d) { try { const v = localStorage.getItem('gs_' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem('gs_' + k, JSON.stringify(v)) } catch (e) {} } }
Snd.muted = !!store.get('mute', false)
const BGM = 'snd/bgm_taiko.mp3'
function bgm(v) { if (!Snd.ctx) return; if (!Snd.loops.bgm) Snd.loop('bgm', BGM, v, 1.2); else Snd.vol('bgm', v, 0.6) }
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (!Snd.ctx) { Snd.init(); bgm(cur === 'battle' ? 0.1 : 0.3) } }, { once: true, capture: true })
const lastSfx = {}
function sfx(name, o = {}) { if (!live || live.demo) return; const n = performance.now(), gap = o.gap || 0; if (gap && lastSfx[name] && n - lastSfx[name] < gap) return; lastSfx[name] = n; Snd.play(name, o) }

// ---------------------------------------------------------------- 3D
const view = makeView($('stage'))
const rigs = [new Rig(0), new Rig(1)]
let live = null      // 今動いている取組 { S, ai:[f,f], demo, diff }
let diff = store.get('diff', 'normal'); if (!DIFF[diff]) diff = 'normal'
let book = new Set(store.get('book', []))
let howSeen = false, paused = false, endShown = false, firstHint = !store.get('hinted', false)

function newBout(o) {
  const S = createBout({ seed: o.seed, p0: o.demo ? 1 : 1, p1: DIFF[o.diff].power, readyT: o.demo ? 1.2 : 2.3 })
  live = { S, demo: !!o.demo, diff: o.diff, ai: [o.demo ? makeAI(DIFF.normal, (o.seed || 1) * 3 + 1) : null, makeAI(DIFF[o.diff], (o.seed || Math.random() * 1e6) * 7 + 3)], seen: 0, endAt: -1 }
  rigs[0].place(S.w[0]); rigs[1].place(S.w[1])
  pad.reset()
  view.camera(S, 0, true)
  endShown = false
  return live
}

// ---------------------------------------------------------------- 画面
const VIEWS = ['title', 'how', 'book', 'battle']
let cur = 'title'
function show(id) {
  cur = id
  for (const v of VIEWS) $(v).hidden = v !== id && !(id === 'how' && v === 'title' && howFrom === 'title') && !(id === 'book' && v === 'title')
  if (id === 'title') { if (!live || !live.demo) newBout({ demo: true, diff: 'normal', seed: (Math.random() * 1e6) | 0 }); bgm(0.3) }
  if (id === 'battle') bgm(0.1)
}
function buildLogo() {
  $('logo').innerHTML = ['Wobbly', 'Sumo'].map(w => '<span class="w">' + [...w].map((c, i) => `<span style="animation-delay:${(-i * 0.17).toFixed(2)}s">${c}</span>`).join('') + '</span>').join('')
}
function syncDiff() { for (const b of document.querySelectorAll('.fuda')) b.setAttribute('aria-checked', String(b.dataset.d === diff)) }
function syncBookN() { $('bookN').textContent = book.size ? String(book.size) : '' }
for (const b of document.querySelectorAll('.fuda')) b.onclick = () => { diff = b.dataset.d; store.set('diff', diff); syncDiff(); Snd.play('taku', { vol: 0.5 }) }

// 言語
$('btnLang').onclick = e => { e.stopPropagation(); const m = $('langMenu'); m.hidden = !m.hidden; $('btnLang').setAttribute('aria-expanded', String(!m.hidden)) }
for (const b of document.querySelectorAll('#langMenu [data-l]')) b.onclick = () => { setLang(b.dataset.l); $('langMenu').hidden = true }
addEventListener('pointerdown', e => { if (!e.target.closest('#langMenu,#btnLang')) $('langMenu').hidden = true })
function syncSnd() { $('sndX').hidden = !Snd.muted; $('sndWave').hidden = Snd.muted }
$('btnSnd').onclick = () => { Snd.init(); Snd.setMute(!Snd.muted); store.set('mute', Snd.muted); syncSnd(); if (!Snd.muted) bgm(0.3) }

// 遊び方（ページ送り）
let howFrom = 'title', howP = 0
const HOWN = 4
function howPage(i) {
  howP = i
  for (const ol of document.querySelectorAll('.hp')) { const on = +ol.dataset.p === i; ol.hidden = !on; if (on) { ol.classList.remove('in'); void ol.offsetWidth; ol.classList.add('in') } }
  $('hPg').textContent = `${i + 1}/${HOWN}`
  $('hNextL').textContent = i < HOWN - 1 ? t('next') : howFrom === 'start' ? t('go') : t('close')
}
function openHow(from) { howFrom = from; howPage(0); show('how'); if (from === 'title') $('title').hidden = false }
$('btnHow').onclick = () => openHow('title')
$('btnHowNext').onclick = () => {
  Snd.play('taku', { vol: 0.35 })
  if (howP < HOWN - 1) return howPage(howP + 1)
  howSeen = true
  if (howFrom === 'start') startBattle(); else show('title')
}
$('btnStart').onclick = () => { Snd.init(); if (!howSeen) openHow('start'); else startBattle() }

// 図鑑
function openBook() {
  const ul = $('bookList'); ul.innerHTML = ''
  for (const k of KIMARITE) { const li = document.createElement('li'), got = book.has(k); if (!got) li.className = 'no'; li.innerHTML = `<b>${got ? t('k_' + k) : t('unknown')}</b><small>${t('d_' + k)}</small>`; ul.appendChild(li) }
  $('bookCount').textContent = `${book.size}/${KIMARITE.length}`
  show('book'); $('title').hidden = false
}
$('btnBook').onclick = openBook
$('btnBookClose').onclick = () => show('title')

// ---------------------------------------------------------------- 取組
function startBattle(seed) {
  $('result').hidden = true; $('call').hidden = true
  newBout({ diff, seed: seed ?? ((Math.random() * 1e9) | 0) })
  $('cpuName').textContent = t(diff)
  show('battle')
  callout(t('hakkeyoi'), 1.4); sfx('hakkeyoi', { vol: 1, jitter: 0 }); sfx('taku', { vol: 0.6 })
  if (firstHint) $('finger').hidden = false
}
let callTimer = 0
function callout(txt, sec) { const c = $('call'); c.textContent = txt; c.hidden = false; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; clearTimeout(callTimer); callTimer = setTimeout(() => { c.hidden = true }, sec * 1000) }
$('btnQuit').onclick = () => { input.end(); show('title') }
$('btnAgain').onclick = () => { Snd.init(); startBattle() }
let lastRes = null
$('btnPost').onclick = () => {
  if (!lastRes) return
  const k = t('k_' + lastRes.kim), c = t(lastRes.diff)
  const txt = t(lastRes.win ? 'shareWin' : 'shareLose', k, c) + '\n' + t('tag')
  const by = ({ ja: '作', ko: '제작' }[(document.documentElement.lang || '').slice(0, 2)] || 'by') + ' @ktomo_dev'
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(txt.replace(/\n(#[^\n]*)$/, '\n' + by + '\n$1')) + '&url=' + encodeURIComponent('https://tom3games.com/play/gunya-sumo/' + (lang === 'ja' ? '' : '?lang=' + lang)), '_blank', 'noopener')
}

function showResult(r) {
  const win = r.winner === 0
  lastRes = { win, kim: r.kim, diff: live.diff }
  let isNew = false
  if (win && !book.has(r.kim)) { book.add(r.kim); store.set('book', [...book]); isNew = true; syncBookN() }
  $('stamp').textContent = t(win ? 'win' : 'lose'); $('stamp').className = 'stamp' + (win ? '' : ' lose')
  $('kim').textContent = t('k_' + r.kim); $('kimD').textContent = t('d_' + r.kim)
  $('kimN').innerHTML = t('got', book.size, KIMARITE.length) + (isNew ? `<i>${t('newk')}</i>` : '')
  $('result').hidden = false
  Snd.play(win ? 'win' : 'lose', { vol: 0.7, jitter: 0 })
}

// ---------------------------------------------------------------- 指1本の操作
// 払う＝押す（向きつき）／短いタップ＝張り手／長押し＝抱きつく（離すと放す）／抱いたまま払う＝技
const HOLD_MS = 210, SWIPE_PX = 26, TECH_PX = 38
const pad = makePad(0)
function syncHold() { if (live && !live.demo) pad.sync(live.S) }
const input = {
  id: null, x0: 0, y0: 0, t0: 0, mode: '', ax: 0, ay: 0, at: 0, timer: 0,
  end() { if (this.mode === 'hold') { pad.finger = false; syncHold() } clearTimeout(this.timer); this.id = null; this.mode = '' },
}
function dirOf(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy) * 1.05) {
    // 画面の横を、取組の「左右」（core の l = 相手を正面に見て左）に合わせる
    const S = live.S, A = S.w[0], B = S.w[1], nx = B.x - A.x, nz = B.z - A.z, [wx, wz] = view.screenDir(Math.sign(dx), 0)
    return (-nz * wx + nx * wz) > 0 ? 'l' : 'r'
  }
  return dy < 0 ? 'f' : 'b'
}
const stage = $('stage')
stage.addEventListener('pointerdown', e => {
  if (cur !== 'battle' || !live || live.demo || input.id != null || !$('result').hidden) return
  e.preventDefault()
  input.id = e.pointerId; input.x0 = input.ax = e.clientX; input.y0 = input.ay = e.clientY; input.t0 = input.at = performance.now(); input.mode = 'pending'
  try { stage.setPointerCapture(e.pointerId) } catch (er) {}
  if (firstHint) { firstHint = false; store.set('hinted', true); $('finger').hidden = true }
  input.timer = setTimeout(() => { if (input.mode === 'pending') { input.mode = 'hold'; input.ax = input.lx; input.ay = input.ly; input.hist = [{ t: performance.now(), x: input.lx, y: input.ly }]; pad.finger = true; syncHold() } }, HOLD_MS)
  input.lx = e.clientX; input.ly = e.clientY
}, { passive: false })
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== input.id) return
  input.lx = e.clientX; input.ly = e.clientY
  const S = live.S
  if (input.mode === 'pending') {
    const dx = e.clientX - input.x0, dy = e.clientY - input.y0
    if (Math.hypot(dx, dy) > SWIPE_PX) { clearTimeout(input.timer); input.mode = 'done'; act(S, 0, { k: 'push', d: dirOf(dx, dy) }) }
  } else if (input.mode === 'hold') {
    const now = performance.now(), hs = input.hist
    if (S.w[0].lift) act(S, 0, { k: 'steer', x: (e.clientX - input.ax) / 90 * (dirOf(1, 0) === 'l' ? -1 : 1) })
    // 速く払ったか: 0.3秒前の指の位置（止まっていたならその場所）からの動き
    while (hs.length > 1 && now - hs[1].t > 300) hs.shift()
    const ref = hs[0] || { x: e.clientX, y: e.clientY }, dx = e.clientX - ref.x, dy = e.clientY - ref.y
    if (Math.hypot(dx, dy) > TECH_PX) { const d = dirOf(dx, dy); act(S, 0, { k: 'tech', d: d === 'f' ? 'up' : d === 'b' ? 'down' : d }); hs.length = 0 }
    hs.push({ t: now, x: e.clientX, y: e.clientY })
  }
})
function up(e) {
  if (e.pointerId !== input.id) return
  const S = live && live.S
  if (S && input.mode === 'pending') { const dx = e.clientX - input.x0, dy = e.clientY - input.y0; if (Math.hypot(dx, dy) <= SWIPE_PX) act(S, 0, { k: 'slap' }) }
  input.end()
}
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up)

// ---------------------------------------------------------------- 技のボタン（中身は pad.js）
function press(k) {
  if (!live || live.demo || cur !== 'battle' || !$('result').hidden) return
  if (firstHint && live.S.phase === 'fight') { firstHint = false; store.set('hinted', true); $('finger').hidden = true }
  pad.press(live.S, k)
}
for (const b of document.querySelectorAll('#pad button')) b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.k) })

// ---------------------------------------------------------------- 1コマ
function handleEvents(S) {
  const evs = S.events
  for (; live.seen < evs.length; live.seen++) {
    const e = evs[live.seen], me = e.i === 0
    switch (e.type) {
      case 'nokotta': if (!live.demo) { callout(t('nokotta'), 0.8); sfx('nokotta', { vol: 1, jitter: 0 }) } break
      case 'push': if (e.d === 'f') sfx('grunt', { vol: 0.35, gap: 300 }); else sfx('swish', { vol: 0.4 }); break
      case 'slap': if (e.hit) sfx('slap', { vol: 0.55 + Math.min(0.4, (e.pw || 0) * 0.4) }); else sfx('swish', { vol: 0.5 }); break
      case 'hold': sfx('bump', { vol: 0.5 }); break
      case 'tsuri': sfx('grunt', { vol: 0.8, rate: e.ok ? 0.85 : 1.1 }); if (e.ok) sfx('ooh', { vol: 0.45, gap: 1500 }); break
      case 'nage': case 'utchari': if (e.ok) { sfx('swish', { vol: 0.9, rate: 0.8 }); sfx('ooh', { vol: 0.5, gap: 1500 }) } else sfx('grunt', { vol: 0.6 }); break
      case 'hang': sfx('ooh', { vol: 0.55, gap: 1500 }); sfx('grunt', { vol: 0.7, rate: 0.9 }); break
      case 'slam': if (e.ok) sfx('fall', { vol: 0.8 }); break
      case 'fall': {
        const w = S.w[e.i], f = w.fall, big = e.kind === 'nage' || e.kind === 'utchari'
        rigs[e.i].kick(f.dx, f.dz, f.sp * (big ? 1.6 : 1), big ? 3.2 : e.kind === 'tsuriotoshi' ? -1 : 0.6)
        sfx('grunt', { vol: 0.7, rate: 1.15 })
        break
      }
      case 'touch': sfx('fall', { vol: 0.9 }); sfx('taku', { vol: 0.5 }); break
      case 'end': live.endAt = S.t; if (!live.demo) Snd.vol('bgm', 0.03, 0.3); break
    }
  }
}
function tick() {
  const S = live.S
  if (live.ai[0]) live.ai[0](S, 0)
  live.ai[1](S, 1)
  if (!live.demo) pad.tick(S)
  coreStep(S)
  handleEvents(S)
  for (let i = 0; i < 2; i++) { const w = S.w[i], o = S.w[1 - i]; rigs[i].target(w, { x: o.x, z: o.z, yaw: o.yaw, rig: rigs[1 - i] }, DT) }
  for (let k = 0; k < 2; k++) { rigs[0].step(DT / 2); rigs[1].step(DT / 2); separate(rigs[0], rigs[1]) }
  // 取組の後
  if (S.phase === 'end' && live.endAt >= 0) {
    const since = S.t - live.endAt
    if (live.demo) { if (since > 2.4) newBout({ demo: true, diff: 'normal', seed: (Math.random() * 1e6) | 0 }) }
    else if (!endShown && since > 0.9) {
      endShown = true
      const r = S.result
      Snd.play('k_' + r.kim, { vol: 1, jitter: 0 }); setTimeout(() => { if (cur === 'battle') Snd.play(r.doutai ? 'taku' : 'cheer', { vol: 0.5, jitter: 0 }) }, 900)
      if (r.doutai) { callout(t('doutaiT'), 1.9); if (!book.has('doutai')) { book.add('doutai'); store.set('book', [...book]); syncBookN() } const b = live; setTimeout(() => { if (live === b && cur === 'battle') startBattle() }, 2300) }
      else setTimeout(() => { if (cur === 'battle') showResult(r) }, 700)
    }
  }
}
function hud() {
  if (cur !== 'battle') return
  const S = live.S
  const pd = $('pad'); pd.hidden = !$('result').hidden
  if (!pd.hidden) { const st = pad.state(S); for (const b of pd.children) { const k = b.dataset.k; b.classList.toggle('off', !st[k]); b.classList.toggle('on', k === 'hold' && (pad.hold || S.w[0].holding)) } }
  for (const [i, cls] of [[0, 'me'], [1, 'cpu']]) {
    const w = S.w[i], el = document.querySelector('.plate.' + cls)
    const on = w.holding || w.mode === 'hang' || !!w.lift
    el.classList.toggle('on', on); el.classList.toggle('low', on && w.grip < 0.3)
    el.querySelector('u').style.transform = `scaleX(${Math.max(0, w.grip).toFixed(3)})`
  }
}

let acc = 0, last = performance.now(), zoom = 0
function frame(now) {
  requestAnimationFrame(frame)
  let dt = Math.min(0.1, (now - last) / 1000); last = now
  if (!live) return
  if (!paused) { acc += dt; let n = 0; while (acc >= DT && n < 6) { tick(); acc -= DT; n++ } if (n >= 6) acc = 0 }
  const S = live.S
  zoom += ((S.phase === 'end' && !live.demo ? 1 : 0) - zoom) * Math.min(1, dt * 2)
  for (let i = 0; i < 2; i++) view.wrestlers[i].update(rigs[i], S.w[i])
  view.resize()
  if (!window.gs.camHold) view.camera(S, dt, false, zoom)
  // タイトル: 力士を題名とボタンの間の空きに収める（背の低い画面で題名に重ならない）
  if (!window.gs.camHold) {
    if (!$('title').hidden) {
      const a = document.querySelector('.tagline').getBoundingClientRect(), b = document.querySelector('.banzuke').getBoundingClientRect(), W = innerWidth, H = innerHeight
      const gap = Math.max(80, b.top - a.bottom), sc = Math.min(1.15, Math.max(0.5, gap / (H * 0.4)))
      const fw = W * sc, fh = H * sc, cy = (a.bottom + b.top) / 2 + gap * 0.04
      view.cam.setViewOffset(fw, fh, fw / 2 - W / 2, fh / 2 - cy, W, H)
      view.cam.updateProjectionMatrix()
    } else if (cur === 'battle' && !live.demo && !$('pad').hidden) {
      // 下のボタンの分だけ、力士を上へ寄せる
      const W = innerWidth, H = innerHeight, ph = $('pad').offsetHeight + 12
      view.cam.setViewOffset(W, H, 0, ph * 0.55, W, H); view.cam.updateProjectionMatrix()
    } else if (view.cam.view && view.cam.view.enabled) { view.cam.clearViewOffset(); view.cam.updateProjectionMatrix() }
  }
  view.render()
  hud()
}

// ---------------------------------------------------------------- 起動
buildLogo(); syncDiff(); syncSnd(); syncBookN()
onLang(() => { buildLogo(); if (live && !live.demo) $('cpuName').textContent = t(live.diff); howPage(howP) })
applyLang()
newBout({ demo: true, diff: 'normal', seed: 7 })
show('title')
requestAnimationFrame(t0 => { last = t0; frame(t0) })
window.gs = {
  get S() { return live && live.S }, get live() { return live }, rigs, view, act, DIFF,
  pad, pause(v = true) { paused = v }, step(n = 1) { for (let i = 0; i < n; i++) tick() },
  start(seed, d) { if (d) diff = d; howSeen = true; startBattle(seed) },
  screenOf(i, j = 2) { const p = rigs[i].p; return view.project(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]) },
  showResult, cur: () => cur, book: () => [...book], setAI(f) { live.ai[1] = f },
}
{ const lb = $('loadBar').firstElementChild; lb.style.width = '100%' }
setTimeout(() => { window.__gsReady = true; const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 400) }, 120)
