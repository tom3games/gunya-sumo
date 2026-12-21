import { R } from './core.js?v=2'
// ぐにゃぐにゃの体（見た目だけ）。点と棒の体（Verlet）を、取組の計算（core.js）が決めた位置・姿勢へ筋肉のばねで引く。
// 筋肉が弱いほどぐにゃっとする。吊られた・ぶら下がった・倒れた時は筋肉を抜いて重さで垂れさせる
// 骨格の長さの比はレーザー回避（laser-limbo/js/body.js）の人体を元に、力士の体に太らせた
export const P = { pelvis: 0, belly: 1, chest: 2, neck: 3, head: 4, shL: 5, elL: 6, haL: 7, shR: 8, elR: 9, haR: 10, hipL: 11, knL: 12, ftL: 13, hipR: 14, knR: 15, ftR: 16 }
const NP = 17
// 構えの姿勢（右が +x、上が +y、前が +z）。仕切りから立った低い構え
const POSE = [
  [0, 0.84, -0.04], [0, 1.06, 0.06], [0, 1.3, 0.06], [0, 1.47, 0.09], [0, 1.62, 0.13],
  [-0.25, 1.38, 0.04], [-0.36, 1.12, 0.2], [-0.26, 1.0, 0.44],
  [0.25, 1.38, 0.04], [0.36, 1.12, 0.2], [0.26, 1.0, 0.44],
  [-0.16, 0.8, -0.04], [-0.38, 0.46, 0.1], [-0.42, 0.06, -0.06],
  [0.16, 0.8, -0.04], [0.38, 0.46, 0.1], [0.42, 0.06, -0.06],
]
const RAD = [0.3, 0.36, 0.3, 0.1, 0.15, 0.1, 0.08, 0.07, 0.1, 0.08, 0.07, 0.13, 0.11, 0.06, 0.13, 0.11, 0.06]
const STICKS = [
  ['pelvis', 'belly'], ['belly', 'chest'], ['chest', 'neck'], ['neck', 'head'], ['chest', 'shL'], ['chest', 'shR'], ['shL', 'shR'],
  ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'],
  ['pelvis', 'hipL'], ['pelvis', 'hipR'], ['hipL', 'hipR'], ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR'],
  // 胴を固める
  ['pelvis', 'chest', 0.6], ['belly', 'shL', 0.6], ['belly', 'shR', 0.6], ['hipL', 'belly', 0.5], ['hipR', 'belly', 0.5], ['chest', 'head', 0.35],
].map(([a, b, k]) => ({ a: P[a], b: P[b], k: k ?? 1, L: Math.hypot(...POSE[P[a]].map((v, i) => v - POSE[P[b]][i])) }))
export const SEGLEN = Object.fromEntries(STICKS.slice(0, 18).map(s => [s.a + '-' + s.b, s.L]))
const ARM = [5, 6, 7, 8, 9, 10], LEG = [11, 12, 13, 14, 15, 16], TORSO = [0, 1, 2, 3, 4]

