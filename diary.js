{
const { $, el, toast, fill, linesOf, figure, getState, setState } = window.Mee;

/* ---- 保存（スマホの中の IndexedDB） ---- */
let dbp;
const db = () => dbp ||= new Promise((ok, ng) => { const r = indexedDB.open('meechan', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('diary', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); }; r.onerror = () => { dbp = null; ng(r.error); }; });
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ng(t.error); }); };
const all = () => tx('diary', 'readonly', s => s.getAll());
const put = d => tx('diary', 'readwrite', s => s.put(d));
const drop = id => tx('diary', 'readwrite', s => s.delete(id));
const getDraft = () => tx('kv', 'readonly', s => s.get('draft'));
const setDraft = d => tx('kv', 'readwrite', s => d ? s.put(d, 'draft') : s.delete('draft'));
const oops = e => { console.warn(e); toast(e?.name === 'QuotaExceededError' ? 'スマホの空き容量が足りず、保存できませんでした' : '保存できませんでした。もう一度試してください'); };

const two = n => String(n).padStart(2, '0');
const today = () => { const n = new Date(); return `${n.getFullYear()}-${two(n.getMonth() + 1)}-${two(n.getDate())}`; };
const parts = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d, w: '日月火水木金土'[new Date(y, m - 1, d).getDay()] }; };
const long = s => { const p = parts(s); return `${p.y}年${p.m}月${p.d}日（${p.w}）`; };
let urls = [];                    // 表示し終わった写真の後片付け
const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const wipe = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

/* ---- メェちゃんからの一言 ---- */
const wordFor = (d, not) => {
  const t = d.title + '\n' + d.text; if (CARE.words.test(t)) return CARE.line;
  const hit = DIARY_WORDS.filter(([k, , re]) => re ? re.test(t) : k === 'dia:photo' ? d.photos.length : true).map(([k]) => linesOf(k).filter(x => x.trim())).filter(x => x.length);
  if (!hit.length) return '';
  // 初めは一番合う場面から。「ほかの一言」では、合う場面すべてから選ぶ
  const pool = (not ? hit.flat() : hit[0]).filter(x => x !== not); return pool[Math.random() * pool.length | 0] || not || '';
};

/* ---- 画面の切り替え ---- */
let view = 'vList', cur = null, draft = null, saveT;
const show = v => { view = v; for (const x of ['vList', 'vRead', 'vEdit']) $(x).hidden = x !== v; $('diaBack').hidden = v === 'vList'; $('h1d').textContent = v === 'vEdit' ? (draft.isNew ? '日記を書く' : '日記を直す') : '日記'; $('diaryDlg').scrollTop = 0; };
const list = async () => {
  let ds = [], dr; try { [ds, dr] = await Promise.all([all(), getDraft()]); } catch (e) { console.warn(e); toast('このブラウザでは日記を保存できません'); }
  ds.sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created); wipe();
  $('draftBox').hidden = !dr;
  const out = []; let month = '';
  for (const d of ds) { const p = parts(d.date), m = `${p.y}年${p.m}月`; if (m !== month) { month = m; out.push(el('h3', { textContent: m })); }
    const b = el('button', { className: 'item', onclick: () => read(d) }, el('div', { className: 'day' }, String(p.d), el('small', { textContent: p.w })), el('div', { className: 'tx' }, el('b', { textContent: d.title || '無題' }), el('span', { textContent: d.text.replace(/\s+/g, ' ').slice(0, 60) })));
    if (d.photos[0]) b.append(el('img', { src: url(d.photos[0]), alt: '' })); out.push(b); }
  if (!ds.length) out.push(el('p', { className: 'empty', textContent: 'まだ日記はありません。今日のことを、メェちゃんに教えてください。' }));
  $('diaList').replaceChildren(...out); show('vList');
};
const read = d => { cur = d; wipe();
  const say = el('p', { textContent: fill(d.word || '') });
  const again = el('button', { textContent: 'ほかの一言', onclick: async () => { const w = wordFor(d, d.word); d.word = w; say.textContent = fill(w); try { await put(d); } catch (e) { oops(e); } } });
  const face = el('img', { src: 'img/icon-192.png', alt: 'メェちゃん' });
  $('vRead').replaceChildren(el('time', { textContent: long(d.date), dateTime: d.date }), el('h3', { textContent: d.title || '無題' }),
    ...d.photos.map((b, i) => el('img', { className: 'ph', src: url(b), alt: `写真${i + 1}` })), el('p', { className: 'body', textContent: d.text }),
    ...(d.word ? [el('div', { className: 'word' }, face, say)] : []),
    el('div', { className: 'row' }, ...(d.word && d.word !== CARE.line ? [again] : []), el('button', { textContent: '直す', onclick: async () => { const dr = await getDraft().catch(() => null); if (dr && dr.id !== d.id) { await list(); return toast('先に、書きかけの日記を保存するか、捨ててください'); } edit(dr || { ...d, photos: [...d.photos], isNew: false }); } }),
      el('button', { textContent: '削除', onclick: async () => { try { await drop(d.id); await list(); toast('日記を削除しました', async () => { try { await put(d); await list(); } catch (e) { oops(e); } }); } catch (e) { oops(e); } } })));
  show('vRead'); };

