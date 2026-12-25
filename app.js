{
const $ = id => document.getElementById(id);
const KEY = 'meechan.v1';
const SLOTS = [['morning', '朝', 5], ['day', '昼', 11], ['snack', 'おやつ', 15], ['evening', '夕方', 17], ['night', '夜', 20]];
const TOUCH = [['head', '頭をなでる'], ['face', '顔を触る'], ['belly', 'おなかを触る'], ['arm', '腕を触る'], ['leg', '足を触る']];
const BG = { morning: 'morning', day: 'day', snack: 'day', evening: 'evening', night: 'night' };
// 絵ごとの、別に動かせる部分
const RIG = {
  base: ['ear_l', 'ear_r', 'arm_l', 'arm_r'], snack: ['ear_l', 'ear_r'], head: ['ear_l', 'ear_r'], face: ['ear_l', 'ear_r'],
  belly: ['ear_l', 'ear_r'], snack_choco: ['ear_l', 'ear_r'], snack_matcha: ['ear_l', 'ear_r'], morning: ['ear_r'], day: ['ear_l'], limbs: ['ear_l'], night: []
};
const SLOT_POSE = { morning: 'morning', day: 'day', snack: 'snack', evening: 'base', night: 'night' };
const TOUCH_POSE = { head: 'head', face: 'face', belly: 'belly', arm: 'limbs', leg: 'limbs' };
// 絵ごとの腕の位置（元画像 1152×2048 の座標: x, y, 半径）
const L = [[160, 1280, 110], [200, 1130, 120], [270, 1010, 80]], R = [[1025, 1260, 110], [985, 1130, 120], [890, 1010, 80]];
const UP_R = [[1005, 820, 115], [950, 970, 110]], UP_L = [[290, 710, 105], [250, 930, 125]];
const FRONT = [[425, 1130, 105], [735, 1130, 105], [280, 1080, 90], [890, 1080, 90]];
const ARMS = { base: [...L, ...R], head: [...L, ...R], face: [...L, ...R], day: [...L, ...UP_R], limbs: [...L, ...UP_R],
  morning: [...UP_L, ...R], snack: FRONT, snack_choco: FRONT, snack_matcha: FRONT, belly: FRONT, night: [[365, 715, 110], [785, 715, 110], [280, 960, 125], [880, 960, 125]] };

const defaults = () => ({ name: '', call: '', lines: {}, anns: [
  { id: 'birthday', name: '誕生日', m: 0, d: 0 }, { id: 'christmas', name: 'クリスマス', m: 12, d: 25 }, { id: 'halloween', name: 'ハロウィン', m: 10, d: 31 }] });
const clean = o => {            // 保存データやバックアップを、使える形にそろえる
  const s = defaults(), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  if (!o || typeof o !== 'object') return s;
  s.name = str(o.name, 20); s.call = str(o.call, 20);
  if (Array.isArray(o.anns)) s.anns = o.anns.filter(a => a && a.id).slice(0, 50).map(a => ({ id: str(String(a.id), 40), name: str(a.name, 20), m: a.m | 0, d: a.d | 0 }));
  for (const k in o.lines || {}) if (Array.isArray(o.lines[k])) s.lines[k] = o.lines[k].filter(x => typeof x === 'string').slice(0, 200).map(x => x.slice(0, 80));
  return s;
};
let state = defaults(), canSave = true;
try { state = clean(JSON.parse(localStorage.getItem(KEY))); } catch { canSave = false; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { if (canSave) toast('このブラウザには保存できません'); canSave = false; } };

/* ---- セリフ ---- */
const base = c => DEFAULT_LINES[c] || (c.startsWith('ann:') ? DEFAULT_LINES['ann:*'] : []);
const linesOf = c => state.lines[c] || base(c);
const fill = (t, c = '') => t.replaceAll('{呼び方}', state.call || state.name || 'きみ').replaceAll('{名前}', state.name || state.call || 'きみ')
  .replaceAll('{記念日}', state.anns.find(a => 'ann:' + a.id === c)?.name || '記念日');
let last = '', hideT;
const say = (cond, hold = 10000) => {
  const all = linesOf(cond).filter(t => t.trim());
  if (!all.length) return;
  const pool = all.length > 1 ? all.filter(t => t !== last) : all;
  last = pool[Math.random() * pool.length | 0];
  $('say').textContent = fill(last, cond); $('bubble').classList.remove('off');
  clearTimeout(hideT); hideT = setTimeout(() => $('bubble').classList.add('off'), hold);
};

/* ---- 時間帯と記念日 ---- */
let trial = null, slot = '', pose = '', backT, busy = false;
const realSlot = (h = new Date().getHours()) => (SLOTS.findLast(s => h >= s[2]) || SLOTS[4])[0];
const nowSlot = () => trial?.slot || realSlot();
const todayAnn = () => { if (trial) return trial.ann || null; const n = new Date(); return state.anns.find(a => a.m === n.getMonth() + 1 && a.d === n.getDate())?.id || null; };
// 体、耳、腕を1枚のキャンバスにまとめて描く。次の絵の準備ができるまでは、前の絵を描き続ける
const PARTS = { arm_l: [196.6, 615.6, 1], arm_r: [531.3, 615.6, -1], ear_l: [142.5, 293.8, 1], ear_r: [578.1, 293.8, -1] };   // 回す中心と向き
const TINT = { morning: 'rgba(255,190,120,.06)', evening: 'rgba(190,95,35,.17)', night: 'rgba(48,22,24,.36)' };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const art = $('art'), cx = art.getContext('2d'), pics = {}, probe = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
const load = n => pics[n] ||= (async () => {
  const i = new Image(); i.src = `img/${n}.webp`; await i.decode();
  const b = self.createImageBitmap ? await createImageBitmap(i).catch(() => i) : i;
  if (!(n in PARTS)) { probe.clearRect(0, 0, 8, 8); probe.drawImage(b, 300, 800, 80, 80, 0, 0, 8, 8); if (probe.getImageData(4, 4, 1, 1).data[3] < 200) throw new Error('blank ' + n); }   // おなかが描けるかを確かめる
  return b;
})().catch(e => { delete pics[n]; throw e; });
let body = null, bits = null, drawn = '';
const setPose = async (p, again = 0) => { pose = p; if (!again) gaitVideo(null);
  try { const all = await Promise.all([p, ...Object.keys(PARTS)].map(load)); if (p !== pose) return;
    body = all[0]; bits = Object.fromEntries(Object.keys(PARTS).map((k, i) => [k, all[i + 1]])); drawn = p; draw(performance.now());
  } catch { if (again < 5) setTimeout(() => { if (p === pose && drawn !== p) setPose(p, again + 1); }, 400 * 2 ** again); } };
// 触ったときの弾み。[横の伸び, 縦の伸び, 傾き, 上下]
const REST = [1, 1, 0, 0];
const KICK = { head: [REST, [1.03, .955, 0, 0], [.99, 1.015, 0, 0], REST], face: [REST, [.98, 1.03, 0, -32], [1.02, .98, 0, 0], REST],
  belly: [REST, [1, 1, -2, 0], [1, 1, 2, 0], [1, 1, -1.6, 0], [1, 1, 1.2, 0], REST], arm: [REST, [1, 1, 1.6, 0], [1, 1, -1, 0], REST],
  leg: [REST, [1.03, .95, 0, 0], [.98, 1.02, 0, -64], [1.03, .96, 0, 0], REST] };
let kick = null;
const bounce = z => { if (!calm.matches) kick = { k: KICK[z], t: performance.now() }; };
const draw = now => { if (!body) return;
  const still = calm.matches, w = (1 - Math.cos(still ? 0 : now / (slot === 'night' ? 5400 : 3600) * 2 * Math.PI)) / 2;
  let q = REST;
  if (kick) { const f = Math.max(0, now - kick.t) / 520 * (kick.k.length - 1), i = Math.floor(f); if (i >= kick.k.length - 1) kick = null; else { const e = (1 - Math.cos((f - i) * Math.PI)) / 2; q = kick.k[i].map((v, n) => v + (kick.k[i + 1][n] - v) * e); } }
  let arm = -3 + 7 * w;
  if (gait && gait !== 'rest' && !still) { const s = Math.sin(now / (gait === 'walk' ? 900 : 1700) * 2 * Math.PI);
    if (gait === 'walk') { q = [q[0], q[1], q[2] + 2.4 * s, q[3] - Math.abs(s) * 20]; arm = 9 * s; } else { const d = (1 + s) / 2; q = [q[0] * (1 + .02 * d), q[1] * (1 - .05 * d), q[2], q[3]]; arm = -4 + 14 * (1 - d); } }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, 900, 1480);
  cx.translate(90 + 360, 100 + 1203 + q[3]); cx.rotate(q[2] * Math.PI / 180); cx.scale(q[0] * (1 + .006 * w), q[1] * (1 + .016 * w)); cx.translate(-360, -1203);   // 足もとを中心に動かす
  cx.drawImage(body, 0, 0, 720, 1280);
  for (const n in PARTS) if (RIG[drawn].includes(n)) { const [x, y, s] = PARTS[n], deg = still ? 0 : n[0] === 'e' ? -2 + 6 * w : arm * (gait === 'walk' && n === 'arm_r' ? -1 : 1);
    cx.save(); cx.translate(x, y); cx.rotate(deg * s * Math.PI / 180); cx.drawImage(bits[n], -x, -y, 720, 1280); cx.restore(); }
  if (TINT[slot]) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = TINT[slot]; cx.fillRect(0, 0, 900, 1480); }
};
const loop = now => { requestAnimationFrame(loop); if (!$('stage').matches('.dancing, .walking') && !document.querySelector('.tall[open]')) draw(now); };
requestAnimationFrame(loop);
let gait = null;                 // 運動中の動き（'walk' か 'train'）
const rest = () => { if (busy) return; setPose(gait ? 'base' : SLOT_POSE[slot]); if (gait && gait !== 'rest') gaitVideo(gait); };
// 歩く動画と運動する動画（gait と同じ名前）。再生できないときや、触られて別の絵を見せる間は、キャンバスの絵に戻す
let moving = null;
const grow = v => { const k = $('mee').offsetWidth / v.offsetWidth; if (!calm.matches) v.animate([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 350, easing: 'ease-out' }); };
const gaitVideo = name => { if (moving) { moving.pause(); moving.classList.remove('on'); } $('stage').classList.remove('walking');
  const v = moving = name && !calm.matches ? $(name) : null; if (!v) return;
  v.currentTime = 0;
  v.play().then(() => { if (moving !== v) return; v.classList.add('on'); $('stage').classList.add('walking'); grow(v); }).catch(() => {}); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && moving) moving.play().catch(() => gaitVideo(null)); });
