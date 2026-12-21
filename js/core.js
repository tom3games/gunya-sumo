// 取組の計算（勝ち負けを決めるのはここだけ）。描画・音・入力は持たない。node でもそのまま動く（bot の分布を測る sim.mjs が使う）
// 座標: 土俵の真ん中が原点、地面は x-z。長さは m、時間は秒
export const DT = 1 / 60
export const R = 2.3              // 四角い台の半分の長さ（台の縁。ここから足が出る）
export const OFF = 0.35          // 体の中心が縁からこれだけ出たら、体が完全に台の外＝落ちる
export const C = {
  contact: 0.86,   // 腹どうしが当たる距離
  holdReach: 1.02, // 抱きつける距離
  slapReach: 1.3,  // 張り手が届く距離
  push: 10,        // 払う1回の押す力
  pushT: 0.36,     // 払う1回の長さ
  yori: 6.6,       // 抱きついて寄る力
  brace: 3.0,      // 踏ん張る力（足が残っている時）
  moveK: 0.13,     // 力 → 速さ
  shoveV: 0.085,   // 押し勝った分 → 押される速さ
  recover: 0.2,    // 体勢が戻る速さ（毎秒）
  gripDrain: 0.1,  // 抱きついている間に握力が減る速さ
  hangDrain: 0.3,  // 土俵際でぶら下がっている間
  gripBack: 0.3,   // 放している間に戻る速さ
  hangD: 0.92,     // ぶら下がる時の相手との距離
  hangPull: 0.5,   // ぶら下がる重さで相手を外へ引く速さ（m/s。踏ん張りで減る）
  liftT: 1.8,      // 吊っていられる長さ
  carry: 0.85,     // 吊って運ぶ速さ
  fallT: 0.42,     // 崩れ始めてから体が土に着くまで
  doutai: 0.16,    // この秒数の内に2人とも着いたら同体
}
export const KIMARITE = ['oshidashi', 'yorikiri', 'tsukidashi', 'tsuridashi', 'tsuriotoshi', 'uwatenage', 'utchari', 'hatakikomi', 'tsukitaoshi', 'oshitaoshi', 'yoritaoshi', 'isamiashi', 'koshikudake', 'doutai']

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const len = (x, z) => Math.hypot(x, z)
// 台は四角。縁までの「遠さ」は縦横の大きい方（縁の上で 2.3）
export const ed = w => Math.max(Math.abs(w.x), Math.abs(w.z))
function clampEdge(w, lim) { const e = ed(w); if (e > lim) { const k = lim / e; w.x *= k; w.z *= k } }

function wrestler(i, x, power) {
  return {
    i, x, z: 0, vx: 0, vz: 0, yaw: i === 0 ? 0 : Math.PI, power,
    mode: 'stand', bal: 1, grip: 1, holdOn: false, holding: false, gripCD: 0,
    burst: null, slapCD: 0, slapChain: 0, lastSlapAt: -9, slapSide: 1, slapAnim: 0,
    lift: null, liftedBy: -1, hangOn: -1, fall: null, touchT: -1, touchOut: false,
    lean: [0, 0], strain: 0, lastHit: null, techAnim: null, flail: 0, step: 0,
    stats: { push: 0, slap: 0, slapHit: 0, hold: 0, tsuri: 0, tsuriOk: 0, nage: 0, nageOk: 0, utchari: 0, utchariOk: 0, hang: 0, side: 0, back: 0 },
  }
}

export function createBout(o = {}) {
  const S = {
    t: 0, phase: 'ready', readyT: o.readyT ?? 1.9, R,
    w: [wrestler(0, -0.78, o.p0 ?? 1), wrestler(1, 0.78, o.p1 ?? 1)],
    rnd: rng(o.seed ?? (Math.random() * 1e9) | 0), events: [], result: null, firstTouch: null,
  }
  return S
}
const ev = (S, type, o = {}) => S.events.push({ t: S.t, type, ...o })
const other = (S, w) => S.w[1 - w.i]
function nTo(a, b) { const dx = b.x - a.x, dz = b.z - a.z, d = len(dx, dz) || 1e-6; return [dx / d, dz / d, d] }
const standing = w => w.mode === 'stand'
const inPlay = S => S.phase === 'fight'

