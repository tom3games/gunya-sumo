import './mute-auto.mjs'
// 画面を撮る: node shot.mjs [名前] [幅x高さ]。サーバは自分で立てる
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8893, name = process.argv[2] || 'title', [W, H] = (process.argv[3] || '390x844').split('x').map(Number)
const srv = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(`http://localhost:${PORT}/?lang=${process.env.LANG2 || 'ja'}`); await p.waitForFunction('window.__gsReady', null, { timeout: 15000 })
await p.waitForTimeout(1500)
if (name !== 'title') {
  await p.evaluate(s => window.gs.start(s, 'normal'), 5)
  if (process.env.SCENE) await p.evaluate(process.env.SCENE)
  await p.waitForTimeout(+(process.env.WAIT || 3500))
}
await p.screenshot({ path: `shots/${name}-${W}x${H}.png` })
console.log('errors:', errs.length ? errs : 0)
await b.close(); srv.kill()
