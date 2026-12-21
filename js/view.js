// 3D の見た目: 国技館っぽい暗い館内・照らされた土俵・ぐにゃぐにゃの力士2人
import * as THREE from 'three'
import { R } from './core.js?v=1'
import { P, DOHYO_HALF, DROP } from './rig.js?v=1'

const V3 = THREE.Vector3
export function makeView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x15100d)
  scene.fog = new THREE.Fog(0x15100d, 11, 26)
  const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 60)

  // 明かり: 吊り屋根の下の暖かい照明（上から）と、館内のほのかな明かり
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x3a2a1e, 0.75))
  const key = new THREE.DirectionalLight(0xfff1dd, 2.1); key.position.set(2.5, 9, 3.5); key.castShadow = true
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); key.shadow.bias = -0.0008
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xffc48a, 0.6); rim.position.set(-4, 3, -5); scene.add(rim)

  // ---- 土俵: 土を盛った台・俵・仕切り線・蛇の目の砂
  const clayTex = noiseTex(256, [196, 150, 98], 16)
  const top = new THREE.Mesh(new THREE.BoxGeometry(DOHYO_HALF * 2, DROP, DOHYO_HALF * 2), [
    mat(0xa77a4b), mat(0xa77a4b), new THREE.MeshStandardMaterial({ map: clayTex, roughness: 0.95 }), mat(0x8e6440), mat(0xa77a4b), mat(0xa77a4b)])
  top.position.y = -DROP / 2; top.receiveShadow = true; scene.add(top)
  // 段（踏み俵の代わりの段差の線）
  const edge = new THREE.Mesh(new THREE.BoxGeometry(DOHYO_HALF * 2 + 0.02, 0.04, DOHYO_HALF * 2 + 0.02), mat(0xd9c08e)); edge.position.y = -0.03; scene.add(edge)
  // 俵: 藁を巻いた丸い俵を輪に並べる。徳俵（4か所だけ外へずらす）
  const tawaraM = new THREE.MeshStandardMaterial({ map: strawTex(), roughness: 0.9 })
  const n = 20
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.92) / n) * Math.PI * 2, rr = R + 0.11 + ((i % 5 === 2) ? 0.1 : 0)
    const L = 2 * rr * Math.sin((a1 - a0) / 2)
    const g = new THREE.CapsuleGeometry(0.085, L - 0.17, 4, 8); g.rotateZ(Math.PI / 2)
    const m = new THREE.Mesh(g, tawaraM), am = (a0 + a1) / 2
    m.position.set(Math.sin(am) * rr * Math.cos((a1 - a0) / 2), 0.05, Math.cos(am) * rr * Math.cos((a1 - a0) / 2)); m.rotation.y = am
    m.castShadow = true; m.receiveShadow = true; scene.add(m)
  }
  // 蛇の目の砂（俵の外の細い輪）
  const ja = new THREE.Mesh(new THREE.RingGeometry(R + 0.22, R + 0.55, 64), new THREE.MeshStandardMaterial({ color: 0xe4d2a8, roughness: 1 })); ja.rotation.x = -Math.PI / 2; ja.position.y = 0.004; scene.add(ja)
  // 仕切り線
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.9), new THREE.MeshBasicMaterial({ color: 0xf4efe4 })); l.rotation.x = -Math.PI / 2; l.position.set(s * 0.35, 0.006, 0); scene.add(l) }
  // 館の床・観客席（暗い升席に座る人）
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(0x2a1f18)); floor.rotation.x = -Math.PI / 2; floor.position.y = -DROP; floor.receiveShadow = true; scene.add(floor)
  crowd(scene)
  // 吊り屋根の房（四隅の青・赤・白・黒）
  const fusa = [[0x2f5a8f, 1, -1], [0xa8322b, 1, 1], [0xe8e2d4, -1, 1], [0x222222, -1, -1]]
  for (const [c, x, z] of fusa) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.9, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); f.position.set(x * 4.4, 4.6, z * 4.4); scene.add(f) }

  const wrestlers = [makeWrestler(scene, 0), makeWrestler(scene, 1)]

  let aim = new V3(0, 0.9, 0), camAng = Math.PI / 2, camDist = 6.6
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix()
    camDist = 4.6 + 2.6 / Math.min(1.25, Math.max(0.45, cam.aspect))
  }
  // カメラ: 自分の斜め後ろ・高めから相手の方を見る。向きはゆっくりだけ追う（操作中に振り回さない）
  function camera(S, dt, snap, zoom = 0) {
    const [A, B] = S.w
    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2
    const want = Math.atan2(A.x - B.x, A.z - B.z) + 0.42
    let d = want - camAng; d = Math.atan2(Math.sin(d), Math.cos(d))
    camAng += snap ? d : d * Math.min(1, dt * 0.9)
    const tx = mx * 0.7, tz = mz * 0.7
    aim.x += (tx - aim.x) * (snap ? 1 : Math.min(1, dt * 2.5)); aim.z += (tz - aim.z) * (snap ? 1 : Math.min(1, dt * 2.5))
    aim.y = 0.85 - zoom * 0.1
    const dist = camDist * (1 - zoom * 0.25), el = 0.62 - zoom * 0.12
    cam.position.set(aim.x + Math.sin(camAng) * Math.cos(el) * dist, aim.y + Math.sin(el) * dist, aim.z + Math.cos(camAng) * Math.cos(el) * dist)
    cam.lookAt(aim.x, aim.y - 0.2, aim.z)
  }
  // 画面のスワイプの向き（上=奥）を地面の向きに
  function screenDir(dx, dy) {
    const f = new V3(); cam.getWorldDirection(f); f.y = 0; f.normalize()
    const r = new V3(f.z, 0, -f.x).multiplyScalar(-1)
    return [r.x * dx - f.x * dy, r.z * dx - f.z * dy]
  }
  function project(x, y, z) { const v = new V3(x, y, z).project(cam); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight, v.z] }
  return { renderer, scene, cam, wrestlers, resize, camera, screenDir, project, render() { renderer.render(scene, cam) } }
}