// ---------------------------------------------------------------- 操作（ゲームの指・CPU・bot が同じ口を使う）
// a: {k:'push', d:'f'|'b'|'l'|'r'} 払う ／ {k:'slap'} 短いタップ ／ {k:'hold', on} 長押し ／ {k:'tech', d:'up'|'down'|'l'|'r'} 抱きついたまま払う ／ {k:'steer', x}
export function act(S, i, a) {
  const w = S.w[i], o = other(S, w)
  if (S.phase === 'over' || S.phase === 'end') return false
  if (a.k === 'hold') { w.holdOn = !!a.on; if (!a.on) release(S, w); return true }
  if (a.k === 'steer') { if (w.lift) w.lift.steer = Math.max(-1, Math.min(1, a.x)); return true }
  if (!inPlay(S)) return false
  if (a.k === 'slap') return slap(S, w, o)
  if (w.mode === 'lifted') return false
  if (w.mode === 'hang') { if (a.k === 'tech' && a.d === 'down') return utchari(S, w, o); if (a.k === 'tech' && a.d === 'up') return climb(S, w, o); return false }
  if (!standing(w)) return false
  if (a.k === 'push') {
    if (w.holding) return tech(S, w, o, a.d === 'f' ? 'up' : a.d === 'b' ? 'down' : a.d)
    const gap = S.t - (w.lastPushAt ?? -9); w.lastPushAt = S.t; w.pushChain = gap < 0.6 ? Math.min(4, (w.pushChain || 0) + 1) : 0
    w.burst = { d: a.d, t: 0, dur: a.d === 'f' ? C.pushT : 0.3, side: a.d === 'l' ? 1 : a.d === 'r' ? -1 : 0, air: 0, hit: false, pw: Math.pow(0.7, w.pushChain) }
    if (a.d === 'f') w.bal -= 0.03
    w.stats[a.d === 'f' ? 'push' : a.d === 'b' ? 'back' : 'side']++
    ev(S, 'push', { i, d: a.d })
    if (a.d === 'b') pullBack(S, w, o)
    return true
  }
  if (a.k === 'tech') { if (!w.holding) return act(S, i, { k: 'push', d: a.d === 'up' ? 'f' : a.d === 'down' ? 'b' : a.d }); return tech(S, w, o, a.d) }
  return false
}

function release(S, w) {
  if (w.lift) endLift(S, w, false)
  if (w.holding) { w.holding = false; ev(S, 'release', { i: w.i }) }
  if (w.mode === 'hang') dropHang(S, w, 'let')
}

function slap(S, w, o) {
  if (w.slapCD > 0) return false
  if (w.mode === 'lifted' || w.mode === 'hang' || standing(w)) {} else return false
  const [nx, nz, d] = nTo(w, o)
  w.slapCD = 0.2; w.slapSide *= -1; w.slapAnim = 0.22; w.stats.slap++
  // 間を空けずに連打すると1発ずつ弱くなる（リズムで叩く方が効く）
  const gap = S.t - w.lastSlapAt; w.lastSlapAt = S.t
  w.slapChain = gap < 0.5 ? w.slapChain + 1 : 0
  const pw = Math.pow(0.55, w.slapChain) * w.power
  if (standing(w)) { w.bal -= 0.045; w.lean[0] += nx * 0.05; w.lean[1] += nz * 0.05 }
  if (d > C.slapReach || !(standing(o) || o.mode === 'hang' || o.mode === 'lifted')) { if (standing(w)) w.bal -= 0.04; ev(S, 'slap', { i: w.i, hit: false }); return true }
  w.stats.slapHit++
  ev(S, 'slap', { i: w.i, hit: true, pw })
  if (o.holding || o.mode === 'hang' || o.lift) o.grip -= 0.24 * pw
  if (o.lift) return true
  if (standing(o)) {
    const k = o.holding ? 0.45 : 1
    o.bal -= 0.15 * pw * k
    o.vx += nx * 1.1 * pw * k; o.vz += nz * 1.1 * pw * k
    o.lean[0] -= nx * 0.1 * pw; o.lean[1] -= nz * 0.1 * pw
    o.lastHit = { by: w.i, kind: 'slap', t: S.t, dx: nx, dz: nz }
  }
  return true
}