const greet = () => { if (gait) return; const a = todayAnn(); if (a && Math.random() < .7) { say('ann:' + a); pop('♪', 6, .5, .1); } else say(slot); };
const tick = () => {
  const n = new Date();
  $('time').textContent = `${n.getHours()}:${String(n.getMinutes()).padStart(2, '0')}`;
  $('date').textContent = `${n.getMonth() + 1}月${n.getDate()}日（${'日月火水木金土'[n.getDay()]}）`;
  const s = nowSlot();
  if (s !== slot) { slot = s; $('stage').dataset.slot = s; $('bg').src = `img/bg_${BG[s]}.webp`; clearTimeout(backT); rest(); if (!busy) greet(); }
};

/* ---- 動き ---- */
const pop = (ch, n, x = .5, y = .3) => { if (calm.matches) return;
  for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.textContent = ch; e.style.left = x * 100 + (Math.random() - .5) * 34 + '%'; e.style.top = y * 100 + (Math.random() - .5) * 10 + '%'; $('fx').append(e);
    e.animate([{ opacity: 0, transform: 'translateY(0) scale(.6)' }, { opacity: 1, offset: .2 }, { opacity: 0, transform: `translate(${(Math.random() - .5) * 60}px,-110px) scale(1.2)` }], { duration: 1500 + Math.random() * 900, delay: i * 110, fill: 'both' }).onfinish = () => e.remove(); } };