/* ---- 書く ---- */
const keep = () => { clearTimeout(saveT); saveT = 0; if (draft) return setDraft(draft).catch(oops); };        // 書きかけを残す。途中でアプリが閉じても続きから書ける
const later = () => { clearTimeout(saveT); saveT = setTimeout(keep, 400); };
const pics = () => { $('diaPics').replaceChildren(...draft.photos.map((b, i) => el('div', {}, el('img', { src: url(b), alt: `写真${i + 1}` }), el('button', { type: 'button', textContent: '外す', ariaLabel: `写真${i + 1}を外す`, onclick: () => { const d = draft; d.photos.splice(i, 1); pics(); keep(); toast('写真を外しました', () => { if (draft === d) { d.photos.splice(i, 0, b); pics(); keep(); } }); } })))); };
const edit = d => { draft = d; wipe(); $('diaDate').value = d.date; $('diaTitle').value = d.title; $('diaText').value = d.text; pics(); show('vEdit'); };
for (const [id, k] of [['diaDate', 'date'], ['diaTitle', 'title'], ['diaText', 'text']]) $(id).addEventListener('input', e => { if (draft && (k !== 'date' || e.target.value)) { draft[k] = e.target.value; later(); } });
const fresh = () => ({ id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: today(), title: '', text: '', photos: [], word: '', created: Date.now(), isNew: true });
$('newDia').onclick = async () => { const dr = await getDraft().catch(() => null); if (dr) { edit(dr); toast('書きかけの日記を開きました'); } else edit(fresh()); };
$('draftGo').onclick = async () => { const dr = await getDraft().catch(() => null); if (dr) edit(dr); else list(); };
$('draftDrop').onclick = async () => { try { const dr = await getDraft(); await setDraft(null); await list(); toast('書きかけを捨てました', async () => { await setDraft(dr).catch(oops); list(); }); } catch (e) { oops(e); } };
$('vEdit').onsubmit = async e => { e.preventDefault(); clearTimeout(saveT); if (!draft) return;
  const { isNew, ...d } = draft; d.title = d.title.trim(); d.text = d.text.trimEnd(); d.date = $('diaDate').value || today();
  if (!d.title && !d.text && !d.photos.length) { toast('タイトル、文章、写真のどれかを入れてください'); return $('diaText').focus(); }
  const care = CARE.words.test(d.title + '\n' + d.text), w = d.word;
  if (!w || care || w === CARE.line) d.word = wordFor(d);
  d.updated = Date.now(); $('diaSave').disabled = true;
  try { await put(d); draft = null; await setDraft(null); read(d); toast('保存しました'); } catch (err) { oops(err); } finally { $('diaSave').disabled = false; } };
