{
const { $, el, toast, say, pop, bounce, dance, hold, joy, rest, setGait, isBusy } = window.Mee;
const KEY = 'meechan.act.v1', ASK = 90 * 60;       // 90分を過ぎたら、止め忘れていないか聞く
const TYPES = [['walk', 'ウォーキング'], ['squat', 'スクワット'], ['stretch', 'ストレッチ'], ['abs', '腹筋'], ['yoga', 'ヨガ'], ['muscle', '筋トレ'], ['other', 'その他の運動']];
const DONUTS = [['ichigo', 'いちご', 'snack'], ['choco', 'チョコ', 'snack_choco'], ['matcha', '抹茶', 'snack_matcha']];
const STEPS = [5, 10, 20, 30, 60];
const RULE = { tiers: [[10, 1], [30, 2], [60, 3]], max: 5 };   // [続けた分, もらえる個数] と、1日の上限。設定で変えられる
const nameOf = t => TYPES.find(x => x[0] === t)?.[1] || '運動';
const int = (v, a, b) => Math.min(b, Math.max(a, Math.floor(+v) || 0));

/* ---- 保存 ---- */
const ruleOf = r => Array.isArray(r?.tiers) ? { tiers: RULE.tiers.map((t, i) => [int(r.tiers[i]?.[0], 0, 600), int(r.tiers[i]?.[1], 0, 20)]), max: int(r.max, 0, 99) } : structuredClone(RULE);
const clean = o => { o = o && typeof o === 'object' ? o : {}; const ids = DONUTS.map(d => d[0]), r = o.run;
  return { logs: (Array.isArray(o.logs) ? o.logs : []).filter(l => l && /^\d{4}-\d\d-\d\d$/.test(l.date)).map(l => ({ id: String(l.id).slice(0, 40), date: l.date, type: String(l.type).slice(0, 20), min: int(l.min, 0, 1440), got: int(l.got, 0, 20) })),
    box: Object.fromEntries(ids.map(k => [k, int(o.box?.[k], 0, 9999)])), fed: Object.fromEntries(ids.map(k => [k, int(o.fed?.[k], 0, 99999)])), trio: ids.filter(k => o.trio?.includes?.(k)),
    type: String(o.type || 'walk'), awake: typeof o.awake === 'boolean' ? o.awake : null, run: r && r.start > 0 ? { type: String(r.type), start: +r.start, off: +r.off || 0, stop: +r.stop || 0, step: int(r.step, 0, 60), ask: +r.ask || ASK, won: int(r.won, 0, 20) } : null,
    rule: ruleOf(o.rule), day: { date: String(o.day?.date || ''), got: int(o.day?.got, 0, 999) } }; };
let S = clean(); try { S = clean(JSON.parse(localStorage.getItem(KEY))); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('このブラウザには保存できません'); } };

const two = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const hm = m => m < 60 ? `${m}分` : `${Math.floor(m / 60)}時間${m % 60 ? m % 60 + '分' : ''}`;
// その日にもらった数。記録を消しても減らない
const hadOn = date => S.day.date === date ? S.day.got : S.logs.filter(l => l.date === date).reduce((a, l) => a + l.got, 0);
const tiers = () => S.rule.tiers.filter(t => t[0] && t[1]).sort((a, b) => a[0] - b[0]);
const earn = min => Math.max(0, ...tiers().filter(t => min >= t[0]).map(t => t[1]));       // 時間だけで決まる個数
const gifts = (min, date) => Math.min(earn(min), Math.max(0, S.rule.max - hadOn(date)));   // 1日の上限も入れた個数
const ruleText = () => { const t = tiers(); return t.length && S.rule.max ? `${t.map(([m, n]) => `${m}分で${n}個`).join('、')}のドーナツがもらえます（1日${S.rule.max}個まで）。` : ''; };