const react = (zone, x, y) => {
  clearTimeout(backT); setPose(TOUCH_POSE[zone]); bounce(zone); say(zone);
  if (zone === 'head') pop('♥', 3, x, y);
  backT = setTimeout(rest, 4500);
};
// 1回だけ流す動画。終わったら next を呼ぶ。再生できなければ fail の絵を見せる
const once = (id, cond, fx, next, fail, begin) => {
  if (busy) return; busy = true; clearTimeout(backT); clearTimeout(guard);
  const v = $(id); v.currentTime = 0; let ok = false;
  const end = () => { if (!busy || v.onended !== end) return; v.onended = v.onerror = null; busy = false; clearTimeout(guard); v.pause(); v.classList.remove('on'); $('stage').classList.remove('dancing'); strokes = [];
    if (!ok && fail) { setPose(fail); backT = setTimeout(rest, 3000); setTimeout(() => next?.(), 3000); } else { rest(); next?.(); } };
  v.onended = v.onerror = end; guard = setTimeout(end, 6000);
  if (cond) say(cond); if (fx) pop(...fx);
  v.play().then(() => { if (!busy || v.onended !== end) return; ok = true; v.classList.add('on'); $('stage').classList.add('dancing'); grow(v); begin?.(v); }).catch(end);
};
const dance = (cond = 'dance') => once('dance', cond, ['♪', 8, .5, .1]);
const joy = (cond, next) => once('joy', cond, ['♥', 10, .5, .3], next, 'belly');
let guard, strokes = [], armTaps = [];