function pullBack(S, w, o) {
  // 下に払う＝引く。相手が前へ出ている時だけ前のめりにさせる（はたき込みの元）
  const [nx, nz, d] = nTo(w, o)
  if (d < C.contact + 0.12 && o.burst && o.burst.d === 'f') {
    o.bal -= 0.3 * w.power; o.lastHit = { by: w.i, kind: 'pull', t: S.t, dx: -nx, dz: -nz }
    ev(S, 'pull', { i: w.i })
  }
}

function tech(S, w, o, d) {
  const [nx, nz, dist] = nTo(w, o)
  const r = S.rnd()
  if (d === 'up') {
    w.stats.tsuri++
    if (w.grip < 0.25 || o.mode !== 'stand') { ev(S, 'tsuri', { i: w.i, ok: false }); return true }
    const pw = w.grip * 0.55 + w.bal * 0.55 + (w.power - 1) * 0.6
    const rs = o.bal * 0.72 + (o.holding ? 0.22 : 0) + (o.burst && o.burst.d === 'f' ? 0.15 : 0)
    const ok = pw - rs + (r - 0.5) * 0.45 > 0.12
    w.grip -= 0.22
    if (ok) {
      w.stats.tsuriOk++
      w.lift = { t: 0, steer: 0, slam: false }; o.mode = 'lifted'; o.liftedBy = w.i; o.burst = null; o.flail = 0
      o.lastHit = { by: w.i, kind: 'tsuri', t: S.t, dx: nx, dz: nz }
      ev(S, 'tsuri', { i: w.i, ok: true })
    } else { w.bal -= 0.22; w.strain = 0.6; ev(S, 'tsuri', { i: w.i, ok: false }) }
    return true
  }
  if (d === 'l' || d === 'r') {
    w.stats.nage++
    const sg = d === 'l' ? 1 : -1
    const pw = w.bal * 0.5 + w.grip * 0.3 + (w.power - 1) * 0.6
    const rs = o.bal * 1.3 + (o.holding ? 0.12 : 0)
    const ok = o.mode === 'stand' && pw - rs + (r - 0.5) * 0.4 > 0.02
    w.techAnim = { k: 'nage', t: 0, sg }
    if (ok) {
      w.stats.nageOk++
      // 自分を軸に相手を横へ振って投げる
      const tx = -nz * sg, tz = nx * sg
      startFall(S, o, tx * 0.8 + nx * 0.4, tz * 0.8 + nz * 0.4, 3.0, { by: w.i, kind: 'nage' })
      w.holding = false; w.gripCD = 0.6
      ev(S, 'nage', { i: w.i, ok: true })
    } else {
      // 失敗しても2人の向きが回る（土俵際から逃げる手になる）
      rotatePair(S, w, o, sg * 1.05)
      w.bal -= 0.18; o.bal -= 0.06
      ev(S, 'nage', { i: w.i, ok: false })
    }
    return true
  }
  if (d === 'down') {
    w.stats.utchari++
    const edge = ed(w) > R - 0.62
    if (!edge) { rotatePair(S, w, o, 0.5 * (r < 0.5 ? 1 : -1)); o.bal -= 0.12; w.bal -= 0.14; w.techAnim = { k: 'utchari', t: 0 }; ev(S, 'utchari', { i: w.i, ok: false, edge: false }); return true }
    return utchari(S, w, o)
  }
  return false
}