/* ---- 測定。開始した時刻との差で数えるので、画面を消しても正しく測れる ---- */
const secs = () => S.run ? Math.max(0, ((S.run.stop || Date.now()) - S.run.start - S.run.off) / 1000) : 0;
let timer, lock = null;
const awake = async () => { const want = S.run && !S.run.stop && S.awakeNow && !document.hidden; try { if (want && !lock) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!want && lock) { await lock.release(); lock = null; } } catch {} };
const show = () => { const r = S.run; $('hud').hidden = !r; $('stage').classList.toggle('running', !!r); clearInterval(timer);
  setGait(r ? r.stop ? 'rest' : r.type === 'walk' ? 'walk' : 'train' : null);
  if (r) { $('hudName').textContent = nameOf(r.type); $('hudPause').textContent = r.stop ? '再開' : '休憩'; timer = setInterval(beat, 500); beat(); } awake(); };
const beat = () => { const r = S.run; if (!r) return; const s = Math.floor(secs()), m = Math.floor(s / 60);
  $('hudTime').textContent = `${m >= 60 ? Math.floor(m / 60) + ':' : ''}${m >= 60 ? two(m % 60) : m}:${two(s % 60)}`;
  const date = ymd(new Date(r.start)), n = gifts(m, date), next = tiers().find(t => t[0] > m && t[1] > earn(m)), full = hadOn(date) + earn(m) >= S.rule.max;
  $('hudCount').textContent = `${n}個`; $('hudNext').textContent = r.stop ? '休憩中' : !tiers().length ? 'いい調子！' : full ? '今日の上限です' : next ? `あと${next[0] - m}分で${gifts(next[0], date)}個` : 'いい調子！';
  if (document.hidden || r.stop) return;
  const open = document.querySelector('dialog[open]');
  if (s > r.ask && !open) { $('askText').textContent = `${nameOf(r.type)}を始めてから、${hm(m)}たっています。`; return $('askDlg').showModal(); }
  const step = STEPS.findLast(x => m >= x) || 0; if (step > r.step && !open && !isBusy()) { r.step = step; save(); say('act:' + step); pop('♥', 6, .5, .3); bounce('leg'); }
  if (n > r.won && !open && !isBusy()) { if (step !== m) say('act:gift'); r.won = n; save(); pop('♪', 6, .5, .2); $('hudGift').animate([{ transform: 'none' }, { transform: 'scale(1.5) rotate(-12deg)' }, { transform: 'scale(.92)' }, { transform: 'none' }], { duration: 700, easing: 'ease-out' }); } };
const start = () => { if (S.run) return; S.awakeNow = $('actAwake').checked; S.awake = S.awakeNow; S.run = { type: S.type, start: Date.now(), off: 0, stop: 0, step: 0, ask: ASK, won: 0 }; save(); $('actDlg').close(); show(); say('act:start'); pop('♪', 6, .5, .2); };
const pause = on => { const r = S.run; if (!r || !!r.stop === on) return; if (on) r.stop = Date.now(); else { r.off += Date.now() - r.stop; r.stop = 0; } save(); show(); };
$('hudPause').onclick = () => pause(!S.run.stop);

/* ---- 終わるとき ---- */
// 「終わる」を押したらすぐに記録し、ドーナツを渡す。end は、画面を閉じるまで取り消しや直しができるように覚えておくもの
let end = null;
const give = min => { const { run, pool } = end, date = ymd(new Date(run.start)), had = hadOn(date), got = gifts(min, date), won = pool.slice(0, got);
  end.log = min > 0 ? { id: 'l' + run.start.toString(36), date, type: run.type, min, got } : null; if (end.log) S.logs.push(end.log);
  won.forEach(d => S.box[d[0]]++); end.won = won; end.min = min; S.day = { date, got: had + got }; save(); };