/* ---- ポスポス。手が頭に当たるのに合わせて、文字、音、振動を出す ---- */
let audio = null;
// 「ぽよん」と軽くはずむ音。NYO は音の高さの動き [秒, 高さHz]。少し下がってから、ぷにっと上がって戻る
const NYO = [[0, 400], [.05, 330], [.13, 620], [.19, 490], [.26, 550]];
const nyo = (ctx, t, k = 1) => {
  const end = NYO.at(-1)[0], a = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(.2, t + .016); a.gain.linearRampToValueAtTime(.13, t + .05); a.gain.linearRampToValueAtTime(.32, t + .11); a.gain.setTargetAtTime(0, t + .13, .04);   // 出だしを弱くして、軽くする
  [[1, 1], [2, .08]].forEach(([m, g]) => { const o = ctx.createOscillator(), v = ctx.createGain(); v.gain.value = g;
    NYO.forEach(([s, h], i) => i ? o.frequency.exponentialRampToValueAtTime(h * k * m, t + s) : o.frequency.setValueAtTime(h * k * m, t));
    o.connect(v).connect(f); o.start(t); o.stop(t + end + .16); });
  f.connect(a).connect(ctx.destination); };
const thump = (i = 0) => {       // 画面に一度も触れていないと、ブラウザの決まりで鳴らせない
  if (!navigator.userActivation?.hasBeenActive) return;
  try { navigator.vibrate?.(35); audio ||= new AudioContext(); audio.resume(); nyo(audio, audio.currentTime, [1, 1.12, .95][i % 3]); } catch {} };