export class Rig {
  constructor(side) {
    this.side = side
    this.p = new Float32Array(NP * 3); this.o = new Float32Array(NP * 3); this.t = new Float32Array(NP * 3); this.k = new Float32Array(NP)
    this.ground = new Uint8Array(NP); this.time = Math.random() * 10; this.fallKick = 0
  }
  place(w) { this.target(w, null, 0); this.p.set(this.t); this.o.set(this.t) }
  // 取組の状態から、各点の行き先と筋肉の強さを決める
  target(w, o, dt) {
    const t = this.t, k = this.k
    this.time += dt
    const cy = Math.cos(w.yaw), sy = Math.sin(w.yaw)
    // 前 f=(sin, cos)、右 r=(cos, -sin)
    const fx = sy, fz = cy, rx = cy, rz = -sy
    const wob = 1 - w.bal
    let lx = w.lean[0] * 0.9, lz = w.lean[1] * 0.9
    // 体勢が崩れるほど上体がゆらゆら（ぐにゃぐにゃの芯）
    const sw = wob * 0.16, tt = this.time
    lx += (Math.sin(tt * 4.1) * rx + Math.sin(tt * 3.3 + 1) * fx) * sw; lz += (Math.sin(tt * 4.1) * rz + Math.sin(tt * 3.3 + 1) * fz) * sw
    let root = [w.x, 0, w.z], lift = 0, back = 0, twist = 0, crouch = 0
    if (w.mode === 'lifted') lift = 0.42 + Math.sin(tt * 9) * 0.03
    if (w.lift) back = -0.22
    if (w.strain > 0) back -= 0.08
    if (w.techAnim) {
      const a = w.techAnim, s = Math.sin(Math.min(1, a.t / 0.45) * Math.PI)
      if (a.k === 'nage') twist = a.sg * s * 0.9
      if (a.k === 'utchari') { back -= 0.45 * s; twist = s * 0.6 }
    }
    if (w.burst && w.burst.d === 'f') crouch = 0.05
    const tw = Math.cos(twist), ts = Math.sin(twist)
    for (let i = 0; i < NP; i++) {
      let [px, py, pz] = POSE[i]
      // ねじり（投げ・うっちゃり）は胴から上だけ
      if (twist && py > 0.95) { const x = px * tw + pz * ts, z = -px * ts + pz * tw; px = x; pz = z }
      const up = Math.max(0, (py - 0.8) / 0.85) // 上ほど傾きが効く
      pz += back * up + crouch * up
      py -= crouch * 0.5
      let X = root[0] + rx * px + fx * pz + lx * up, Y = py + lift, Z = root[2] + rz * px + fz * pz + lz * up
      t[i * 3] = X; t[i * 3 + 1] = Y; t[i * 3 + 2] = Z
    }
    // 筋肉: 立っている時は強め。体勢が崩れるほど弱くなる
    const base = 0.16 + 0.12 * w.bal
    for (let i = 0; i < NP; i++) k[i] = base
    for (const i of LEG) k[i] = 0.22 + 0.12 * w.bal
    k[13] = k[16] = 0.55
    // 腕: 押す・張る・抱く
    if (o) {
      const ob = o.rig ? o.rig.p : null
      if (w.burst && w.burst.d === 'f' && ob) { this.reach(7, ob, 2, -0.12, 0.1, 0.35); this.reach(10, ob, 2, 0.12, 0.1, 0.35) }
      if ((w.holding || w.mode === 'hang' || w.lift) && ob) {
        // 相手の背中のまわしをつかむ
        const bx = ob[0 * 3] - ob[2 * 3], bz = ob[0 * 3 + 2] - ob[2 * 3 + 2]
        const ox = o.rig ? Math.sin(o.yaw) : 0, oz = o.rig ? Math.cos(o.yaw) : 0, orx = Math.cos(o.yaw), orz = -Math.sin(o.yaw)
        for (const [h, sg] of [[7, -1], [10, 1]]) {
          t[h * 3] = ob[0] - ox * 0.28 + orx * sg * 0.2 + bx * 0; t[h * 3 + 1] = ob[1] + 0.12; t[h * 3 + 2] = ob[2] - oz * 0.28 + orz * sg * 0.2
          k[h] = 0.45; k[h - 1] = 0.2
        }
      }
      if (w.slapAnim > 0 && ob) { const h = w.slapSide > 0 ? 10 : 7; this.reach(h, ob, 4, 0, 0, 0.7); k[h - 1] = 0.3 }
    }
    if (w.mode === 'lifted') {
      // 吊られた: 胴は相手の胸の前、脚は力が抜けて足だけバタバタ
      const f = w.flail * 11
      for (const [i, s] of [[12, 1], [13, 1], [15, -1], [16, -1]]) { t[i * 3 + 1] += 0.18 + Math.sin(f * s + i) * 0.22; t[i * 3] += Math.sin(f * 0.7 + i) * 0.12; t[i * 3 + 2] += Math.cos(f * s) * 0.18; k[i] = 0.09 }
      for (const i of [6, 7, 9, 10]) { t[i * 3 + 1] += 0.35 + Math.sin(f * 1.3 + i) * 0.2; k[i] = 0.07 }
      for (const i of TORSO) k[i] = 0.32
    }
    if (w.mode === 'hang') {
      // ぶら下がり: 足が俵から浮いて外へ反る。腕だけで相手に掛かっている
      const ox = o ? o.x - w.x : 0, oz = o ? o.z - w.z : 0, d = Math.hypot(ox, oz) || 1, ux = -ox / d, uz = -oz / d
      const sag = 0.25 + (1 - w.grip) * 0.45 + Math.sin(tt * 5) * 0.04
      for (let i = 0; i < NP; i++) {
        const h = POSE[i][1], below = Math.max(0, 1.4 - h)
        t[i * 3] += ux * below * 0.55; t[i * 3 + 2] += uz * below * 0.55; t[i * 3 + 1] -= below * sag * 0.5 - 0.05
      }
      for (const i of LEG) k[i] = 0.035
      k[13] = k[16] = 0.02
      for (const i of TORSO) k[i] = 0.2
    }
    if (w.mode === 'fall') { const off = groundAt(w.x, w.z) < 0 ? 0 : 1; for (let i = 0; i < NP; i++) k[i] = 0.004 * off; k[4] = 0.002 * off }  // 台の外は筋肉ゼロ＝そのまま落ちる
  }
  reach(h, ob, j, dx, dy, kk) { const t = this.t; t[h * 3] = ob[j * 3] + dx; t[h * 3 + 1] = ob[j * 3 + 1] + dy; t[h * 3 + 2] = ob[j * 3 + 2]; this.k[h] = kk }
  // 倒れ始めに勢いを足す（投げは高く・遠く）
  kick(dx, dz, sp, up) {
    const p = this.p, o = this.o
    for (let i = 0; i < NP; i++) { const hgt = Math.max(0, p[i * 3 + 1] - 0.3); const s = sp * (0.4 + hgt * 0.55) / 60; o[i * 3] -= dx * s; o[i * 3 + 2] -= dz * s; o[i * 3 + 1] -= up / 60 * (0.6 + hgt * 0.3) }
  }
  step(dt) {
    const p = this.p, o = this.o, t = this.t, k = this.k, g = 9.8 * dt * dt
    for (let i = 0; i < NP; i++) {
      const j = i * 3
      for (let a = 0; a < 3; a++) { const v = (p[j + a] - o[j + a]) * 0.985; o[j + a] = p[j + a]; p[j + a] += v }
      p[j + 1] -= g
      const kk = k[i]; p[j] += (t[j] - p[j]) * kk; p[j + 1] += (t[j + 1] - p[j + 1]) * kk; p[j + 2] += (t[j + 2] - p[j + 2]) * kk
    }
    for (let it = 0; it < 6; it++) {
      for (const s of STICKS) {
        const a = s.a * 3, b = s.b * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]
        const d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - s.L) / d * 0.5 * s.k
        p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f
      }
      this.floor()
    }
  }
  floor() {
    const p = this.p, o = this.o
    for (let i = 0; i < NP; i++) {
      const j = i * 3, r = RAD[i], gy = groundAt(p[j], p[j + 2])
      if (p[j + 1] < gy + r) { p[j + 1] = gy + r; o[j] += (p[j] - o[j]) * 0.4; o[j + 2] += (p[j + 2] - o[j + 2]) * 0.4; this.ground[i] = 1 } else this.ground[i] = 0
    }
  }
}
// 土俵の上は高さ0、土俵の外（台の下）は一段低い
export const DOHYO_HALF = R, DROP = 0.6
export function groundAt(x, z) { return Math.max(Math.abs(x), Math.abs(z)) < DOHYO_HALF ? 0 : -DROP }
// 2人の体が重ならない
const BODY = [0, 1, 2, 4]
export function separate(A, B) {
  const a = A.p, b = B.p
  for (const i of BODY) for (const j of BODY) {
    const dx = b[j * 3] - a[i * 3], dy = b[j * 3 + 1] - a[i * 3 + 1], dz = b[j * 3 + 2] - a[i * 3 + 2], d = Math.hypot(dx, dy, dz) || 1e-6, m = RAD[i] + RAD[j]
    if (d < m) { const f = (m - d) / d * 0.5; a[i * 3] -= dx * f; a[i * 3 + 1] -= dy * f; a[i * 3 + 2] -= dz * f; b[j * 3] += dx * f; b[j * 3 + 1] += dy * f; b[j * 3 + 2] += dz * f }
  }
}