const take = () => { const date = ymd(new Date(end.run.start)), had = hadOn(date); S.logs = S.logs.filter(l => l !== end.log); end.won.forEach(d => { S.box[d[0]] = Math.max(0, S.box[d[0]] - 1); }); S.day = { date, got: Math.max(0, had - end.won.length) }; save(); };
const drawDone = () => { const { min, won, run } = end, full = earn(min), first = tiers()[0];
  $('doneText').textContent = min ? `${nameOf(run.type)}を${hm(min)}、一緒にがんばりました。` : `${nameOf(run.type)}、一緒にがんばりました。`;
  $('doneGift').replaceChildren(...won.map(d => el('figure', {}, el('img', { src: `img/donut_${d[0]}.webp`, alt: '' }), el('figcaption', { textContent: d[1] }))));
  $('doneNote').textContent = (won.length ? `ドーナツを${won.length}個もらいました！` : '') + (full > won.length ? (won.length ? `1日${S.rule.max}個までなので、今回は${won.length}個です。` : `今日のドーナツは、もう上限の${S.rule.max}個もらいました。`) : '')
    + (!full && first && S.rule.max ? `${first[0]}分続けると、ドーナツがもらえます。` : '') + (min ? '' : '1分より短いので、記録には残りません。'); };
const finish = () => { const r = S.run; if (!r) return; const was = !!r.stop; if (!was) r.stop = Date.now(); const max = Math.floor(secs() / 60);
  end = { run: { ...r }, was, max, pool: Array.from({ length: 20 }, () => DONUTS[Math.random() * 3 | 0]) }; S.run = null; give(max); show();
  $('doneFix').hidden = true; $('doneTime').hidden = !max; $('doneDrop').hidden = !max; $('doneMin').max = $('doneMin').value = max; drawDone(); $('doneDlg').showModal(); $('doneOk').focus(); };
$('hudEnd').onclick = finish;
const fix = () => { $('doneFix').hidden = false; $('doneMin').focus(); $('doneMin').select(); };
$('doneTime').onclick = fix;
$('doneMin').oninput = () => { if ($('doneMin').value === '') return; const m = int($('doneMin').value, 0, end.max); if (m === end.min) return; take(); give(m); drawDone(); };
$('doneMin').onchange = () => { $('doneMin').value = end.min; };
$('doneBack').onclick = () => { take(); S.run = end.run; const { was } = end; end = null; $('doneDlg').close(); save(); show(); if (!was) pause(false); };
$('doneDrop').onclick = () => { const e = end; take(); end = null; $('doneDlg').close(); toast('記録とドーナツを取り消しました', () => { end = e; give(e.min); end = null; toast('元に戻しました'); }); };
$('doneOk').onclick = () => $('doneDlg').close();
$('doneDlg').addEventListener('close', () => { if (!end) return; const { min } = end; end = null; if (isBusy()) return; hold('belly', 4500); bounce('leg'); pop('♥', 8, .5, .3); say('act:' + (STEPS.findLast(x => min >= x) || 0)); });
$('askYes').onclick = () => { S.run.ask = secs() + 60 * 60; save(); $('askDlg').close(); };
$('askNo').onclick = () => { $('askDlg').close(); finish(); fix(); };
$('askDlg').addEventListener('cancel', e => { e.preventDefault(); $('askYes').click(); });

/* ---- はじめる画面と記録 ---- */
let ym = null, day = '';
const drawTypes = () => { $('actTypes').replaceChildren(...TYPES.map(([k, n]) => el('button', { textContent: n, ariaPressed: String(k === S.type), onclick: () => { S.type = k; if (S.awake === null) $('actAwake').checked = k !== 'walk'; save(); drawTypes(); } }))); };
const drawCal = () => { const now = new Date(), today = ymd(now), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7), from = ymd(mon), to = ymd(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6));
  const wk = S.logs.filter(l => l.date >= from && l.date <= to); $('week').textContent = wk.length ? `${hm(wk.reduce((a, l) => a + l.min, 0))}（${new Set(wk.map(l => l.date)).size}日）、一緒に動きました` : 'これから、一緒に動きましょう';
  const y = ym.getFullYear(), m = ym.getMonth(), did = new Map(); for (const l of S.logs) did.set(l.date, (did.get(l.date) || 0) + l.min);
  $('calName').textContent = `${y}年${m + 1}月`;
  const cells = [...'月火水木金土日'].map(t => el('span', { textContent: t })); for (let i = (new Date(y, m, 1).getDay() + 6) % 7; i--;) cells.push(el('i'));
  for (let d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++) { const k = `${y}-${two(m + 1)}-${two(d)}`, t = did.get(k); cells.push(el('button', { textContent: d, className: (t ? 'did ' : '') + (k === today ? 'now' : ''), ariaPressed: String(k === day), ariaLabel: `${m + 1}月${d}日${t ? `、${hm(t)}運動した` : ''}`, onclick: () => { day = k; drawCal(); } })); }
  $('cal').replaceChildren(...cells);
  const ls = S.logs.filter(l => l.date === day), [, dm, dd] = day.split('-').map(Number);
  $('dayLog').replaceChildren(el('b', { textContent: `${dm}月${dd}日` }), ls.length ? el('ul', {}, ...ls.map(l => el('li', {}, el('span', { textContent: `${nameOf(l.type)} ${hm(l.min)}` }), el('button', { textContent: '削除', ariaLabel: `${nameOf(l.type)}の記録を削除`, onclick: () => { const i = S.logs.indexOf(l); S.logs.splice(i, 1); save(); drawCal(); toast('記録を削除しました', () => { S.logs.splice(i, 0, l); save(); drawCal(); }); } })))) : el('p', { className: 'help', textContent: day === today ? '今日の記録はまだありません。' : 'この日はお休みでした。' })); };