const POSU = [.54, 1, 1.42, 1.83, 2.25, 2.67];       // 動画の中で、手が頭に当たる時刻（秒）。動画を差し替えたら、ここも直す
const pat = i => { thump(i);
  const e = el('i', { className: 'posu', textContent: 'ポスッ' }); e.style.left = [54, 12, 60, 18, 52, 14][i % 6] + '%'; e.style.top = [15, 19, 21, 14, 18, 22][i % 6] + '%'; $('fx').append(e);
  e.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.12)', offset: .18 }, { opacity: 1, transform: 'scale(1)', offset: .55 }, { opacity: 0, transform: 'translateY(-16px)' }], { duration: 750 }).onfinish = () => e.remove();
  if (!calm.matches) $('stage').animate([{ transform: 'none' }, { transform: 'scale(1.03) translateY(9px)', offset: .3 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };
const posu = (cond = 'posu') => {
  if (busy) return; armTaps = []; $('bubble').classList.add('off');
  once('posu', null, null, () => { setPose('belly'); clearTimeout(backT); backT = setTimeout(rest, 4500); say(cond); pop('♥', 6, .5, .3); }, 'head',
    v => { let i = 0; const f = () => { if (v.onended === null || i >= POSU.length) return; if (v.currentTime >= POSU[i]) pat(i++); requestAnimationFrame(f); }; f(); }); };   // 再生の進み具合を見て、文字と音を合わせる
const armed = (x, y, px, py) => {        // 腕を触った回数。3秒以内に続けて3回でポスポス
  const t = Date.now(); if (armTaps.length && t - armTaps.at(-1).t > 3000) armTaps = [];
  armTaps.push({ t, px, py }); if (armTaps.length >= 3) posu(); else react('arm', x, y); };
// 1回触ると腕の位置が変わるので、続けて同じ所を触ったときも腕とみなす
const sameArm = (px, py) => { const a = armTaps.at(-1); return a && Date.now() - a.t < 3000 && Math.hypot(px - a.px, py - a.py) < $('mee').offsetWidth * .16; };
// 朝、その日初めて開いたとき。運動中や、ほかの画面を開いているときは出さない
const MORNING = 'meechan.posu.v1';
const morning = () => { if (realSlot() !== 'morning' || busy || gait || document.hidden || document.querySelector('dialog[open]')) return;
  const n = new Date(), d = `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`; try { if (localStorage.getItem(MORNING) === d) return; localStorage.setItem(MORNING, d); } catch { return; }
  posu('posu:morning'); };

/* ---- 触る ---- */
const zoneAt = (cx, cy) => {
  const r = $('mee').getBoundingClientRect(), x = (cx - r.left) / r.width * 1152, y = (cy - r.top) / r.height * 2048;
  if (x < 0 || x > 1152 || y < 110 || y > 1960) return null;
  if (ARMS[drawn || 'base'].some(([a, b, q]) => Math.hypot(x - a, y - b) < q)) return 'arm';
  if (((x - 577) / 290) ** 2 + ((y - 680) / 230) ** 2 < 1) return 'face';
  if (y < 900) return ((x - 577) / 575) ** 2 + ((y - 560) / 440) ** 2 < 1 ? 'head' : null;
  if (x < 215 || x > 960) return null;
  return y > 1500 ? 'leg' : 'belly';
};
const stroked = (x, y) => {      // 頭をなでた回数。3秒以内に続けて3回で踊る
  const t = Date.now(); strokes = strokes.filter(s => t - s < 3000 * 2); 
  if (strokes.length && t - strokes.at(-1) > 3000) strokes = [];
  strokes.push(t);
  if (strokes.length >= 3) { strokes = []; dance(); } else react('head', x, y);
};
let g = null;
const rel = e => { const r = $('stage').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
$('mee').addEventListener('pointerdown', e => { if (busy || g) return; const z = sameArm(e.clientX, e.clientY) ? 'arm' : zoneAt(e.clientX, e.clientY); if (!z) return;
  g = { id: e.pointerId, z, x: e.clientX, dir: 0, n: 0 }; try { $('mee').setPointerCapture(e.pointerId); } catch {} });
$('mee').addEventListener('pointermove', e => { if (!g || g.id !== e.pointerId || g.z !== 'head' || busy) return;
  const dx = e.clientX - g.x, dir = Math.sign(dx);
  if (dir === g.dir) { g.x = e.clientX; return; }              // 同じ向きに動いている間は1回
  if (Math.abs(dx) > 28) { g.dir = dir; g.x = e.clientX; g.n++; stroked(...rel(e)); } });
$('mee').addEventListener('pointerup', e => { if (!g || g.id !== e.pointerId) return; const { z, n } = g; g = null; if (busy || n) return;
  if (z === 'arm') { strokes = []; return armed(...rel(e), e.clientX, e.clientY); } armTaps = [];
  if (z === 'head') stroked(...rel(e)); else { strokes = []; react(z, ...rel(e)); } });
$('mee').addEventListener('pointercancel', () => { g = null; });
$('stage').addEventListener('contextmenu', e => e.preventDefault());
$('bubble').onclick = () => { if (!busy) greet(); };

/* ---- お知らせ ---- */
let undo, toastT;
const toast = (msg, back) => { const t = $('toast'); undo = back; t.firstElementChild.textContent = msg; t.lastElementChild.hidden = !back; t.classList.add('on');
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(t);
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), back ? 7000 : 2600); };
$('toast').lastElementChild.onclick = () => { undo?.(); $('toast').classList.remove('on'); };
const undoable = (msg, change, redraw) => { const old = JSON.stringify(state); change(); save(); redraw(); toast(msg, () => { state = JSON.parse(old); save(); redraw(); }); };

/* ---- セリフの編集 ---- */
const conds = () => [['時間帯', SLOTS.map(([k, n], i) => [k, `${n}（${SLOTS[i][2]}時〜${i === 4 ? '翌5' : SLOTS[i + 1][2]}時）`])], ['触ったとき', TOUCH], ['特別なとき', [['dance', '踊るとき（頭を3回なでる）'], ['posu', 'ポスポス（腕を3回触る）'], ['posu:morning', '朝のポスポス'], ...state.anns.map(a => ['ann:' + a.id, a.name || '名前のない記念日'])]], ['運動のとき', ACT_LINES], ['おやつをあげたとき', FEED_LINES], ['日記への一言', DIARY_WORDS.map(([k, n]) => [k, n])]];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const own = c => state.lines[c] ||= [...base(c)];
const drawCond = () => { const v = $('cond').value; $('cond').replaceChildren(...conds().map(([g, o]) => { const x = el('optgroup', { label: g }); x.append(...o.map(([k, n]) => new Option(n, k))); return x; })); $('cond').value = v; if (!$('cond').value) $('cond').value = 'morning'; };
const drawLines = () => { const c = $('cond').value;
  $('list').replaceChildren(...linesOf(c).map((t, i) => { const a = el('textarea', { rows: 1, maxLength: 80, value: t, id: 'line' + i, ariaLabel: `セリフ${i + 1}` });
    a.oninput = () => { own(c)[i] = a.value; save(); };
    return el('li', {}, a, el('button', { textContent: '削除', ariaLabel: `セリフ${i + 1}を削除`, onclick: () => undoable('セリフを削除しました', () => own(c).splice(i, 1), drawLines) })); }));
  if (!linesOf(c).length) $('list').append(el('li', { textContent: 'この場面のセリフはまだありません。', className: 'help' }));
  $('resetLines').hidden = !state.lines[c]; };
$('cond').onchange = drawLines;
$('newLine').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && (e.ctrlKey || e.metaKey)) $('addForm').requestSubmit(); };
$('addForm').onsubmit = e => { e.preventDefault(); const t = $('newLine').value.trim(); if (!t) return $('newLine').focus(); own($('cond').value).push(t); save(); $('newLine').value = ''; drawLines(); toast('セリフを追加しました'); };
$('insCall').onclick = () => { const a = $('newLine'); a.setRangeText('{呼び方}', a.selectionStart, a.selectionEnd, 'end'); a.focus(); };
$('resetLines').onclick = () => undoable('最初のセリフに戻しました', () => { delete state.lines[$('cond').value]; }, drawLines);
$('openLines').onclick = () => { $('setDlg').close(); drawCond(); $('cond').value = slot; drawLines(); $('linesDlg').showModal(); };

