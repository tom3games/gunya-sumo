// 日本語・英語・韓国語。画面の文は data-i（本文）・data-ia（aria-label）で鍵を引く
export const LANGS = ['ja', 'en', 'ko']
const D = {
  title: { ja: 'Wobbly Sumo｜ぐにゃぐにゃ相撲', en: 'Wobbly Sumo', ko: 'Wobbly Sumo' },
  loading: { ja: '土俵をはき清め中', en: 'Sweeping the ring', ko: '씨름판을 쓰는 중' },
  kicker: { ja: 'ぐにゃぐにゃ相撲', en: 'FLOPPY RAGDOLL SUMO', ko: '흐물흐물 스모' },
  tagline: { ja: '指1本かボタンで、押す・抱きつく・吊る・投げる', en: 'One finger or buttons: push, hug, lift, throw', ko: '손가락 하나나 버튼으로 밀고 안고 들고 던지기' },
  start: { ja: 'はじめる', en: 'Start', ko: '시작' },
  how: { ja: '遊び方', en: 'How to play', ko: '게임 방법' },
  book: { ja: '決まり手図鑑', en: 'Winning moves', ko: '기술 도감' },
  sound: { ja: '音', en: 'Sound', ko: '소리' },
  lang: { ja: '言語', en: 'Language', ko: '언어' },
  close: { ja: '閉じる', en: 'Close', ko: '닫기' },
  quit: { ja: 'やめる', en: 'Quit', ko: '그만두기' },
  rival: { ja: '相手', en: 'Rival', ko: '상대' },
  easy: { ja: '豆腐山', en: 'Tofuyama', ko: '두부산' },
  normal: { ja: '蒟蒻海', en: 'Konnyakuumi', ko: '곤약해' },
  hard: { ja: '軟骨錦', en: 'Nankotsunishiki', ko: '연골금' },
  easyS: { ja: 'やさしい', en: 'Easy', ko: '쉬움' },
  normalS: { ja: 'ふつう', en: 'Normal', ko: '보통' },
  hardS: { ja: 'つよい', en: 'Hard', ko: '강함' },
  you: { ja: 'あなた', en: 'You', ko: '나' },
  next: { ja: '次へ', en: 'Next', ko: '다음' },
  go: { ja: '土俵へ', en: 'To the ring', ko: '씨름판으로' },
  h1a: { ja: '<b>払う</b>　その向きに体重をかけて押す', en: '<b>Swipe</b> to throw your weight that way', ko: '<b>밀기</b> 그 방향으로 체중을 실어 밀어요' },
  h1b: { ja: '<b>タップ</b>　張り手。リズムよく。連打は弱い', en: '<b>Tap</b> to slap. Keep a rhythm. Mashing is weak', ko: '<b>탭</b> 손바닥 치기. 리듬 있게. 연타는 약해요' },
  h2a: { ja: '<b>長押し</b>　両手で抱きつく。離すと放す', en: '<b>Hold</b> to hug with both arms. Let go to release', ko: '<b>길게 누르기</b> 두 팔로 껴안기. 떼면 놓아요' },
  h2b: { ja: '抱いたまま <b>上</b>で吊る・<b>横</b>で投げる・<b>下</b>でうっちゃり', en: 'While hugging: <b>up</b> lifts, <b>sideways</b> throws, <b>down</b> twists at the edge', ko: '안은 채 <b>위</b> 들기 · <b>옆</b> 던지기 · <b>아래</b> 뒤집기' },
  hb1: { ja: '下の<b>ボタン</b>でも同じ技。今押せる物だけ濃く光る', en: 'The <b>buttons</b> do the same moves. Only usable ones are bright', ko: '아래 <b>버튼</b>으로도 같은 기술. 쓸 수 있는 것만 진해요' },
  hb2: { ja: '<b>吊り・投げ・うっちゃり</b>は1回押すだけ。抱きつくところからやる', en: '<b>Lift, Throw, Twist</b>: one press. It hugs first by itself', ko: '<b>들기·던지기·뒤집기</b>는 한 번만 누르면 안는 것부터 해요' },
  h3a: { ja: '<b>台から落ちる</b>か、足の裏以外が土につくと負け。片足が出ただけでは負けない', en: 'Lose if you <b>fall off the square</b> or anything but your soles touches the clay. One foot over the edge is fine', ko: '<b>무대에서 떨어지거나</b> 발바닥 말고 몸이 땅에 닿으면 패배. 한 발만 나가면 괜찮아요' },
  h3b: { ja: '台の縁でも抱きついていれば、ぶら下がって粘れる。握力が切れるまで', en: 'At the edge, keep hugging and you dangle on. Until your grip gives out', ko: '가장자리에서도 안고 있으면 매달려 버텨요. 악력이 다할 때까지' },
  bPush: { ja: '押す', en: 'Push', ko: '밀기' },
  bSlap: { ja: '張り手', en: 'Slap', ko: '손바닥' },
  bHold: { ja: '抱く', en: 'Hug', ko: '안기' },
  bTsuri: { ja: '吊り', en: 'Lift', ko: '들기' },
  bNage: { ja: '投げ', en: 'Throw', ko: '던지기' },
  bUtchari: { ja: 'うっちゃり', en: 'Twist', ko: '뒤집기' },
  win: { ja: '勝ち', en: 'WIN', ko: '승리' },
  lose: { ja: '負け', en: 'LOSE', ko: '패배' },
  again: { ja: 'もう一番', en: 'One more bout', ko: '한 판 더' },
  newk: { ja: 'はじめて', en: 'NEW', ko: '처음' },
  got: { ja: (n, m) => `図鑑 ${n}/${m}`, en: (n, m) => `Moves ${n}/${m}`, ko: (n, m) => `도감 ${n}/${m}` },
  hakkeyoi: { ja: 'はっけよい', en: 'Hakkeyoi', ko: '핫케요이' },
  nokotta: { ja: 'のこった', en: 'Nokotta!', ko: '노콧타!' },
  doutaiT: { ja: '同体、取り直し', en: 'Dead heat. Rematch', ko: '동체, 다시' },
  unknown: { ja: '？？？', en: '???', ko: '???' },
  cred: { ja: '声 VOICEVOX:青山龍星', en: 'Voice VOICEVOX: Aoyama Ryusei', ko: '목소리 VOICEVOX: Aoyama Ryusei' },
  shareWin: { ja: (k, c) => `${c}に${k}で勝った！ ぐにゃぐにゃの体で相撲をとる。`, en: (k, c) => `Beat ${c} by ${k}! Floppy ragdoll sumo.`, ko: (k, c) => `${c}에게 ${k}(으)로 이겼어요! 흐물흐물 스모.` },
  shareLose: { ja: (k, c) => `${c}に${k}で負けた… ぐにゃぐにゃの体で相撲をとる。`, en: (k, c) => `Lost to ${c} by ${k}... Floppy ragdoll sumo.`, ko: (k, c) => `${c}에게 ${k}(으)로 졌어요... 흐물흐물 스모.` },
  tag: { ja: '#WobblySumo', en: '#WobblySumo', ko: '#WobblySumo' },
  // 決まり手
  k_oshidashi: { ja: '押し出し', en: 'Oshidashi', ko: '밀어내기' },
  k_yorikiri: { ja: '寄り切り', en: 'Yorikiri', ko: '요리키리' },
  k_tsukidashi: { ja: '突き出し', en: 'Tsukidashi', ko: '쓰키다시' },
  k_tsuridashi: { ja: '吊り出し', en: 'Tsuridashi', ko: '들어내기' },
  k_tsuriotoshi: { ja: '吊り落とし', en: 'Tsuriotoshi', ko: '들어 떨어뜨리기' },
  k_uwatenage: { ja: '上手投げ', en: 'Uwatenage', ko: '우와테나게' },
  k_utchari: { ja: 'うっちゃり', en: 'Utchari', ko: '웃차리' },
  k_hatakikomi: { ja: 'はたき込み', en: 'Hatakikomi', ko: '하타키코미' },
  k_tsukitaoshi: { ja: '突き倒し', en: 'Tsukitaoshi', ko: '쓰키타오시' },
  k_oshitaoshi: { ja: '押し倒し', en: 'Oshitaoshi', ko: '오시타오시' },
  k_yoritaoshi: { ja: '寄り倒し', en: 'Yoritaoshi', ko: '요리타오시' },
  k_isamiashi: { ja: '勇み足', en: 'Isamiashi', ko: '이사미아시' },
  k_koshikudake: { ja: '腰砕け', en: 'Koshikudake', ko: '고시쿠다케' },
  k_doutai: { ja: '同体', en: 'Dead heat', ko: '동체' },
  d_oshidashi: { ja: '押して台から落とす', en: 'pushed off the stage', ko: '밀어서 무대 밖으로' },
  d_yorikiri: { ja: '抱いて寄って台から落とす', en: 'hugged and walked off', ko: '안고 밀어서 무대 밖으로' },
  d_tsukidashi: { ja: '張り手で台から落とす', en: 'slapped off the stage', ko: '손바닥으로 무대 밖으로' },
  d_tsuridashi: { ja: '吊って運んで台から落とす', en: 'lifted and carried off', ko: '들어서 무대 밖으로' },
  d_tsuriotoshi: { ja: '吊って落とす', en: 'lifted and dropped', ko: '들어서 떨어뜨림' },
  d_uwatenage: { ja: '抱いて横へ投げる', en: 'thrown sideways', ko: '안고 옆으로 던짐' },
  d_utchari: { ja: '台の縁で反って落とす', en: 'twisted off at the edge', ko: '가장자리에서 젖혀 떨어뜨림' },
  d_hatakikomi: { ja: '前へ来たところを引く', en: 'pulled down as they charged', ko: '달려들 때 당겨서' },
  d_tsukitaoshi: { ja: '張り手で倒す', en: 'slapped down', ko: '손바닥으로 넘어뜨림' },
  d_oshitaoshi: { ja: '押して倒す', en: 'pushed down', ko: '밀어서 넘어뜨림' },
  d_yoritaoshi: { ja: '抱いて寄って倒す', en: 'hugged down', ko: '안고 넘어뜨림' },
  d_isamiashi: { ja: '攻めて自分から落ちる', en: 'fell off while attacking', ko: '공격하다 스스로 떨어짐' },
  d_koshikudake: { ja: 'ひとりでに崩れる', en: 'collapsed on their own', ko: '혼자 무너짐' },
  d_doutai: { ja: '2人同時に落ちる', en: 'both fall at once', ko: '둘이 동시에' },
}
const q = new URLSearchParams(location.search).get('lang')
const nav = (navigator.language || 'en').toLowerCase()
let saved = null; try { saved = localStorage.getItem('gs_lang') } catch (e) {}
export let lang = LANGS.includes(q) ? q : LANGS.includes(saved) ? saved : nav.startsWith('ja') ? 'ja' : nav.startsWith('ko') ? 'ko' : 'en'
export const t = (k, ...a) => { const v = D[k] && D[k][lang]; return typeof v === 'function' ? v(...a) : v ?? k }
export function setLang(l) { lang = l; try { localStorage.setItem('gs_lang', l) } catch (e) {} apply() }
const fns = []
export const onLang = f => fns.push(f)
export function apply() {
  document.documentElement.lang = lang
  document.title = t('title')
  for (const el of document.querySelectorAll('[data-i]')) el.innerHTML = t(el.dataset.i)
  for (const el of document.querySelectorAll('[data-ia]')) el.setAttribute('aria-label', t(el.dataset.ia))
  const lb = document.getElementById('langName'); if (lb) lb.textContent = { ja: 'JA', en: 'EN', ko: '한국' }[lang]
  for (const b of document.querySelectorAll('#langMenu [data-l]')) b.setAttribute('aria-checked', String(b.dataset.l === lang))
  for (const f of fns) f()
}