const back = async () => { if (view === 'vEdit') { const d = draft, isNew = d.isNew; if (isNew && !d.title.trim() && !d.text.trim() && !d.photos.length) { clearTimeout(saveT); await setDraft(null).catch(() => {}); } else if (saveT) await keep(); draft = null; saveT = 0; } list(); };
$('diaBack').onclick = back;
$('openDiary').onclick = async () => { $('diaryDlg').showModal(); await list(); };
$('diaryDlg').addEventListener('cancel', e => { if (e.target === $('diaryDlg') && view !== 'vList') { e.preventDefault(); back(); } });   // スマホの「戻る」
$('diaryDlg').addEventListener('close', () => { if (draft) { if (draft.isNew && !draft.title && !draft.text && !draft.photos.length) setDraft(null).catch(() => {}); else if (saveT) keep(); draft = null; } wipe(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && draft && saveT) keep(); });

/* ---- 写真にメェちゃんを重ねる ---- */
const POSES = [['base', 'ふつう'], ['day', 'あいさつ'], ['belly', 'わらう'], ['head', 'にっこり'], ['face', 'びっくり'], ['snack', 'ドーナツ'], ['morning', 'ねむい'], ['night', 'ナイトキャップ'], [null, 'メェちゃんなし']];
let photo = null, fig = null, at = null, n = 0;
const cv = $('comp'), k = cv.getContext('2d');
const paint = (c, W, H) => { c.clearRect(0, 0, W, H); c.drawImage(photo, 0, 0, W, H); if (!fig || !at.pose) return;
  const h = at.h * H, s = h / 1280; c.save(); c.translate(at.x * W, at.y * H); c.rotate(at.r * Math.PI / 180); c.scale(at.flip ? -s : s, s); c.imageSmoothingQuality = 'high'; c.drawImage(fig, -360, -640); c.restore(); };
const redraw = () => { if (!photo) return; paint(k, cv.width, cv.height); $('cSize').value = at.h * 100; $('cRot').value = at.r; };
const pose = async p => { const m = ++n; at.pose = p; for (const b of $('poses').children) b.ariaPressed = String(b.value === (p || ''));
  if (p) try { const f = await figure(p); if (m !== n) return; fig = f; } catch { toast('メェちゃんの絵を読み込めませんでした'); } redraw(); };
$('poses').append(...POSES.map(([p, t]) => el('button', { value: p || '', textContent: t, onclick: () => pose(p) })));
const open = async file => {
  if (!file) return; const u = URL.createObjectURL(file), i = new Image(); i.src = u;
  try { await i.decode(); const z = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight));       // 容量を抑えるため、長い辺を1600ピクセルまでにする
    photo = Object.assign(document.createElement('canvas'), { width: Math.round(i.naturalWidth * z), height: Math.round(i.naturalHeight * z) }); photo.getContext('2d').drawImage(i, 0, 0, photo.width, photo.height);
  } catch { photo = null; return toast('この写真は読み込めませんでした。別の写真を選んでください'); } finally { URL.revokeObjectURL(u); }
  cv.width = photo.width; cv.height = photo.height; cv.style.maxHeight = '52vh'; cv.style.width = 'auto';
  at = { pose: 'base', x: .7, y: .66, h: Math.min(.62, .62 * photo.width / photo.height * 1.4), r: 0, flip: false }; fig = null; redraw(); $('compDlg').showModal(); $('compDlg').scrollTop = 0; pose('base');
};
for (const [b, f] of [['picCam', 'fCam'], ['picLib', 'fLib']]) { $(b).onclick = async () => { if (draft.photos.length >= 10) return toast('写真は1つの日記に10枚までです'); $(f).click(); keep(); }; $(f).onchange = e => { const x = e.target.files[0]; e.target.value = ''; open(x); }; }
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
$('cSize').oninput = e => { at.h = e.target.value / 100; redraw(); };
$('cRot').oninput = e => { at.r = +e.target.value; redraw(); };
$('cFlip').onclick = () => { at.flip = !at.flip; redraw(); };
const pts = new Map(); let base = null;
const grip = () => { const [a, b] = [...pts.values()]; base = { x: at.x, y: at.y, h: at.h, r: at.r, a: { ...a }, b: b && { ...b } }; };
cv.addEventListener('pointerdown', e => { if (pts.size > 1) return; try { cv.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); grip(); });
cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const [a, b] = [...pts.values()], r = cv.getBoundingClientRect(), mid = (p, q) => q ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } : p, m = mid(a, b), o = mid(base.a, base.b);
  at.x = lim(base.x + (m.x - o.x) / r.width, -.1, 1.1); at.y = lim(base.y + (m.y - o.y) / r.height, -.1, 1.1);
  if (b && base.b) { const v = (p, q) => [Math.hypot(q.x - p.x, q.y - p.y), Math.atan2(q.y - p.y, q.x - p.x)], [l, t] = v(a, b), [l0, t0] = v(base.a, base.b); at.h = lim(base.h * l / Math.max(l0, 10), .15, 1.6); at.r = lim(base.r + ((t - t0) * 180 / Math.PI + 540) % 360 - 180, -60, 60); }
  redraw(); });
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { pts.delete(e.pointerId); if (pts.size) grip(); });
$('compOk').onclick = () => { if (!photo || !draft) return; const c = Object.assign(document.createElement('canvas'), { width: photo.width, height: photo.height }); paint(c.getContext('2d'), c.width, c.height);
  $('compOk').disabled = true; c.toBlob(b => { $('compOk').disabled = false; if (!b || !draft) return toast('写真を作れませんでした'); draft.photos.push(b); $('compDlg').close(); pics(); keep(); }, 'image/jpeg', .86); };
