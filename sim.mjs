// bot どうしの取組を何百番も回して、勝ち方の分布を見る。node sim.mjs [番数]
import { createBout, step, KIMARITE } from './js/core.js?v=1'
import { makeAI, DIFF, BOTS } from './js/cpu.js?v=1'
const N = +(process.argv[2] || 200)
export function run(botName, diff, seed) {
  const S = createBout({ seed, p0: 1, p1: DIFF[diff].power, readyT: 0.5 })
  const me = BOTS[botName](seed * 7 + 1), cpu = makeAI(DIFF[diff], seed * 13 + 5)
  for (let k = 0; k < 60 * 70 && S.phase !== 'end'; k++) { me(S, 0); cpu(S, 1); step(S) }
  return S
}
const bots = (process.argv[3] || 'idle,mash,pushOnly,holdOnly,smart').split(',')
for (const diff of ['easy', 'normal', 'hard']) {
  for (const b of bots) {
    let win = 0, lose = 0, dt = 0, t = 0; const kim = {}, st = {}
    for (let s = 1; s <= N; s++) {
      const S = run(b, diff, s), r = S.result
      if (!r || r.doutai) dt++; else if (r.winner === 0) win++; else lose++
      if (r) { kim[r.kim] = (kim[r.kim] || 0) + 1; t += r.t }
      for (const [k, v] of Object.entries(S.w[0].stats)) st[k] = (st[k] || 0) + v
      st.cpuHang = (st.cpuHang || 0) + S.w[1].stats.hang
    }
    const top = Object.entries(kim).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}${v}`).join(' ')
    const sst = ['tsuri', 'tsuriOk', 'nage', 'nageOk', 'utchari', 'utchariOk', 'hang', 'cpuHang'].map(k => `${k}${st[k] || 0}`).join(' ')
    console.log(`${diff.padEnd(6)} ${b.padEnd(8)} 勝${(win / N * 100).toFixed(0).padStart(3)}% 負${(lose / N * 100).toFixed(0).padStart(3)}% 同${(dt / N * 100).toFixed(0).padStart(3)}% 平均${(t / N).toFixed(1)}s | ${top} | ${sst}`)
  }
}
