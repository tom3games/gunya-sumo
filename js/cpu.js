// CPU の力士と、検査用の bot。どれも act() だけで動かす（人の指と同じ口）
import { act, R, C, rng, ed } from './core.js?v=3'
import { makePad } from './pad.js?v=3'

export const DIFF = {
  easy: { power: 0.8, react: 0.62, think: 0.55, hold: 0.25, slap: 0.15, tech: 0.18, henka: 0, cling: 0.3, edgeSense: 0.3, read: 0.12 },
  normal: { power: 0.95, react: 0.42, think: 0.38, hold: 0.45, slap: 0.25, tech: 0.32, henka: 0.06, cling: 0.6, edgeSense: 0.65, read: 0.35 },
  hard: { power: 1.1, react: 0.26, think: 0.24, hold: 0.55, slap: 0.3, tech: 0.45, henka: 0.14, cling: 0.85, edgeSense: 0.9, read: 0.5 },
}
const r2 = ed
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// 相手（o）が土俵際にいるか: 自分から見て相手の後ろが俵まで近い
function behind(w, o) { const ux = (o.x - w.x), uz = (o.z - w.z), d = Math.hypot(ux, uz) || 1; const px = o.x + ux / d * 0.9, pz = o.z + uz / d * 0.9; return Math.max(Math.abs(px), Math.abs(pz)) > R - 0.05 }

// 人の速さの考え方を持つ力士（CPU にも、テストの「正しく遊ぶ bot」にも使う）
export function makeAI(cfg, seed = 1) {
  const rnd = rng(seed)
  let next = cfg.react + rnd() * 0.2, holdT = 0, lastT = 0, tachi = false
  return function think(S, i) {
    const w = S.w[i], o = S.w[1 - i], dt = S.t - lastT; lastT = S.t
    if (S.phase === 'ready') { tachi = false; return }
    if (S.phase !== 'fight') { if (w.holdOn) act(S, i, { k: 'hold', on: false }); return }
    // 長押しを続ける間
    if (w.holdOn) holdT += dt
    next -= dt
    if (next > 0) return
    next = cfg.think * (0.7 + rnd() * 0.6)
    const d = dist(w, o)
    if (!tachi) { tachi = true; next = cfg.react * (0.6 + rnd() * 0.5); if (rnd() < cfg.henka) { act(S, i, { k: 'push', d: rnd() < 0.5 ? 'l' : 'r' }); return } act(S, i, { k: 'push', d: 'f' }); return }
    if (w.mode === 'lifted') { if (rnd() < 0.6) act(S, i, { k: 'slap' }); return }
    if (w.mode === 'hang') {
      if (rnd() < cfg.tech * (o.burst ? 1.4 : 0.7)) { act(S, i, { k: 'tech', d: 'down' }); return }
      if (!w.holdOn) act(S, i, { k: 'hold', on: true })
      return
    }
    if (w.mode !== 'stand' || o.mode === 'fall' || o.touchT >= 0) return
    if (w.lift) {
      // 吊ったら俵まで運ぶ。運べそうにないなら落とす
      if (r2(o) > R + 0.15) { act(S, i, { k: 'hold', on: false }); holdT = 0; return }
      if (behind(w, o)) { next = 0.12; return }
      if (w.grip < 0.3 || w.lift.t > 1.4) { if (rnd() < cfg.tech) act(S, i, { k: 'tech', d: 'down' }); act(S, i, { k: 'hold', on: false }); holdT = 0 }
      return
    }
    // 相手がぶら下がっている: 張り手で振りほどく・引っぱられないよう下がる
    if (o.mode === 'hang') {
      if (w.holdOn) { act(S, i, { k: 'hold', on: false }); holdT = 0; return }
      if (rnd() < 0.55 + cfg.edgeSense * 0.3) act(S, i, { k: 'slap' }); else act(S, i, { k: 'push', d: 'b' })
      next *= 0.6
      return
    }
    if (o.mode === 'lifted') return
    const meEdge = r2(w) > R - 0.95, oppEdge = behind(w, o)
    if (w.holding) {
      if (oppEdge && w.grip > 0.35 && rnd() < cfg.tech) { act(S, i, { k: 'tech', d: 'up' }); return }
      if (meEdge && rnd() < cfg.tech * cfg.edgeSense * 1.5) { act(S, i, { k: 'tech', d: rnd() < 0.55 ? 'down' : (rnd() < 0.5 ? 'l' : 'r') }); return }
      if (!oppEdge && o.bal < 0.42 && rnd() < cfg.tech) { act(S, i, { k: 'tech', d: rnd() < 0.5 ? 'l' : 'r' }); return }
      if (o.holding && holdT > 3 && rnd() < 0.5) { act(S, i, { k: 'hold', on: false }); holdT = 0; next = 0.1; return }
      if (holdT > 2.5 && rnd() < cfg.tech * 0.25) { act(S, i, { k: 'tech', d: o.bal > 0.6 ? 'up' : rnd() < 0.5 ? 'l' : 'r' }); return }
      if (w.grip < 0.15 || holdT > 6) { act(S, i, { k: 'hold', on: false }); holdT = 0 }
      return
    }
    // 土俵際では抱きついて残る
    if (meEdge && rnd() < cfg.cling) { act(S, i, { k: 'hold', on: true }); holdT = 0; return }
    if (w.holdOn && d > C.holdReach + 0.5) { act(S, i, { k: 'hold', on: false }); holdT = 0 }
    if (d > C.contact + 0.35) { act(S, i, { k: 'push', d: 'f' }); return }
    // 相手が前へ出てきたら、たまに引く・よける
    if (o.burst && o.burst.d === 'f' && rnd() < cfg.henka * 2.5 + (o.pushChain >= 2 ? cfg.read : 0)) { act(S, i, { k: 'push', d: rnd() < 0.5 ? 'b' : (rnd() < 0.5 ? 'l' : 'r') }); return }
    // 相手が張り手を連打してきたら抱きつく
    const rr = rnd()
    if (o.holding && rr < 0.35) { act(S, i, { k: 'slap' }); return }
    if (rr < cfg.hold) { act(S, i, { k: 'hold', on: true }); holdT = 0; return }
    if (rr < cfg.hold + cfg.slap) { act(S, i, { k: 'slap' }); return }
    act(S, i, { k: 'push', d: 'f' })
  }
}

