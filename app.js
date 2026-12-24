{
const $ = id => document.getElementById(id);
const KEY = 'meechan.v1';
const SLOTS = [['morning', '朝', 5], ['day', '昼', 11], ['snack', 'おやつ', 15], ['evening', '夕方', 17], ['night', '夜', 20]];
const TOUCH = [['head', '頭をなでる'], ['face', '顔を触る'], ['belly', 'おなかを触る'], ['arm', '腕を触る'], ['leg', '足を触る']];
const BG = { morning: 'morning', day: 'day', snack: 'day', evening: 'evening', night: 'night' };
// 絵ごとの、別に動かせる部分
const RIG = {
  base: ['ear_l', 'ear_r', 'arm_l', 'arm_r'], snack: ['ear_l', 'ear_r'], head: ['ear_l', 'ear_r'], face: ['ear_l', 'ear_r'],
  belly: ['ear_l', 'ear_r'], morning: ['ear_r'], day: ['ear_l'], limbs: ['ear_l'], night: []
};
const SLOT_POSE = { morning: 'morning', day: 'day', snack: 'snack', evening: 'base', night: 'night' };
const TOUCH_POSE = { head: 'head', face: 'face', belly: 'belly', arm: 'limbs', leg: 'limbs' };
// 絵ごとの腕の位置（元画像 1152×2048 の座標: x, y, 半径）
const L = [[160, 1280, 110], [200, 1130, 120], [270, 1010, 80]], R = [[1025, 1260, 110], [985, 1130, 120], [890, 1010, 80]];
const UP_R = [[1005, 820, 115], [950, 970, 110]], UP_L = [[290, 710, 105], [250, 930, 125]];
const FRONT = [[425, 1130, 105], [735, 1130, 105], [280, 1080, 90], [890, 1080, 90]];
const ARMS = { base: [...L, ...R], head: [...L, ...R], face: [...L, ...R], day: [...L, ...UP_R], limbs: [...L, ...UP_R],
  morning: [...UP_L, ...R], snack: FRONT, belly: FRONT, night: [[365, 715, 110], [785, 715, 110], [280, 960, 125], [880, 960, 125]] };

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
// 絵は読み込みが終わってから canvas に描く。それまでは前の絵を残すので、メェちゃんが消えない
const TINT = { morning: 'brightness(.98) sepia(.08)', evening: 'brightness(.93) sepia(.22) saturate(1.2)', night: 'brightness(.72) sepia(.28) saturate(1.1)' };
const PARTS = ['ear_l', 'ear_r', 'arm_l', 'arm_r'], pics = {};
const load = n => pics[n] ||= new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete pics[n]; ng(new Error(n)); }; i.src = `img/${n}.webp`; });
const paint = (id, img) => { const c = $(id).getContext('2d'); c.clearRect(0, 0, 720, 1280); c.filter = TINT[slot] || 'none'; c.drawImage(img, 0, 0, 720, 1280); };
let shown = '';                  // 今、画面に描かれている絵と時間帯
const setPose = async p => { pose = p; const want = p + slot; if (want === shown) return;
  try { const all = await Promise.all([p, ...PARTS].map(load)); if (want !== pose + slot || want === shown) return;
    if (!shown.endsWith(slot) || !shown) PARTS.forEach((q, i) => paint(q, all[i + 1]));
    paint('body', all[0]); shown = want; $('mee').dataset.pose = p;
    for (const q of PARTS) $(q).style.visibility = RIG[p].includes(q) ? 'visible' : 'hidden';
  } catch { setTimeout(() => { if (want === pose + slot) setPose(p); }, 3000); } };
const rest = () => { if (!busy) setPose(SLOT_POSE[slot]); };
const greet = () => { const a = todayAnn(); if (a && Math.random() < .7) { say('ann:' + a); pop('♪', 6, .5, .1); } else say(slot); };
const tick = () => {
  const n = new Date();
  $('time').textContent = `${n.getHours()}:${String(n.getMinutes()).padStart(2, '0')}`;
  $('date').textContent = `${n.getMonth() + 1}月${n.getDate()}日（${'日月火水木金土'[n.getDay()]}）`;
  const s = nowSlot();
  if (s !== slot) { slot = s; $('stage').dataset.slot = s; $('bg').src = `img/bg_${BG[s]}.webp`; clearTimeout(backT); rest(); if (!busy) greet(); }
};