$('compDlg').addEventListener('close', () => { photo = fig = null; pts.clear(); cv.width = cv.height = 1; });

/* ---- バックアップ ---- */
const b64 = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ng(r.error); r.readAsDataURL(b); });
const unb64 = s => { const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s); if (!m) return null; const t = atob(m[2]), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Blob([u], { type: m[1] }); };
$('saveBk').onclick = async () => { $('saveBk').disabled = true;
  try { const ds = await all(), out = ['{"app":"meechan","v":2,"state":', JSON.stringify(getState()), ',"act":', JSON.stringify(window.MeeAct.get()), ',"diary":['];
    for (const [i, d] of ds.entries()) out.push((i ? ',\n' : '\n') + JSON.stringify({ ...d, photos: await Promise.all(d.photos.map(b64)) }));
    out.push(']}'); const u = URL.createObjectURL(new Blob(out, { type: 'application/json' })); el('a', { href: u, download: `meechan-backup-${today()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    toast(`日記${ds.length}件と設定を書き出しました`); } catch (e) { console.warn(e); toast('書き出せませんでした'); } $('saveBk').disabled = false; };
$('loadBk').onclick = () => $('bkFile').click();
$('bkFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let ds; const old = JSON.stringify(getState());
  try { const o = JSON.parse(await f.text()); if (o.app !== 'meechan' || !o.state) throw 0; const s = (v, m) => typeof v === 'string' ? v.slice(0, m) : '';
    ds = (Array.isArray(o.diary) ? o.diary : []).filter(d => d && typeof d.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.date)).map(d => ({ id: d.id.slice(0, 60), date: d.date, title: s(d.title, 60), text: s(d.text, 10000), word: s(d.word, 200), created: +d.created || Date.now(), updated: +d.updated || 0, photos: (Array.isArray(d.photos) ? d.photos : []).map(x => unb64(String(x))).filter(Boolean) }));
    const mine = new Map((await all()).map(d => [d.id, d]));
    ds = ds.filter(d => !(mine.get(d.id)?.updated > d.updated));          // スマホにある日記のほうが新しければ、そちらを残す
    await tx('diary', 'readwrite', st => { ds.forEach(d => st.put(d)); }); setState(o.state); window.MeeAct.merge(o.act);
  } catch (err) { console.warn(err); return toast(err?.name === 'QuotaExceededError' ? 'スマホの空き容量が足りません' : 'このファイルからは戻せませんでした'); }
  toast(`日記${ds.length}件と設定を戻しました`); };
}