const turn = n => { ym = new Date(ym.getFullYear(), ym.getMonth() + n, 1); drawCal(); };
$('calPrev').onclick = () => turn(-1); $('calNext').onclick = () => turn(1);
const openAct = () => { $('actHelp').textContent = ruleText() + '画面を消しても、時間は測り続けます。'; const n = new Date(); ym = new Date(n.getFullYear(), n.getMonth(), 1); day = ymd(n); $('actAwake').checked = S.awake ?? S.type !== 'walk'; drawTypes(); drawCal(); $('actDlg').showModal(); $('actDlg').scrollTop = 0; };
$('openAct').onclick = openAct; $('actGo').onclick = start;

/* ---- おやつ。ドーナツを指で口まで運んであげる ---- */
const stage = $('stage'), tray = $('tray');
const drawSnack = () => { const sum = DONUTS.reduce((a, d) => a + S.box[d[0]], 0);
  $('snackHelp').textContent = sum ? 'ドーナツを指で、メェちゃんのお口まで運んでください' : `今はドーナツがありません。${tiers()[0] ? `一緒に${tiers()[0][0]}分運動すると、もらえます。` : ''}`;
  $('snacks').replaceChildren(...DONUTS.map(d => { const b = el('button', { disabled: !S.box[d[0]] }, el('img', { src: `img/donut_${d[0]}.webp`, alt: '', draggable: false }), el('span', { textContent: `${d[1]} ${S.box[d[0]]}個` }));
    b.onpointerdown = e => lift(e, d, b); b.onclick = e => { if (!e.detail) feed(d); };       // キーボードや読み上げで選んだときは、そのままあげる
    return b; })); };
const openTray = on => { if (!on) drop(false); tray.hidden = !on; stage.classList.toggle('feeding', on); if (on) { drawSnack(); stage.style.setProperty('--tray', tray.offsetHeight + 'px'); $('joy').preload = 'auto'; } };

let feeding = false, carry = null;
const feed = ([k, , pose]) => { if (feeding || isBusy() || !S.box[k]) return; feeding = true; S.box[k]--; S.fed[k]++; if (!S.trio.includes(k)) S.trio.push(k); const all = S.trio.length === DONUTS.length; if (all) S.trio = []; save();
  openTray(false); hold(pose); bounce('head');
  setTimeout(() => { feeding = false; joy('feed:' + k, () => { if (all) dance('feed:trio'); }); }, 1800); };