/* ---- 動き ---- */
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const bounce = kind => { if (calm.matches) return;
  const k = { head: [{}, { transform: 'scale(1.03,.955)' }, { transform: 'scale(.99,1.015)' }, {}],
    face: [{}, { transform: 'translateY(-2.5%) scale(.98,1.03)' }, { transform: 'scale(1.02,.98)' }, {}],
    belly: [{}, { transform: 'rotate(-2deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(-1.6deg)' }, { transform: 'rotate(1.2deg)' }, {}],
    arm: [{}, { transform: 'rotate(1.6deg)' }, { transform: 'rotate(-1deg)' }, {}],
    leg: [{}, { transform: 'scale(1.03,.95)' }, { transform: 'translateY(-5%) scale(.98,1.02)' }, { transform: 'scale(1.03,.96)' }, {}] }[kind];
  $('squash').animate(k, { duration: 520, easing: 'ease-in-out' }); };
const pop = (ch, n, x = .5, y = .3) => { if (calm.matches) return;
  for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.textContent = ch; e.style.left = x * 100 + (Math.random() - .5) * 34 + '%'; e.style.top = y * 100 + (Math.random() - .5) * 10 + '%'; $('fx').append(e);
    e.animate([{ opacity: 0, transform: 'translateY(0) scale(.6)' }, { opacity: 1, offset: .2 }, { opacity: 0, transform: `translate(${(Math.random() - .5) * 60}px,-110px) scale(1.2)` }], { duration: 1500 + Math.random() * 900, delay: i * 110, fill: 'both' }).onfinish = () => e.remove(); } };
const react = (zone, x, y) => {
  clearTimeout(backT); setPose(TOUCH_POSE[zone]); bounce(zone); say(zone);
  if (zone === 'head') pop('♥', 3, x, y);
  backT = setTimeout(rest, 4500);
};
const dance = () => {
  if (busy) return; busy = true; clearTimeout(backT); clearTimeout(guard);
  const v = $('dance'); v.currentTime = 0;
  const end = () => { if (!busy) return; busy = false; clearTimeout(guard); v.pause(); $('stage').classList.remove('dancing'); rest(); strokes = []; };
  v.onended = end; v.onerror = end; guard = setTimeout(end, 6000);
  say('dance');
  v.play().then(() => { if (!busy) return; $('stage').classList.add('dancing'); pop('♪', 8, .5, .1);
    const k = $('mee').offsetWidth / v.offsetWidth; if (!calm.matches) v.animate([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 350, easing: 'ease-out' }); }).catch(end);
};
let guard, strokes = [];

/* ---- 触る ---- */
const zoneAt = (cx, cy) => {
  const r = $('mee').getBoundingClientRect(), x = (cx - r.left) / r.width * 1152, y = (cy - r.top) / r.height * 2048;
  if (x < 0 || x > 1152 || y < 110 || y > 1960) return null;
  if (ARMS[pose].some(([a, b, q]) => Math.hypot(x - a, y - b) < q)) return 'arm';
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
$('mee').addEventListener('pointerdown', e => { if (busy || g) return; const z = zoneAt(e.clientX, e.clientY); if (!z) return;
  g = { id: e.pointerId, z, x: e.clientX, dir: 0, n: 0 }; try { $('mee').setPointerCapture(e.pointerId); } catch {} });
$('mee').addEventListener('pointermove', e => { if (!g || g.id !== e.pointerId || g.z !== 'head' || busy) return;
  const dx = e.clientX - g.x, dir = Math.sign(dx);
  if (dir === g.dir) { g.x = e.clientX; return; }              // 同じ向きに動いている間は1回
  if (Math.abs(dx) > 28) { g.dir = dir; g.x = e.clientX; g.n++; stroked(...rel(e)); } });
$('mee').addEventListener('pointerup', e => { if (!g || g.id !== e.pointerId) return; const { z, n } = g; g = null; if (busy || n) return;
  if (z === 'head') stroked(...rel(e)); else { strokes = []; react(z, ...rel(e)); } });
$('mee').addEventListener('pointercancel', () => { g = null; });
$('stage').addEventListener('contextmenu', e => e.preventDefault());
$('bubble').onclick = () => { if (!busy) greet(); };

/* ---- お知らせ ---- */
let undo, toastT;
const toast = (msg, back) => { const t = $('toast'); undo = back; t.firstElementChild.textContent = msg; t.lastElementChild.hidden = !back; t.classList.add('on');
  (document.querySelector('dialog[open]') || document.body).append(t);
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), back ? 7000 : 2600); };
$('toast').lastElementChild.onclick = () => { undo?.(); $('toast').classList.remove('on'); };
const undoable = (msg, change, redraw) => { const old = JSON.stringify(state); change(); save(); redraw(); toast(msg, () => { state = JSON.parse(old); save(); redraw(); }); };