// ---- 検査用の bot（人の指の代わり）。act の呼び方は人の操作で起こせる物だけ
export const BOTS = {
  idle: () => () => {},
  mash: seed => { const rnd = rng(seed); let n = 0; return (S, i) => { if (S.phase !== 'fight') return; n -= 1 / 60; if (n <= 0) { n = 0.12 + rnd() * 0.06; act(S, i, { k: 'slap' }) } } },
  pushOnly: seed => { const rnd = rng(seed); let n = 0; return (S, i) => { if (S.phase !== 'fight') return; n -= 1 / 60; if (n <= 0) { n = 0.3 + rnd() * 0.1; act(S, i, { k: 'push', d: 'f' }) } } },
  holdOnly: () => (S, i) => { if (S.phase === 'fight' && !S.w[i].holdOn) act(S, i, { k: 'hold', on: true }) },
  // 人の速さ（反応0.35〜0.5秒・迷いあり）で、遊び方どおりに遊ぶ
  smart: seed => makeAI({ power: 1, react: 0.4, think: 0.42, hold: 0.55, slap: 0.2, tech: 0.55, henka: 0.03, cling: 0.9, edgeSense: 0.9, read: 0.3 }, seed),
  // 画面のボタンだけで遊ぶ bot（押す・張り手・抱く・吊り・投げ・うっちゃり。払いの操作は使わない）。人の速さ
  padSmart: seed => {
    const rnd = rng(seed), p = makePad(0); let next = 0.45
    return (S, i) => {
      p.tick(S)
      if (S.phase !== 'fight') return
      next -= 1 / 60; if (next > 0) return
      next = 0.4 * (0.7 + rnd() * 0.6)
      const w = S.w[0], o = S.w[1], d = dist(w, o), st = p.state(S)
      if (w.mode === 'hang') { if (rnd() < 0.5) p.press(S, 'utchari'); return }
      if (w.mode !== 'stand' || o.mode === 'fall' || o.touchT >= 0 || w.lift || p.pend) return
      if (o.mode === 'hang') { p.press(S, 'slap'); return }
      if (o.mode === 'lifted') return
      const meEdge = ed(w) > R - 0.95, oppEdge = behind(w, o)
      if (w.holding) {
        if (oppEdge && w.grip > 0.35 && rnd() < 0.6) { p.press(S, 'tsuri'); return }
        if (meEdge && rnd() < 0.6) { p.press(S, 'utchari'); return }
        if (o.bal < 0.5 && rnd() < 0.55) { p.press(S, 'nage'); return }
        if (rnd() < 0.3) { p.press(S, 'tsuri'); return }
        if (w.grip < 0.2 || rnd() < 0.25) p.press(S, 'hold')
        return
      }
      if (p.hold && !w.holding && d > C.holdReach + 0.5) { p.press(S, 'hold'); return }
      if (meEdge && rnd() < 0.8) { p.press(S, 'hold'); return }
      if (d > C.contact + 0.35) { p.press(S, 'push'); return }
      const rr = rnd()
      if (rr < 0.3) p.press(S, o.bal < 0.55 ? 'nage' : 'tsuri')
      else if (rr < 0.45) p.press(S, 'slap')
      else if (rr < 0.55) p.press(S, 'hold')
      else p.press(S, 'push')
    }
  },
}
