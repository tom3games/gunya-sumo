# Wobbly Sumo（ぐにゃぐにゃ相撲）PROGRESS

- 開き方: `PORT=8893 node server.mjs` → http://localhost:8893/
- 検査: `node verify.mjs`（chromium は CDP の本物のタッチで全操作・webkit は通し）／ bot の分布: `node sim.mjs 200`
- 仕様の正本: ~/Desktop/claudecode/ideas/gunya-sumo.md

## 2026-12-21 初版
- 構成: js/core.js（勝ち負けの計算・node でも動く）・js/cpu.js（CPU 3段と検査用 bot）・js/rig.js（点と棒のぐにゃぐにゃの体）・js/view.js（three r185 の国技館）・js/game.js（画面・指1本の操作・音）
- laser-limbo の body.js は1人用の IK（足が床に着いている前提）で、2人がつかみ合う・吊られて足が浮く・ぶら下がるを解けないため、骨の比率と「目標の姿勢へ追う」考え方だけ借り、体は Verlet の点と棒で作った（ぐにゃぐにゃは筋肉のばねの弱さで出す）
- 決まり手14（図鑑）: 押し出し・寄り切り・突き出し・吊り出し・吊り落とし・上手投げ・うっちゃり・はたき込み・突き倒し・押し倒し・寄り倒し・勇み足・腰砕け・同体
- 行司役の読み上げ: art/make-voice.mjs（VOICEVOX 青山龍星）