/* ---- セリフの編集 ---- */
const conds = () => [['時間帯', SLOTS.map(([k, n], i) => [k, `${n}（${SLOTS[i][2]}時〜${i === 4 ? '翌5' : SLOTS[i + 1][2]}時）`])], ['触ったとき', TOUCH], ['特別なとき', [['dance', '踊るとき（頭を3回なでる）'], ...state.anns.map(a => ['ann:' + a.id, a.name || '名前のない記念日'])]]];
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
$('openLines').onclick = () => { drawCond(); $('cond').value = slot; drawLines(); $('linesDlg').showModal(); };

/* ---- 設定 ---- */
const nums = (n, unit) => [new Option('–', 0), ...Array.from({ length: n }, (_, i) => new Option(i + 1 + unit, i + 1))];
const drawSet = () => {
  $('userName').value = state.name; $('callName').value = state.call; $('backup').value = JSON.stringify(state);
  $('anns').replaceChildren(...state.anns.map((a, i) => { const n = el('input', { value: a.name, maxLength: 20, id: 'an' + i, placeholder: '記念日の名前', ariaLabel: '記念日の名前' }), m = el('select', { id: 'am' + i, ariaLabel: a.name + 'の月' }, ...nums(12, '月')), d = el('select', { id: 'ad' + i, ariaLabel: a.name + 'の日' }, ...nums(31, '日'));
    m.value = a.m; d.value = a.d;
    n.onchange = m.onchange = d.onchange = () => { Object.assign(a, { name: n.value.trim(), m: +m.value, d: +d.value }); save(); $('backup').value = JSON.stringify(state); drawTry(); };
    return el('li', {}, n, m, d, el('button', { className: 'del', textContent: '削除', ariaLabel: a.name + 'を削除', onclick: () => undoable('記念日を削除しました', () => { state.anns.splice(i, 1); }, drawSet) })); }));
  drawTry();
};
const drawTry = () => $('tryBtns').replaceChildren(...[[null, '今の時間'], ...SLOTS.map(([k, n]) => [{ slot: k }, n]), ...state.anns.filter(a => a.name).map(a => [{ ann: a.id }, a.name]), ['dance', '踊り']].map(([t, n]) =>
  el('button', { textContent: n, ariaPressed: String(JSON.stringify(t) === JSON.stringify(trial)), onclick: () => { $('setDlg').close(); if (t === 'dance') return dance(); trial = t; slot = ''; tick(); if (t?.ann) { say('ann:' + t.ann); pop('♪', 6, .5, .1); } } })));
for (const [id, k] of [['userName', 'name'], ['callName', 'call']]) $(id).oninput = e => { state[k] = e.target.value.trim(); save(); $('backup').value = JSON.stringify(state); };
$('addAnn').onclick = () => { state.anns.push({ id: 'a' + Date.now().toString(36), name: '', m: 0, d: 0 }); save(); drawSet(); $('an' + (state.anns.length - 1)).focus(); };
$('copyBk').onclick = async () => { const b = $('backup'); try { await navigator.clipboard.writeText(b.value); toast('コピーしました'); } catch { b.focus(); b.select(); toast('文字を選びました。長押しでコピーしてください'); } };
$('loadBk').onclick = () => { let o; try { o = JSON.parse($('backup').value); if (!o || !Array.isArray(o.anns)) throw 0; } catch { return toast('バックアップの文字を読み取れませんでした'); } undoable('バックアップから戻しました', () => { state = clean(o); }, drawSet); };
$('openSet').onclick = () => { drawSet(); $('setDlg').showModal(); };
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.close').onclick = () => d.close(); d.onclick = e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) d.close(); }; d.onclose = () => { $('toast').classList.remove('on'); }; }

/* ---- はじまり ---- */
try { navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {}); } catch {}
tick(); setInterval(tick, 5000);
setInterval(() => { if (!busy && !document.hidden && !document.querySelector('dialog[open]') && $('bubble').classList.contains('off')) greet(); }, 40000);
setInterval(() => { if (slot === 'night' && !busy && !document.hidden) pop('z', 2, .68, .2); }, 4500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (!busy) greet(); } });
addEventListener('load', () => { for (const p of Object.keys(RIG)) load(p).catch(() => {}); });
}
