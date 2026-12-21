// 決まり手の読み上げ（行司役）を VOICEVOX（localhost:50021・青山龍星）で作る。node art/make-voice.mjs → art/voice/k_*.wav → snd/k_*.mp3
// 張った声にするため抑揚を強め、最後の母音を少し伸ばす
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const H = 'http://localhost:50021', SP = 13
const LINES = {
  oshidashi: 'おしだしー', yorikiri: 'よりきりー', tsuridashi: 'つりだしー', tsuriotoshi: 'つりおとしー', uwatenage: 'うわてなげー',
  utchari: 'うっちゃりー', tsukitaoshi: 'つきたおしー', tsukidashi: 'つきだしー', hatakikomi: 'はたきこみー', oshitaoshi: 'おしたおしー',
  yoritaoshi: 'よりたおしー', isamiashi: 'いさみあしー', koshikudake: 'こしくだけー', doutai: 'どうたい、とりなおしー',
}
fs.mkdirSync('art/voice', { recursive: true })
for (const [k, txt] of Object.entries(LINES)) {
  const aq = await (await fetch(`${H}/audio_query?speaker=${SP}&text=${encodeURIComponent(txt)}`, { method: 'POST' })).json()
  aq.speedScale = 1.05; aq.intonationScale = 1.7; aq.volumeScale = 1.25; aq.pitchScale = 0.04; aq.prePhonemeLength = 0.05; aq.postPhonemeLength = 0.15
  const m = aq.accent_phrases.flatMap(p => p.moras); const last = m[m.length - 1]; if (last) last.vowel_length = Math.max(last.vowel_length, 0.32)
  const r = await fetch(`${H}/synthesis?speaker=${SP}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(aq) })
  const wav = `art/voice/k_${k}.wav`; fs.writeFileSync(wav, Buffer.from(await r.arrayBuffer()))
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '44100', '-af', 'loudnorm=I=-15:TP=-1.5', '-b:a', '80k', `snd/k_${k}.mp3`])
  console.log(k)
}