/* ---- 設定 ---- */
const nums = (n, unit) => [new Option('–', 0), ...Array.from({ length: n }, (_, i) => new Option(i + 1 + unit, i + 1))];
const drawSet = () => {
  $('userName').value = state.name; $('callName').value = state.call;
  $('anns').replaceChildren(...state.anns.map((a, i) => { const n = el('input', { value: a.name, maxLength: 20, id: 'an' + i, placeholder: '記念日の名前', ariaLabel: '記念日の名前' }), m = el('select', { id: 'am' + i, ariaLabel: a.name + 'の月' }, ...nums(12, '月')), d = el('select', { id: 'ad' + i, ariaLabel: a.name + 'の日' }, ...nums(31, '日'));
    m.value = a.m; d.value = a.d;
    n.onchange = m.onchange = d.onchange = () => { Object.assign(a, { name: n.value.trim(), m: +m.value, d: +d.value }); save(); drawTry(); };
    return el('li', {}, n, m, d, el('button', { className: 'del', textContent: '削除', ariaLabel: a.name + 'を削除', onclick: () => undoable('記念日を削除しました', () => { state.anns.splice(i, 1); }, drawSet) })); }));
  drawTry();
};
const drawTry = () => $('tryBtns').replaceChildren(...[[null, '今の時間'], ...SLOTS.map(([k, n]) => [{ slot: k }, n]), ...state.anns.filter(a => a.name).map(a => [{ ann: a.id }, a.name]), ['dance', '踊り'], ['posu', 'ポスポス']].map(([t, n]) =>
  el('button', { textContent: n, ariaPressed: String(JSON.stringify(t) === JSON.stringify(trial)), onclick: () => { $('setDlg').close(); if (t === 'dance') return dance(); if (t === 'posu') return posu(); trial = t; slot = ''; tick(); if (t?.ann) { say('ann:' + t.ann); pop('♪', 6, .5, .1); } } })));
