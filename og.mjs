import './mute-auto.mjs'
// og.png（1200x630）: 吊られて足がバタバタの場面＋題名。node og.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8896
const srv = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await p.goto(`http://localhost:${PORT}/?lang=ja`); await p.waitForFunction('window.__gsReady')
await p.evaluate(() => {
  const g = window.gs; g.start(21, 'normal'); g.setAI(() => {})
  const S = g.S; S.readyT = 0; S.w[0].x = 0.2; S.w[1].x = 1.05; S.w[1].bal = 0.1
})
await p.waitForFunction(() => window.gs.S.phase === 'fight')
await p.evaluate(() => { const g = window.gs, S = g.S; g.act(S, 0, { k: 'hold', on: true }) })
await p.waitForTimeout(400)
await p.evaluate(() => { const g = window.gs, S = g.S; S.rnd = () => 0.99; g.act(S, 0, { k: 'tech', d: 'up' }) })
await p.waitForTimeout(650)
await p.evaluate(() => {
  window.gs.pause(true); const g = window.gs, S = g.S, mx = (S.w[0].x + S.w[1].x) / 2, mz = (S.w[0].z + S.w[1].z) / 2; g.camHold = true; g.view.cam.position.set(mx + 0.9, 1.45, mz + 4.1); g.view.cam.lookAt(mx, 0.95, mz); g.view.cam.setViewOffset(1200, 630, -300, 0, 1200, 630)
  for (const s of ['.hud', '#btnQuit', '#call', '#finger', '#pad']) { const e = document.querySelector(s); if (e) e.style.display = 'none' }
  const d = document.createElement('div')
  d.innerHTML = '<p style="margin:0;display:inline-block;background:#1d1611;color:#f6efdf;font:900 30px/1 \'Hiragino Mincho ProN\';letter-spacing:.3em;padding:10px 14px 9px;box-shadow:0 0 0 3px #d8b25c">ぐにゃぐにゃ相撲</p><h1 style="margin:14px 0 0;font:900 116px/.9 \'Arial Rounded MT Bold\',sans-serif;color:#f6efdf;text-shadow:0 7px 0 #7d2418,0 14px 26px rgba(0,0,0,.6)">Wobbly<br>Sumo</h1><p style="margin:22px 0 0;font:800 30px/1.35 \'Hiragino Kaku Gothic ProN\';color:#eadfc6;text-shadow:0 2px 8px #000">吊られたら、足だけバタバタ。</p>'
  d.style.cssText = 'position:fixed;left:56px;top:70px;z-index:9'
  document.body.appendChild(d)
})
await p.waitForTimeout(300)
// 体が左右の真ん中より右に来るよう、カメラを少しずらして撮る
await p.screenshot({ path: 'og.png' })
await b.close(); srv.kill(); console.log('og.png')