// 土俵際で体を反らせ、腹に乗せて相手を外へ振る
function utchari(S, w, o) {
  if (w.mode === 'hang') w.stats.utchari++
  const r = S.rnd()
  const fwd = o.burst && o.burst.d === 'f' ? 0.28 : 0
  const pw = 0.3 + w.grip * 0.42 + (1 - o.bal) * 0.42 + fwd + (o.holding ? 0.12 : 0) + (w.power - 1) * 0.5
  const ok = o.mode === 'stand' && pw + (r - 0.5) * 0.5 > 0.66
  w.techAnim = { k: 'utchari', t: 0 }
  if (ok) {
    w.stats.utchariOk++
    // 2人の位置を入れかえ、相手を外へ放る
    const ax = w.x, az = w.z, bx = o.x, bz = o.z
    const d = len(ax, az) || 1, ux = ax / d, uz = az / d
    w.mode = 'stand'; w.hangOn = -1; w.holding = false; w.gripCD = 0.6
    w.x = bx - ux * 0.1; w.z = bz - uz * 0.1
    clampEdge(w, R - 0.12)
    w.bal = Math.max(w.bal, 0.35)
    o.x = ax + ux * 0.25; o.z = az + uz * 0.25
    startFall(S, o, ux, uz, 2.6, { by: w.i, kind: 'utchari' })
    ev(S, 'utchari', { i: w.i, ok: true })
  } else {
    w.grip -= 0.35; if (w.mode === 'stand') w.bal -= 0.25
    ev(S, 'utchari', { i: w.i, ok: false, edge: true })
  }
  return true
}
// ぶら下がった方が上に払う＝体を戻そうとする（相手が引いていれば戻れる）
function climb(S, w, o) {
  const r = S.rnd()
  if (w.grip > 0.3 && r < 0.25 + (1 - o.bal) * 0.5) { w.mode = 'stand'; w.hangOn = -1; clampEdge(w, R - 0.1); w.bal = 0.4; ev(S, 'climb', { i: w.i, ok: true }) }
  else { w.grip -= 0.12; ev(S, 'climb', { i: w.i, ok: false }) }
  return true
}

function rotatePair(S, a, b, ang) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, c = Math.cos(ang), s = Math.sin(ang)
  for (const w of [a, b]) { const dx = w.x - mx, dz = w.z - mz; w.x = mx + dx * c - dz * s; w.z = mz + dx * s + dz * c }
  // 回した後に外へ出た方は俵の内側へ戻す（足は残っている）
  for (const w of [a, b]) clampEdge(w, R - 0.05)
}

function endLift(S, w, slam) {
  const o = other(S, w); if (!w.lift) return
  w.lift = null; w.gripCD = 0.4
  if (o.mode !== 'lifted') return
  o.mode = 'stand'; o.liftedBy = -1
  if (ed(o) > R + 0.02) { // 台の外で放された: そのまま落ちる
    const h = { by: w.i, kind: 'tsuri', t: S.t, dx: 0, dz: 0 }; o.lastHit = h
    const d = len(o.x, o.z) || 1; startFall(S, o, o.x / d, o.z / d, 0.9, h); return
  }
  if (slam) {
    const ok = S.rnd() < 0.25 + (1 - o.bal) * 0.9 - (o.holding ? 0.15 : 0)
    if (ok) { const [nx, nz] = nTo(w, o); startFall(S, o, nx, nz, 1.2, { by: w.i, kind: 'tsuriotoshi' }); ev(S, 'slam', { i: w.i, ok: true }); return }
    w.bal -= 0.28; ev(S, 'slam', { i: w.i, ok: false })
  }
  o.bal = Math.min(o.bal, 0.5)
  ev(S, 'drop', { i: w.i })
}

function startFall(S, w, dx, dz, sp, hit) {
  const d = len(dx, dz) || 1
  if (w.lift) { const o = other(S, w); w.lift = null; if (o.mode === 'lifted') { o.mode = 'stand'; o.liftedBy = -1 } }
  w.mode = 'fall'; w.holding = false; w.burst = null; w.hangOn = -1
  w.fall = { t: 0, dx: dx / d, dz: dz / d, sp, hit: hit || w.lastHit }
  ev(S, 'fall', { i: w.i, kind: hit ? hit.kind : '' })
}
function dropHang(S, w, why) {
  if (w.mode !== 'hang') return
  const o = other(S, w), [nx, nz] = nTo(o, w)
  w.hangOn = -1
  startFall(S, w, nx, nz, 1.0, { by: o.i, kind: 'hangdrop' })
  ev(S, 'hangdrop', { i: w.i, why })
}

function touch(S, w, out) {
  if (w.touchT >= 0) return
  w.touchT = S.t; w.touchOut = out
  ev(S, 'touch', { i: w.i, out })
  if (!S.firstTouch) S.firstTouch = { i: w.i, t: S.t, out, kim: kimarite(S, w, out) }
}