function mat(c, o = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }) }
function noiseTex(n, rgb, amp) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n)
  for (let i = 0; i < n * n; i++) { const v = (Math.random() - 0.5) * amp * 2; im.data[i * 4] = rgb[0] + v; im.data[i * 4 + 1] = rgb[1] + v * 0.9; im.data[i * 4 + 2] = rgb[2] + v * 0.8; im.data[i * 4 + 3] = 255 }
  g.putImageData(im, 0, 0)
  // 箒の掃き目
  g.globalAlpha = 0.07; g.strokeStyle = '#fff'; for (let i = 0; i < 90; i++) { g.beginPath(); const y = Math.random() * n; g.moveTo(0, y); g.bezierCurveTo(n / 3, y + 6, n * 2 / 3, y - 6, n, y + 2); g.stroke() }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace; return t
}
function strawTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const g = c.getContext('2d')
  g.fillStyle = '#cbb27a'; g.fillRect(0, 0, 64, 32)
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${120 + Math.random() * 60},${95 + Math.random() * 40},50,.5)`; g.beginPath(); const y = Math.random() * 32; g.moveTo(0, y); g.lineTo(64, y + (Math.random() - 0.5) * 3); g.stroke() }
  g.fillStyle = 'rgba(90,60,30,.55)'; for (const x of [10, 32, 54]) g.fillRect(x, 0, 3, 32)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
function crowd(scene) {
  const g = new THREE.CapsuleGeometry(0.16, 0.25, 3, 6), m = new THREE.MeshStandardMaterial({ roughness: 1 })
  const N = 420, inst = new THREE.InstancedMesh(g, m, N), d = new THREE.Object3D(), col = new THREE.Color()
  const pal = [0x3b3a48, 0x4a3328, 0x2f3d34, 0x5a4a3a, 0x3a2e40, 0x6b5a48, 0x2a2a2a, 0x704030]
  let k = 0
  for (let row = 0; row < 7; row++) {
    const rr = 6.2 + row * 0.95, cnt = Math.floor(rr * 6)
    for (let i = 0; i < cnt && k < N; i++) {
      const a = (i / cnt) * Math.PI * 2 + row * 0.13 + Math.random() * 0.05
      d.position.set(Math.sin(a) * rr, -DROP + 0.32 + row * 0.38, Math.cos(a) * rr); d.rotation.set(0, a, 0); d.scale.setScalar(0.9 + Math.random() * 0.25); d.updateMatrix()
      inst.setMatrixAt(k, d.matrix); inst.setColorAt(k, col.setHex(pal[(Math.random() * pal.length) | 0]).multiplyScalar(0.55 + Math.random() * 0.3)); k++
    }
  }
  inst.count = k; scene.add(inst)
  // 升席の段
  for (let row = 0; row < 7; row++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(6.6 + row * 0.95, 6.6 + row * 0.95, 0.38 * (row + 1), 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a2a20, side: THREE.BackSide, roughness: 1 })); s.position.y = -DROP + 0.19 * (row + 1) - 0.02; scene.add(s) }
}

// 力士: 太い腹・まわし・ちょんまげ。部位はカプセルと楕円で、点の位置に毎コマ合わせる
const SKIN = [0xe2ab84, 0xc98d66], MAWASHI = [0x23367e, 0x8f2424]
function makeWrestler(scene, i) {
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[i], roughness: 0.55 })
  const mw = new THREE.MeshStandardMaterial({ color: MAWASHI[i], roughness: 0.7 })
  const hair = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.4 })
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a1210 })
  const root = new THREE.Group(); scene.add(root)
  const mk = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; root.add(x); return x }
  const segs = []
  const seg = (a, b, r, m = skin) => { const L = 1; const g = new THREE.CapsuleGeometry(r, L, 4, 10); const x = mk(g, m); segs.push({ x, a, b, r }); return x }
  // 腕・脚
  seg(P.shL, P.elL, 0.09); seg(P.elL, P.haL, 0.078); seg(P.shR, P.elR, 0.09); seg(P.elR, P.haR, 0.078)
  seg(P.hipL, P.knL, 0.14); seg(P.knL, P.ftL, 0.105); seg(P.hipR, P.knR, 0.14); seg(P.knR, P.ftR, 0.105)
  const hands = [mk(new THREE.SphereGeometry(0.075, 10, 8), skin), mk(new THREE.SphereGeometry(0.075, 10, 8), skin)]
  const feet = [mk(new THREE.SphereGeometry(0.08, 10, 8), skin), mk(new THREE.SphereGeometry(0.08, 10, 8), skin)]
  feet.forEach(f => f.scale.set(1, 0.55, 1.7))
  const belly = mk(new THREE.SphereGeometry(1, 20, 14), skin)
  const chest = mk(new THREE.SphereGeometry(1, 18, 12), skin)
  const neck = mk(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 10), skin)
  const head = mk(new THREE.SphereGeometry(0.155, 16, 12), skin)
  const mage = mk(new THREE.SphereGeometry(0.06, 10, 8), hair); mage.scale.set(0.8, 0.6, 1.5)
  const hairCap = mk(new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hair)
  const eyes = [new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark), new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark)]
  const brows = [new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), dark), new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), dark)]
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12, Math.PI), dark)
  for (const e of [...eyes, ...brows, mouth]) root.add(e)
  const belt = mk(new THREE.CylinderGeometry(0.44, 0.4, 0.2, 22), mw)
  const flap = mk(new THREE.BoxGeometry(0.22, 0.2, 0.05), mw)
  const sagari = []
  for (let s = -2; s <= 2; s++) { const x = mk(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5), mw); sagari.push([x, s]) }

  const q = new THREE.Quaternion(), up = new V3(0, 1, 0), va = new V3(), vb = new V3(), m4 = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3()
  const pt = (p, j, v) => v.set(p[j * 3], p[j * 3 + 1], p[j * 3 + 2])
  function orient(obj, x, y, z) { m4.makeBasis(x, y, z); obj.quaternion.setFromRotationMatrix(m4) }
  return {
    root,
    update(rig, w) {
      const p = rig.p
      for (const s of segs) {
        pt(p, s.a, va); pt(p, s.b, vb)
        const d = vb.clone().sub(va), L = d.length()
        s.x.position.copy(va).add(vb).multiplyScalar(0.5)
        s.x.quaternion.setFromUnitVectors(up, d.normalize())
        s.x.scale.set(1, (L + 2 * s.r) / (1 + 2 * s.r), 1)
      }
      pt(p, P.haL, hands[0].position); pt(p, P.haR, hands[1].position)
      pt(p, P.ftL, feet[0].position); pt(p, P.ftR, feet[1].position)
      // 胴の向き: 左右＝肩、上＝骨盤→胸
      pt(p, P.shR, va); pt(p, P.shL, vb); X.copy(va).sub(vb).normalize()
      pt(p, P.chest, va); pt(p, P.pelvis, vb); Y.copy(va).sub(vb).normalize()
      Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z).normalize()
      for (const f of feet) orient(f, X, up, Z)
      pt(p, P.belly, belly.position); orient(belly, X, Y, Z); belly.scale.set(0.43, 0.4, 0.4)
      belly.position.addScaledVector(Z, 0.03)
      pt(p, P.chest, chest.position); orient(chest, X, Y, Z); chest.scale.set(0.37, 0.25, 0.3)
      pt(p, P.neck, neck.position); orient(neck, X, Y, Z)
      // 頭は首→頭の向き
      pt(p, P.head, head.position)
      pt(p, P.head, va); pt(p, P.neck, vb); const HY = va.clone().sub(vb).normalize(), HZ = new V3().crossVectors(X, HY).normalize(), HX = new V3().crossVectors(HY, HZ)
      orient(head, HX, HY, HZ)
      hairCap.position.copy(head.position).addScaledVector(HY, 0.012).addScaledVector(HZ, -0.01); orient(hairCap, HX, HY, HZ)
      mage.position.copy(head.position).addScaledVector(HY, 0.16).addScaledVector(HZ, 0.0); orient(mage, HX, HY, HZ)
      const strain = (w && (w.strain > 0 || w.mode === 'lifted' || w.mode === 'hang' || (w.holding && w.grip < 0.4))) ? 1 : 0
      const hurt = w && (w.mode === 'fall' || w.touchT >= 0) ? 1 : 0
      for (const [e, s] of [[eyes[0], -1], [eyes[1], 1]]) { e.position.copy(head.position).addScaledVector(HX, s * 0.055).addScaledVector(HY, 0.02).addScaledVector(HZ, 0.14); e.scale.set(1, hurt ? 0.3 : strain ? 0.45 : 1, 1); orient(e, HX, HY, HZ) }
      for (const [b, s] of [[brows[0], -1], [brows[1], 1]]) { b.position.copy(head.position).addScaledVector(HX, s * 0.058).addScaledVector(HY, 0.065 + strain * 0.01).addScaledVector(HZ, 0.13); orient(b, HX, HY, HZ); b.rotateZ(s * (strain ? -0.45 : 0.12)) }
      mouth.position.copy(head.position).addScaledVector(HY, -0.07).addScaledVector(HZ, 0.135); orient(mouth, HX, HY, HZ); mouth.rotateZ(strain || hurt ? 0 : Math.PI); mouth.scale.setScalar(strain || hurt ? 1.3 : 1)
      // まわし
      pt(p, P.pelvis, belt.position); belt.position.addScaledVector(Y, 0.02); orient(belt, X, Y, Z)
      flap.position.copy(belt.position).addScaledVector(Z, 0.4).addScaledVector(Y, -0.12); orient(flap, X, Y, Z)
      for (const [x, s] of sagari) { x.position.copy(belt.position).addScaledVector(Z, 0.41).addScaledVector(X, s * 0.045).addScaledVector(Y, -0.22 - Math.abs(s) * 0.01); orient(x, X, Y, Z) }
    },
  }
}