for (const [id, k] of [['userName', 'name'], ['callName', 'call']]) $(id).oninput = e => { state[k] = e.target.value.trim(); save(); };
$('addAnn').onclick = () => { state.anns.push({ id: 'a' + Date.now().toString(36), name: '', m: 0, d: 0 }); save(); drawSet(); $('an' + (state.anns.length - 1)).focus(); };
$('openSet').onclick = () => { drawSet(); $('setDlg').showModal(); };
for (const d of document.querySelectorAll('dialog')) { if (!d.querySelector('.close')) continue; d.querySelector('.close').onclick = () => d.close(); if (d.id === 'compDlg') continue; d.onclick = e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) d.close(); }; d.onclose = () => { $('toast').classList.remove('on'); }; }

/* ---- 日記から使うもの ---- */
const figure = async p => {      // 写真に重ねる、止まった姿の絵
  const all = await Promise.all([p, ...RIG[p]].map(load)), c = Object.assign(document.createElement('canvas'), { width: 720, height: 1280 }), k = c.getContext('2d');
  for (const b of all) k.drawImage(b, 0, 0, 720, 1280); return c; };
window.Mee = { $, el, toast, say, pop, bounce, dance: c => dance(c), joy, rest, isBusy: () => busy, slot: () => slot,
  hold: (p, ms) => { clearTimeout(backT); setPose(p); if (ms) backT = setTimeout(rest, ms); }, setGait: g => { gait = g; clearTimeout(backT); rest(); }, fill, linesOf, figure, getState: () => state, setState: o => { state = clean(o); save(); if ($('setDlg').open) drawSet(); } };

/* ---- はじまり ---- */
try { navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); } catch {}
tick(); setInterval(tick, 5000);
setInterval(() => { if (!busy && !document.hidden && !document.querySelector('dialog[open]') && $('bubble').classList.contains('off')) greet(); }, 40000);
setInterval(() => { if (slot === 'night' && !busy && !gait && !document.hidden) pop('z', 2, .68, .2); }, 4500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); morning(); if (!busy) greet(); } });
addEventListener('load', () => { for (const p of Object.keys(RIG)) load(p).catch(() => {}); setTimeout(morning, 900); });
}