// 負けた側 w の負け方から決まり手を決める
function kimarite(S, w, out) {
  const o = other(S, w), h = (w.fall && w.fall.hit) || w.lastHit, recent = w.fall && w.fall.hit ? w.fall.hit : h && S.t - h.t < 0.9 ? h : null
  const atk = w.burst && w.burst.d === 'f' || w.holding && w.holdOn
  if (out) {
    if (recent && recent.kind === 'utchari') return 'utchari'
    if (recent && recent.kind === 'nage') return 'uwatenage'
    if (recent && recent.kind === 'tsuri') return 'tsuridashi'
    if (o.holding || (recent && recent.kind === 'hold')) return 'yorikiri'
    if (recent && recent.kind === 'slap') return 'tsukidashi'
    if (recent && (recent.kind === 'push')) return 'oshidashi'
    if (atk) return 'isamiashi'
    return 'oshidashi'
  }
  const k = recent ? recent.kind : ''
  if (k === 'utchari') return 'utchari'
  if (k === 'nage') return 'uwatenage'
  if (k === 'tsuriotoshi') return 'tsuriotoshi'
  if (k === 'hangdrop') return o.holding ? 'yorikiri' : 'oshidashi'
  if (k === 'pull' || k === 'air') return 'hatakikomi'
  if (k === 'slap') return w.fall && w.fall.air ? 'hatakikomi' : 'tsukitaoshi'
  if (k === 'push') return 'oshitaoshi'
  if (k === 'hold') return 'yoritaoshi'
  return 'koshikudake'
}

// ---------------------------------------------------------------- 1コマ
export function step(S) {
  const dt = DT
  S.t += dt
  if (S.phase === 'ready') { if (S.t >= S.readyT) { S.phase = 'fight'; S.fightT0 = S.t; ev(S, 'nokotta') } faceEach(S, 1); return }
  if (S.phase === 'end') return
  const [A, B] = S.w
  for (const w of S.w) tickSelf(S, w, dt)
  if (S.phase === 'fight') { holdLogic(S, A, B); holdLogic(S, B, A) }
  move(S, dt)
  for (const w of S.w) {
    if (w.mode === 'fall') { w.fall.t += dt; const k = Math.max(0, 1 - w.fall.t * 2.2); w.x += w.fall.dx * w.fall.sp * k * dt; w.z += w.fall.dz * w.fall.sp * k * dt; if (w.fall.t >= C.fallT) touch(S, w, ed(w) > R) }
  }
  if (S.phase === 'fight' || S.phase === 'over') ringOut(S)
  faceEach(S, 0.18)
  // 勝負の判定（同体を待つ）
  if (S.firstTouch && S.phase === 'fight') { S.phase = 'over'; S.overT = S.t }
  if (S.phase === 'over' && S.t - S.overT >= C.doutai + 0.02) {
    const f = S.firstTouch, o = S.w[1 - f.i]
    const both = o.touchT >= 0 && o.touchT - f.t <= C.doutai
    S.result = both ? { doutai: true, kim: 'doutai', t: S.t - S.fightT0 } : { winner: o.i, loser: f.i, kim: f.kim, out: f.out, t: S.t - S.fightT0 }
    S.phase = 'end'; ev(S, 'end', S.result)
  }
  if (S.phase === 'fight' && S.t - S.fightT0 > 60) { S.result = { doutai: true, kim: 'doutai', t: 60, timeout: true }; S.phase = 'end'; ev(S, 'end', S.result) }
}

function faceEach(S, k) {
  for (const w of S.w) {
    if (w.mode === 'fall') continue
    const o = other(S, w), want = Math.atan2(o.x - w.x, o.z - w.z)
    let d = want - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * k
  }
}

