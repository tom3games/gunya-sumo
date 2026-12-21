// 技のボタンの中身（画面のボタンと検査用 bot が同じ物を使う）。指1本の操作と同じ技を出す。2つ同時押しはさせない
// 吊り・投げ・うっちゃりは1回押すだけ: まだ抱いていなければ自分で抱きついてから技を出す。抱く＝押すたびに抱く/放す
import { act, R, C, ed } from './core.js?v=2'
const REACH = C.holdReach + 0.5

// 相手を台の外へ近い方へ投げる向き
function nageDir(S) {
  const w = S.w[0], o = S.w[1], dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d
  let best = 'l', bs = -9
  for (const [k, sg] of [['l', 1], ['r', -1]]) { const tx = -nz * sg * 0.8 + nx * 0.4, tz = nx * sg * 0.8 + nz * 0.4, s = Math.max(Math.abs(o.x + tx * 1.5), Math.abs(o.z + tz * 1.5)); if (s > bs) { bs = s; best = k } }
  return best
}

export function makePad(me = 0) {
  const p = {
    hold: false, auto: false, pend: null, watch: false, finger: false,
    reset() { p.hold = false; p.auto = false; p.pend = null; p.watch = false; p.finger = false },
    // 抱くかどうか（ボタンと指の長押しのどちらかが押している間）
    sync(S) { const on = p.finger || p.hold; if (on !== S.w[me].holdOn) act(S, me, { k: 'hold', on }) },
    state(S) {
      const w = S.w[me], o = S.w[1 - me], fight = S.phase === 'fight', d = Math.hypot(o.x - w.x, o.z - w.z)
      const near = w.holding || d <= REACH, both = w.mode === 'stand' && o.mode === 'stand' && !w.lift
      return {
        push: fight && w.mode === 'stand' && !w.holding && !w.lift,
        slap: fight && (w.mode === 'stand' || w.mode === 'hang'),
        hold: fight && (w.mode === 'stand' || w.mode === 'hang' || w.holdOn),
        tsuri: fight && both && near,
        nage: fight && both && near,
        utchari: fight && ((both && near && ed(w) > R - 0.62) || w.mode === 'hang'),
      }
    },
    dropAuto(S) { if (p.auto) { p.hold = false; p.auto = false; p.sync(S) } },
    run(S, kind) {
      const w = S.w[me], d = kind === 'tsuri' ? 'up' : kind === 'utchari' ? 'down' : nageDir(S)
      act(S, me, { k: 'tech', d })
      if (kind === 'tsuri' && w.lift) p.watch = true; else p.dropAuto(S)
    },
    // 押した。効いたら true
    press(S, k) {
      const w = S.w[me]
      if (S.phase !== 'fight' || !p.state(S)[k]) return false
      if (k === 'push') act(S, me, { k: 'push', d: 'f' })
      else if (k === 'slap') act(S, me, { k: 'slap' })
      else if (k === 'hold') { p.hold = !p.hold; p.auto = false; p.pend = null; p.watch = false; p.sync(S) }
      else if (w.holding || w.mode === 'hang') p.run(S, k)
      else { if (!p.hold) { p.hold = true; p.auto = true; p.sync(S) } p.pend = { k, until: S.t + 1.1 } }
      return true
    },
    // 毎コマ（act の前）
    tick(S) {
      const w = S.w[me], o = S.w[1 - me]
      if (p.pend) {
        if (w.holding || w.mode === 'hang') { const k = p.pend.k; p.pend = null; p.run(S, k) }
        else if (S.t > p.pend.until || w.mode !== 'stand' || S.phase !== 'fight') { p.pend = null; p.dropAuto(S) }
      }
      if (p.watch) {
        if (!w.lift) { p.watch = false; p.dropAuto(S) }
        else if (p.auto && ed(o) > R + 0.05) { p.watch = false; p.dropAuto(S) }   // 台の外まで運んだら放す
      }
    },
  }
  return p
}