// 口の位置（画面の中の座標）と、そこからドーナツまでの近さ。1より小さければ口に届いている
const reach = (x, y) => { const m = $('mee').getBoundingClientRect(), s = stage.getBoundingClientRect(); return Math.hypot(x - (m.left - s.left + m.width * .5), y - (m.top - s.top + m.height * .38)) / (m.width * .27); };
const place = e => { const s = stage.getBoundingClientRect(); carry.x = e.clientX - s.left; carry.y = e.clientY - s.top - (e.pointerType === 'mouse' ? 0 : 36); carry.img.style.transform = `translate(${carry.x}px,${carry.y}px)`; };   // 指で隠れないよう、少し上に出す
const lift = (e, d, b) => { if (carry || feeding || isBusy() || b.disabled || e.button) return;
  const img = el('img', { id: 'carry', src: `img/donut_${d[0]}.webp`, alt: '' }); stage.append(img); b.classList.add('away');
  carry = { id: e.pointerId, d, b, img, near: false, said: false }; try { b.setPointerCapture(e.pointerId); } catch {} place(e);
  b.onpointermove = m => { if (carry?.id !== m.pointerId) return; place(m); const near = reach(carry.x, carry.y) < (carry.near ? 1.9 : 1.6); if (near === carry.near || isBusy()) return; carry.near = near;
    if (near) { hold('belly'); if (!carry.said) { carry.said = true; say('feed:aan'); } } else rest(); };
  b.onpointerup = m => { if (carry?.id === m.pointerId) { place(m); drop(reach(carry.x, carry.y) < 1); } };
  b.onpointercancel = m => { if (carry?.id === m.pointerId) drop(false); }; };
const drop = ate => { if (!carry) return; const { d, b, img, near, x, y } = carry; carry = null; ate = ate && !isBusy() && !feeding;
  const s = stage.getBoundingClientRect(), t = (ate ? $('mee') : b.querySelector('img')).getBoundingClientRect(), tx = t.left - s.left + t.width / 2, ty = t.top - s.top + t.height * (ate ? .43 : .5);
  img.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${tx}px,${ty}px) scale(${ate ? .8 : .73})` }], { duration: ate ? 160 : 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => { img.remove(); b.classList.remove('away'); };
  if (ate) feed(d); else if (near) rest(); };
$('openSnack').onclick = () => { if (!isBusy() && !feeding) openTray(tray.hidden); };
$('trayClose').onclick = () => openTray(false);
for (const b of ['openAct', 'openDiary', 'openSet']) $(b).addEventListener('click', () => openTray(false));

/* ---- 設定：ドーナツのもらい方 ---- */
const ruleNote = () => { $('ruleNow').textContent = ruleText() || '今の設定では、ドーナツはもらえません。'; $('ruleReset').hidden = JSON.stringify(S.rule) === JSON.stringify(RULE); };
const drawRule = () => { const f = (v, max, label, set) => { const i = el('input', { type: 'number', min: 0, max, value: v || '', inputMode: 'numeric', ariaLabel: label }); i.onchange = () => { const v = int(i.value, 0, max); set(v); i.value = v || ''; save(); ruleNote(); }; return i; };
  $('rule').replaceChildren(...S.rule.tiers.map((t, i) => el('li', {}, f(t[0], 600, `${i + 1}つ目の時間（分）`, v => { t[0] = v; }), '分で', f(t[1], 20, `${i + 1}つ目の個数`, v => { t[1] = v; }), '個')), el('li', {}, el('span', { textContent: '1日の上限' }), f(S.rule.max, 99, '1日の上限の個数', v => { S.rule.max = v; }), '個'));
  ruleNote(); };
$('ruleReset').onclick = () => { const old = S.rule; S.rule = structuredClone(RULE); save(); drawRule(); toast('最初の設定に戻しました', () => { S.rule = old; save(); drawRule(); }); };
$('openSet').addEventListener('click', drawRule);

document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(); awake(); });
window.MeeAct = { get: () => ({ ...S, run: null }), merge: o => { if (!o) return; const n = clean(o), first = !S.logs.length && !DONUTS.some(d => S.box[d[0]] || S.fed[d[0]]), have = new Set(S.logs.map(l => l.id)); S.logs.push(...n.logs.filter(l => !have.has(l.id))); if (first) { S.box = n.box; S.fed = n.fed; S.trio = n.trio; } if (o.rule) S.rule = n.rule; if (first && o.day) S.day = n.day; save(); } };
S.awakeNow = !!S.awake; if (S.run) show();
}