function tickSelf(S, w, dt) {
  w.slapCD -= dt; w.gripCD -= dt; w.slapAnim = Math.max(0, w.slapAnim - dt); w.strain = Math.max(0, w.strain - dt)
  if (w.techAnim) { w.techAnim.t += dt; if (w.techAnim.t > 0.7) w.techAnim = null }
  // 握力
  if (w.mode === 'hang') w.grip -= C.hangDrain * dt
  else if (w.holding) w.grip -= (C.gripDrain + (w.lift ? 0.22 : 0) + (w.lift && other(S, w).holding ? 0.3 : 0)) * dt
  else w.grip = Math.min(1, w.grip + C.gripBack * dt)
  if (w.grip <= 0) { w.grip = 0; if (w.holding || w.mode === 'hang') { w.gripCD = 1.0; if (w.lift) endLift(S, w, false); w.holding = false; if (w.mode === 'hang') dropHang(S, w, 'grip'); ev(S, 'gripout', { i: w.i }) } }
  // 体勢
  if (w.mode === 'stand') {
    w.bal = Math.min(1, w.bal + C.recover * dt * (w.burst ? 0.4 : 1) * (S.t - (w.pushedT || -9) < 0.3 ? 0.3 : 1))
    if (w.bal <= 0) {
      const h = w.lastHit && S.t - w.lastHit.t < 1.2 ? w.lastHit : null
      const dx = h ? h.dx : w.lean[0] || 1, dz = h ? h.dz : w.lean[1]
      startFall(S, w, dx, dz, 1.3, h); w.fall.air = w.burst && w.burst.air > 0.1
      if (w.fall.air && !h) w.fall.hit = { by: 1 - w.i, kind: 'air', t: S.t }
    }
  }
  if (w.mode === 'lifted') { w.bal = Math.max(0.05, w.bal - 0.3 * dt); w.flail += dt }
  // 体の傾き（見た目と前のめりの判定に使う）は戻っていく
  w.lean[0] *= 1 - 3 * dt; w.lean[1] *= 1 - 3 * dt
  if (w.burst) { w.burst.t += dt; if (w.burst.t > w.burst.dur) w.burst = null }
  if (w.lift) { w.lift.t += dt; if (w.lift.t > C.liftT) endLift(S, w, false) }
}

function holdLogic(S, w, o) {
  if (w.mode !== 'stand') return
  if (w.holdOn && !w.holding && w.gripCD <= 0 && w.grip > 0.15) {
    const [, , d] = nTo(w, o)
    if (d <= C.holdReach && (o.mode === 'stand' || o.mode === 'hang')) { w.holding = true; w.stats.hold++; o.lastHit = { by: w.i, kind: 'hold', t: S.t, dx: 0, dz: 0 }; ev(S, 'hold', { i: w.i }) }
  }
  if (w.holding && !w.holdOn) { w.holding = false; ev(S, 'release', { i: w.i }) }
  if (w.holding) { const [, , d] = nTo(w, o); if (d > C.holdReach + 0.35 || o.mode === 'fall') { w.holding = false; ev(S, 'release', { i: w.i }) } else if (o.lastHit && o.lastHit.by !== w.i || !o.lastHit || S.t - o.lastHit.t > 0.5) o.lastHit = { by: w.i, kind: 'hold', t: S.t, dx: (o.x - w.x) / d, dz: (o.z - w.z) / d } }
}

function drive(S, w) {
  // 自分の足で出す力（世界の向き）
  const o = other(S, w), [nx, nz, d] = nTo(w, o)
  let fx = 0, fz = 0
  if (w.mode !== 'stand') return [0, 0]
  const b = w.burst
  if (b) {
    const k = w.power * (1 - b.t / b.dur * 0.35) * b.pw
    if (b.d === 'f') { fx += nx * C.push * k; fz += nz * C.push * k }
    else if (b.d === 'b') { fx -= nx * C.push * 0.75 * k; fz -= nz * C.push * 0.75 * k }
    else { fx += -nz * b.side * C.push * 1.05 * k + nx * 1.5; fz += nx * b.side * C.push * 1.05 * k + nz * 1.5 }
  }
  if (w.holding && !w.lift) { const sg = 1 + 0.35 * Math.sin(S.t * (1.3 + w.i * 0.4) + w.i * 2.1) + 0.2 * Math.sin(S.t * 3.1 + w.i); fx += nx * C.yori * w.power * sg; fz += nz * C.yori * w.power * sg }
  else if (w.holdOn && !w.holding && d > C.holdReach) { fx += nx * 3.2; fz += nz * 3.2 }
  return [fx, fz]
}

function move(S, dt) {
  const [A, B] = S.w
  const fA = drive(S, A), fB = drive(S, B)
  let [nx, nz, d] = nTo(A, B)
  const touching = d < C.contact + 0.03 && A.mode === 'stand' && B.mode === 'stand'
  for (const [w, f] of [[A, fA], [B, fB]]) {
    if (w.mode !== 'stand') continue
    const tx = f[0] * C.moveK, tz = f[1] * C.moveK
    w.vx += (tx - w.vx) * Math.min(1, 10 * dt); w.vz += (tz - w.vz) * Math.min(1, 10 * dt)
    w.lean[0] += f[0] * 0.0022; w.lean[1] += f[1] * 0.0022
  }
  if (touching) {
    // 押し合い: 前へ出る力どうしを比べ、負けた方の踏ん張りを超えた分だけ2人ごと動く
    const a = Math.max(0, fA[0] * nx + fA[1] * nz), b = Math.max(0, -(fB[0] * nx + fB[1] * nz))
    const net = a - b, L = net > 0 ? B : A, W = net > 0 ? A : B
    const lb = L === A ? Math.max(0, fA[0] * nx + fA[1] * nz) : Math.max(0, -(fB[0] * nx + fB[1] * nz))
    const br = C.brace * (0.35 + 0.65 * L.bal) * (L.burst && L.burst.d === 'b' ? 0.5 : 1) * (lb > 0 ? 0.3 : 1)
    const ex = Math.max(0, Math.abs(net) - br)
    const u = Math.sign(net) * ex * C.shoveV
    // 押し合いの軸の速さを2人そろえる
    for (const w of [A, B]) { const vn = w.vx * nx + w.vz * nz; w.vx += (u - vn) * nx; w.vz += (u - vn) * nz }
    if (ex > 0) {
      if (L.bal > 0.3) L.bal = Math.max(0.3, L.bal - ex * 0.04 * dt); L.pushedT = S.t
      const sx = net > 0 ? nx : -nx, sz = net > 0 ? nz : -nz
      L.lean[0] += sx * ex * 0.004; L.lean[1] += sz * ex * 0.004
      L.lastHit = W.holding ? { by: W.i, kind: 'hold', t: S.t, dx: sx, dz: sz } : W.burst ? { by: W.i, kind: 'push', t: S.t, dx: sx, dz: sz } : (L.lastHit && S.t - L.lastHit.t < 0.6 ? L.lastHit : { by: W.i, kind: 'push', t: S.t, dx: sx, dz: sz })
    }
    for (const w of [A, B]) if (w.burst) w.burst.hit = true
  }
  // 空を押した（相手がよけた・引いた）: 前のめりで体勢が崩れる
  for (const w of [A, B]) {
    const b = w.burst; if (!b || b.d !== 'f' || w.mode !== 'stand') continue
    const o = other(S, w), [ux, uz, dd] = nTo(w, o)
    const vdir = (w.vx * ux + w.vz * uz) / (Math.hypot(w.vx, w.vz) || 1)
    if (!touching && b.t > 0.1 && (dd > C.contact + 0.25 && vdir < 0.6 || b.hit && dd > C.contact + 0.1)) {
      b.air += dt; w.bal -= 1.3 * dt * w.power
      if (!w.lastHit || S.t - w.lastHit.t > 0.8 || w.lastHit.by === w.i) w.lastHit = { by: o.i, kind: 'air', t: S.t, dx: w.vx, dz: w.vz }
    }
  }
  // 吊り: 運ぶ
  for (const w of [A, B]) {
    if (!w.lift) continue
    const o = other(S, w), [ux, uz] = nTo(w, o), st = w.lift.steer
    const cx = ux - uz * st * 0.8, cz = uz + ux * st * 0.8, cd = len(cx, cz)
    w.vx = cx / cd * C.carry * w.power; w.vz = cz / cd * C.carry * w.power
    // 吊った方の足は俵で止まる（運び出すのは相手の体だけ）
    if (Math.max(Math.abs(w.x + w.vx * dt * 6), Math.abs(w.z + w.vz * dt * 6)) > R - 0.12) { w.vx = 0; w.vz = 0 }
  }
  for (const w of [A, B]) if (w.mode === 'stand') { w.x += w.vx * dt; w.z += w.vz * dt; w.vx *= 1 - 2 * dt; w.vz *= 1 - 2 * dt }
  // 吊られている方は吊った方の胸の前
  for (const w of [A, B]) if (w.mode === 'lifted') { const o = S.w[w.liftedBy], [ux, uz] = nTo(o, w); w.x = o.x + ux * 0.66; w.z = o.z + uz * 0.66 }
  // ぶら下がっている方: 相手の外側に付いたまま、重さで相手を外へ引く
  for (const w of [A, B]) {
    if (w.mode !== 'hang') continue
    const o = other(S, w)
    if (o.mode !== 'stand') { dropHang(S, w, 'support'); continue }
    let ux = w.x - o.x, uz = w.z - o.z; const dd = len(ux, uz) || 1; ux /= dd; uz /= dd
    const of = o === A ? fA : fB, back = Math.max(0, -(of[0] * ux + of[1] * uz))
    const fwd = Math.max(0, of[0] * ux + of[1] * uz)
    const pull = Math.max(-0.6, C.hangPull - 0.35 * o.bal + fwd * 0.05 - back * 0.11) * (0.5 + 0.5 * w.grip)
    o.x += ux * pull * dt; o.z += uz * pull * dt
    w.x = o.x + ux * C.hangD; w.z = o.z + uz * C.hangD
    // 相手が真ん中へ戻ると足が土俵の中に戻る
    if (ed(w) < R - 0.08) { w.mode = 'stand'; w.hangOn = -1; w.bal = Math.max(w.bal, 0.4); ev(S, 'unhang', { i: w.i }) }
  }
  // 体が重ならない
  ;[nx, nz, d] = nTo(A, B)
  if (A.mode !== 'fall' && B.mode !== 'fall' && A.mode !== 'lifted' && B.mode !== 'lifted' && A.mode !== 'hang' && B.mode !== 'hang' && d < C.contact) {
    const p = (C.contact - d) / 2; A.x -= nx * p; A.z -= nz * p; B.x += nx * p; B.z += nz * p
  }
  // 抱きついている時は離れすぎない
  for (const [w, o] of [[A, B], [B, A]]) {
    if (!w.holding || w.mode !== 'stand' || o.mode !== 'stand') continue
    const [ux, uz, dd] = nTo(w, o); const mx = 0.98
    if (dd > mx) { const p = (dd - mx) / 2; w.x += ux * p; w.z += uz * p; o.x -= ux * p; o.z -= uz * p }
  }
}

function ringOut(S) {
  for (const w of S.w) {
    if (w.mode !== 'stand' || w.touchT >= 0) continue
    const r = ed(w)
    // 片足が出ただけ（縁の外へ少し）では負けない。体の中心が OFF 出たら完全に台の外＝落ちる
    if (r <= R + 0.02) continue
    const o = other(S, w)
    // 相手がもう崩れて落ちている（死に体）なら、後から出ても負けにしない
    if (o.mode === 'fall' && o.fall.t > 0.05) continue
    // 抱きついていれば、縁から足が浮いても相手にしがみついて残る（握力が切れるまで）
    if (w.holding && w.grip > 0.05 && o.mode === 'stand' && ed(o) < R - 0.02 && S.phase === 'fight') {
      w.mode = 'hang'; w.hangOn = o.i; w.holding = false; w.burst = null; w.stats.hang++
      ev(S, 'hang', { i: w.i })
      continue
    }
    if (r <= R + OFF) continue
    const h = w.lastHit && S.t - w.lastHit.t < 0.9 ? w.lastHit : { by: o.i, kind: '', t: S.t, dx: 0, dz: 0 }
    const d = len(w.x, w.z) || 1
    startFall(S, w, w.x / d, w.z / d, 1.0, h)
  }
  // ぶら下がりの相手が落ちたら、ぶら下がっていた方も一緒に落ちる（同体になりやすい）
  for (const w of S.w) if (w.mode === 'hang' && (other(S, w).touchT >= 0 || other(S, w).mode === 'fall')) { w.mode = 'fall'; w.fall = { t: C.fallT - 0.1, dx: 0, dz: 0, sp: 0, hit: null } }
}

// 見た目用: 体勢の崩れ（0〜1）と傾く向き
export function view(S, i) {
  const w = S.w[i]
  return { ...w }
}
