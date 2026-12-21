/* =====================================================================
   DIDAC · TABLEAU DE CLASSE — outils de classe
   Données du tableau (pages, widgets, classes) : localStorage du navigateur.
   Données sensibles (absences, notes, agenda) : prof.js, chiffrées.
   ===================================================================== */
(function () {
'use strict';

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ICON = (name, v = 'couleur') => (window.DIDAC_ICONS || {})[v + '/' + name] || '';
function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn('localStorage', e); return false; } }
};
/* Page élève séparée (eleve/index.html) : ses propres données, jamais celles du prof, pas d'espace prof (prof.js non chargé) */
const STUDENT_PAGE = !!window.DIDAC_STUDENT_PAGE;
const KEY = STUDENT_PAGE ? 'didac-eleve-v1' : 'didac-tableau-v1';

/* ---------- État ---------- */
function defaultState() {
  const nl = (navigator.language || '').toLowerCase().slice(0, 2);
  return { lang: ['de', 'en', 'it'].includes(nl) ? nl : 'fr', pages: [{ id: uid(), name: '', bg: 'blanc', widgets: [] }], current: 0, classes: [], presence: {}, z: 10 };
}
let S = LS.get(KEY, null) || defaultState();
if (!S.pages || !S.pages.length) S = defaultState();
S.classes = S.classes || []; S.presence = S.presence || {};
/* Cours = ensembles de pages. Les pages sans cours (anciennes versions) vont dans « Mes pages ». */
const COURSE_COLORS = ['rot', 'blau', 'gruen', 'gelb', 'orange', 'pink'];
function ensureCourses() {
  S.courses = Array.isArray(S.courses) ? S.courses : [];
  const ok = id => S.courses.some(c => c.id === id);
  const lost = S.pages.filter(p => !ok(p.course));
  if (lost.length || !S.courses.length) {
    let c = S.courses.find(c => c.auto); if (!c) { c = { id: uid(), name: '', color: 'rot', auto: true, created: Date.now() }; S.courses.unshift(c); }
    lost.forEach(p => { p.course = c.id; });
  }
}
ensureCourses();
/* v1.63 (Tony) : plus de fonds multicolores (Aurore, Lagune) ni d'effet Verre : les pages concernées passent à un fond uni */
const OLD_BG = { aurore: 'rot', lagune: 'blau' };
const sober = p => { if (p && OLD_BG[p.bg]) p.bg = OLD_BG[p.bg]; if (p) delete p.glass; return p; };
(S.pages || []).forEach(sober); (S.templates || []).forEach(sober);
/* Mes listes : listes de cartes enregistrées (flashcards, jeu de l'oie), partagées par tous les outils */
S.lists = Array.isArray(S.lists) ? S.lists : [];
const listById = id => (S.lists || []).find(l => l.id === id);
const listCards = text => String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.split(/\s*(?:;|\t|\s=\s|\s[–—-]\s)\s*/); return { f: m[0], b: m.slice(1).join(' ; ') }; });
/* Import CSV des flashcards : séparateur ; , ou tabulation, guillemets, UTF-8 ou Windows-1252 (Excel) */
function readTextFile(file) {
  return file.arrayBuffer().then(buf => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); } });
}
function csvRows(text) {
  text = text.replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/)[0] || '', cnt = c => first.split(c).length - 1;
  const sep = [['\t', cnt('\t')], [';', cnt(';')], [',', cnt(',')]].sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"' && cell === '') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.replace(/\s+/g, ' ').trim())).filter(r => r.some(Boolean));
}
const FLASH_HEAD = /^(recto|verso|front|back|vorderseite|ruckseite|fronte|retro|question|reponse|frage|antwort|domanda|risposta|mot|wort|word|parola|terme|begriff|term|termine|francais|deutsch|english|italiano|traduction|ubersetzung|translation|traduzione|definition|definizione)$/;
function flashFromCSV(text) {
  const rows = csvRows(text); if (!rows.length) return [];
  const norm = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (rows.length > 1 && FLASH_HEAD.test(norm(rows[0][0] || ''))) rows.shift();
  return rows.filter(r => r[0]).map(r => { const f = r[0].replace(/;/g, ','), rest = r.slice(1).filter(Boolean); return rest.length ? `${f} ; ${rest.join(' ; ')}` : f; });
}
/* Intégrer : lien ou code <iframe> → adresse affichable dans un cadre (https seulement) */
function embedUrlOf(raw) { raw = String(raw || '').trim(); const m = raw.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i); return m ? m[1].replace(/&amp;/g, '&') : raw; }
function embedSrc(raw) {
  let u; try { u = new URL(embedUrlOf(raw)); } catch (e) { return ''; }
  if (u.protocol !== 'https:') return '';
  const h = u.hostname.replace(/^www\.|^m\./, '');
  let id;
  if ((h === 'youtube.com' || h === 'youtube-nocookie.com') && (id = u.searchParams.get('v'))) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}${u.searchParams.get('t') ? '?start=' + parseInt(u.searchParams.get('t')) : ''}`;
  if (h === 'youtube.com' && (id = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/))) return `https://www.youtube-nocookie.com/embed/${id[1]}`;
  if (h === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}${u.searchParams.get('t') ? '?start=' + parseInt(u.searchParams.get('t')) : ''}`;
  if (h === 'vimeo.com' && (id = u.pathname.match(/^\/(\d+)/))) return `https://player.vimeo.com/video/${id[1]}`;
  if (h === 'docs.google.com') return u.href.replace(/\/(edit|view)(\?.*|#.*)?$/, /\/presentation\//.test(u.pathname) ? '/embed' : '/preview');
  if (h === 'drive.google.com' && (id = u.pathname.match(/\/file\/d\/([\w-]+)/))) return `https://drive.google.com/file/d/${id[1]}/preview`;
  if (h === 'learningapps.org' && (id = u.searchParams.get('v'))) return `https://learningapps.org/watch?v=${encodeURIComponent(id)}`;
  if (h === 'learningapps.org' && (id = u.pathname.match(/^\/(\d+)/))) return `https://learningapps.org/watch?app=${id[1]}`;
  return u.href;
}
/* Cartes secrètes : petite page s/ qui lit le contenu dans le # (rien n'est envoyé à un serveur ;
   brouillage XOR simple pour qu'un coup d'œil sur le lien ne dévoile pas le mot) */
function secretURL(o) {
  const k = new TextEncoder().encode('tableau-classe-secret'), u = new TextEncoder().encode(JSON.stringify(o));
  let bin = ''; u.forEach((x, i) => { bin += String.fromCharCode(x ^ k[i % k.length]); });
  return new URL('s/', document.baseURI).href + '#' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function qrSVG(text) {
  return loadVendor('qrcode.js', 'qrcode').then(QR => {
    const q = QR(0, 'L'); q.addData(unescape(encodeURIComponent(text))); q.make();
    const n = q.getModuleCount(), m = 2; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  });
}
/* cartes à découper (A4) : html déjà échappé */
function printCards(html, title, css) {
  const base = location.href.replace(/[^/]*$/, '');
  const doc = `<!doctype html><html lang="${S.lang}"><head><meta charset="utf-8"><title>${esc(title || '')}</title><link rel="stylesheet" href="${base}fonts/fonts.css">
  <style>@page{size:A4;margin:10mm}body{font-family:"Atkinson Hyperlegible Next",Verdana,sans-serif;color:#000;margin:0}h1{font-size:14pt;margin:0 0 6mm}
  .pc{display:grid;grid-template-columns:repeat(3,1fr);gap:0}.pc>div{border:1px dashed #999;padding:5mm;break-inside:avoid;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:3mm;min-height:60mm}
  .pc svg{width:34mm;height:34mm}.pc .n{font-weight:700;font-size:13pt}.pc .s{font-size:9pt;color:#444}.pc .w{font-weight:700;font-size:18pt}.pc .fold{width:100%;border-top:1px dotted #000;font-size:7pt;color:#666;padding-top:1mm}${css || ''}</style></head>
  <body><h1>${esc(title || '')}</h1>${html}</body></html>`;
  const fr = $('#printFrame');
  fr.onload = () => { setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { console.error(e); } }, 400); fr.onload = null; };
  fr.srcdoc = doc;
}
/* Vidéo avec questions : lien YouTube (API IFrame, chargée seulement à l'usage, youtube-nocookie) ou fichier vidéo https (.mp4, .webm…) */
function vidSrc(raw) {
  const url = String(raw || '').trim(); if (!url) return null;
  const e = embedSrc(url), m = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]{6,20})(?:\?start=(\d+))?/.exec(e || '');
  if (m) return { yt: m[1], start: +(m[2] || 0) || 0 };
  const loc = /^fichier:([\w-]{4,40})(?:\s+(.*))?$/.exec(url); if (loc) return { idb: loc[1], name: (loc[2] || '').trim(), audio: true };
  try { const u = new URL(url); if (u.protocol === 'https:' && /\.(mp3|m4a|aac|wav|oga|opus|flac)$/i.test(u.pathname)) return { file: u.href, audio: true };
    if (u.protocol === 'https:' && /\.(mp4|webm|ogv|ogg|m4v|mov)$/i.test(u.pathname)) return { file: u.href }; } catch (err) { }
  return null;
}
let YT_P = null;
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (!YT_P) YT_P = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) { } res(); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => { YT_P = null; rej(new Error('yt')); }; document.head.appendChild(sc);
  });
  return YT_P;
}
// lecteur commun : { t(), play(), pause(), seek(s), kill() } ; onState('end' | 'err')
function vidPlayer(box, src, onState) {
  const o = { t: () => 0, play() { }, pause() { }, seek() { }, kill() { box.innerHTML = ''; } };
  if (src.audio) { // audio : grand symbole + lecteur ; fichier local (IndexedDB) ou lien https
    const w = document.createElement('div'); w.className = 'vx-aud'; w.innerHTML = `<span class="vx-aud-ic" aria-hidden="true">♪</span><span class="vx-aud-n"></span>`;
    const v = document.createElement('audio'); v.controls = true; v.preload = 'metadata'; w.appendChild(v); box.appendChild(w); let obj = '';
    const nm = w.querySelector('.vx-aud-n'); nm.textContent = src.name || (src.file ? decodeURIComponent(src.file.split('/').pop().split('?')[0]) : '');
    if (src.file) v.src = src.file;
    else AudioDB.get(src.idb).then(c => { if (!c || !c.blob) { onState && onState('missing'); return; } obj = URL.createObjectURL(c.blob); v.src = obj; }).catch(() => onState && onState('missing'));
    v.addEventListener('play', () => w.classList.add('is-on')); v.addEventListener('pause', () => w.classList.remove('is-on'));
    v.addEventListener('ended', () => onState && onState('end')); v.addEventListener('error', () => { if (v.getAttribute('src')) onState && onState('err'); });
    return Object.assign(o, { t: () => v.currentTime || 0, play: () => { const r = v.play(); if (r && r.catch) r.catch(() => { }); }, pause: () => v.pause(), seek: x => { v.currentTime = x; }, kill: () => { v.pause(); v.removeAttribute('src'); v.load(); if (obj) URL.revokeObjectURL(obj); box.innerHTML = ''; } });
  }
  if (src.file) {
    const v = document.createElement('video'); v.src = src.file; v.controls = true; v.playsInline = true; v.preload = 'metadata'; box.appendChild(v);
    v.addEventListener('ended', () => onState && onState('end')); v.addEventListener('error', () => onState && onState('err'));
    return Object.assign(o, { t: () => v.currentTime || 0, play: () => { const r = v.play(); if (r && r.catch) r.catch(() => { }); }, pause: () => v.pause(), seek: x => { v.currentTime = x; }, kill: () => { v.pause(); v.removeAttribute('src'); v.load(); box.innerHTML = ''; } });
  }
  const d = document.createElement('div'); box.appendChild(d); let yp = null, dead = false;
  loadYT().then(() => { if (dead) return; yp = new YT.Player(d, { host: 'https://www.youtube-nocookie.com', videoId: src.yt, width: '100%', height: '100%',
    playerVars: { rel: 0, playsinline: 1, modestbranding: 1, start: src.start || 0 },
    events: { onStateChange: e => { if (e.data === 0 && onState) onState('end'); }, onError: () => onState && onState('err') } }); }).catch(() => onState && onState('err'));
  const ok = f => yp && typeof yp[f] === 'function';
  return Object.assign(o, { t: () => ok('getCurrentTime') ? yp.getCurrentTime() || 0 : 0, play: () => ok('playVideo') && yp.playVideo(), pause: () => ok('pauseVideo') && yp.pauseVideo(), seek: x => ok('seekTo') && yp.seekTo(x, true),
    kill: () => { dead = true; try { if (yp && yp.destroy) yp.destroy(); } catch (e) { } box.innerHTML = ''; } });
}
const fmtMS = x => { x = Math.max(0, Math.round(x || 0)); const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s2 = x % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s2).padStart(2, '0'); };
const parseMS = t => { const m = /^\s*(\d{1,3})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*$/.exec(String(t || '')); if (!m) return NaN; const a = [m[1], m[2], m[3]].filter(x => x !== undefined).map(Number); return a.reduce((x, y) => x * 60 + y, 0); };
/* Petit bac : le mot existe-t-il dans le Wiktionnaire de la langue ? (requête groupée, variantes de casse) */
async function wikFind(lang, words) {
  const found = new Set(); if (!words.length) return found;
  const V = new Map(); words.forEach(w => { const lo = w.toLowerCase(); V.set(w, [...new Set([w, lo, lo.charAt(0).toUpperCase() + lo.slice(1)])]); });
  const titles = [...new Set([...V.values()].flat())].slice(0, 50);
  const r = await fetch(`https://${lang}.wiktionary.org/w/api.php?action=query&format=json&origin=*&titles=${encodeURIComponent(titles.join('|'))}`); if (!r.ok) throw new Error(r.status);
  const q = (await r.json()).query || {}, norm = {}; (q.normalized || []).forEach(n => { norm[n.from] = n.to; });
  const ok = new Set(Object.values(q.pages || {}).filter(p => !('missing' in p) && !('invalid' in p)).map(p => p.title));
  V.forEach((vs, w) => { if (vs.some(v => ok.has(norm[v] || v))) found.add(w); });
  return found;
}
const GRP_COLS = ['gelb', 'blau', 'gruen', 'orange', 'pink', 'gris1', 'blanc']; // couleurs des groupes (texte noir partout)
/* v1.81.3 : dictaphone, téléchargement en MP3 (lamejs, vendor/lame.min.js chargé au clic) ou WAV (Tony 8.12 : le webm ne s'ouvre pas partout) */
async function audioConvert(blob, fmt) {
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  let buf; try { buf = await ac.decodeAudioData(await blob.arrayBuffer()); } finally { try { ac.close(); } catch (e) { } }
  const n = buf.length, ch = buf.numberOfChannels, mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  const pcm = new Int16Array(n); for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, mono[i])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7FFF; }
  const rate = buf.sampleRate;
  if (fmt === 'wav') {
    const v = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, pcm[i], true);
    return new Blob([v.buffer], { type: 'audio/wav' });
  }
  const L = await loadVendor('lame.min.js', 'lamejs'), enc = new L.Mp3Encoder(1, rate, 96), out = [];
  for (let i = 0; i < n; i += 1152) { const m = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (m.length) out.push(m); }
  const f = enc.flush(); if (f.length) out.push(f);
  return new Blob(out, { type: 'audio/mpeg' });
}
/* Dictaphone : petite base IndexedDB locale */
const AudioDB = (() => {
  const db = () => new Promise((res, rej) => { const r = indexedDB.open('didac-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction('clips', mode), q = fn(t.objectStore('clips')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }));
  return { put: c => tx('readwrite', s => s.put(c)), get: id => tx('readonly', s => s.get(id)), del: id => tx('readwrite', s => s.delete(id)) };
})();
let HOME = !STUDENT_PAGE; // le site s'ouvre sur l'accueil (jamais sur la page élève)
let STUDENT = null; // mode élève : id du cours ouvert seul (voir enterStudent)
let SPACE = null; // page élève : espace créatif de l'élève (cours own-…, voir openSpace)
const STUDENT_TOOLS = ['text', 'mind', 'draw', 'image', 'sticker', 'pdf', 'embed', 'flash', 'exo', 'timer', 'stopwatch', 'pomodoro', 'dice', 'calc', 'qr', 'random', 'bac', 'story', 'kanban', 'plan', 'rec', 'jeo', 'guess'];
/* v1.81 (Tony) : on parcourt les pages d'UN cours à la fois : « Page n / N » compte le cours ouvert,
   et en fin de cours on propose « Cours suivant » (début de cours : « Cours précédent ») */
function unitsOf(cid) {
  const c = courseById(cid); if (!c) return [];
  const idx = S.pages.map((p, i) => i).filter(i => S.pages[i].course === cid), L = chapsOf(c);
  if (!L.length) return [{ id: '', name: '', idx }];
  const U = L.map(h => ({ id: h.id, name: h.name, idx: idx.filter(i => S.pages[i].chap === h.id) }));
  const loose = idx.filter(i => !L.some(h => h.id === S.pages[i].chap)); if (loose.length) U.push({ id: '', name: T('chapNone'), idx: loose });
  return U.filter(u => u.idx.length);
}
function unitAt(i) { const p = S.pages[i]; if (!p) return { U: [], u: -1 }; const U = unitsOf(p.course); return { U, u: U.findIndex(x => x.idx.includes(i)) }; }
function goUnit(d) { const { U, u } = unitAt(S.current), t = U[u + d]; if (!t) return; S.current = t.idx[0]; save(); renderBoard(); renderTabs(); }
/* mode élève : barre « ‹ Précédente · Page 3 / 7 · Suivante › » en bas de l'écran */
function updStuNav() {
  let n = document.getElementById('stuNav');
  const { U, u } = unitAt(S.current), L = u >= 0 ? U[u].idx : [], k = L.indexOf(S.current), hasPrev = u > 0, hasNext = u >= 0 && u < U.length - 1;
  if ((!STUDENT && (HOME || (L.length < 2 && !hasPrev && !hasNext))) || k < 0) { if (n) n.remove(); return; } // prof : seulement s'il y a où aller
  if (!n) {
    n = document.createElement('nav'); n.id = 'stuNav'; document.body.appendChild(n);
    n.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b || b.disabled) return;
      const { U: UU, u: uu } = unitAt(S.current), LL = uu >= 0 ? UU[uu].idx : [], kk = LL.indexOf(S.current), d = +b.dataset.go, j = LL[kk + d];
      if (j !== undefined) { S.current = j; save(); renderBoard(); renderTabs(); } else if (UU[uu + d]) { S.current = d > 0 ? UU[uu + d].idx[0] : UU[uu + d].idx[UU[uu + d].idx.length - 1]; save(); renderBoard(); renderTabs(); } });
  }
  const slot = (!STUDENT || SPACE) && !(SPACE && innerWidth <= 640) && !document.body.classList.contains('dock-hidden') && !document.body.classList.contains('dock-away') ? document.getElementById('dockNav') : null;
  if (slot && n.parentElement !== slot) slot.appendChild(n); else if (!slot && n.parentElement !== document.body) document.body.appendChild(n);
  n.className = 'stu-nav' + (STUDENT && !SPACE ? '' : ' stu-nav--prof') + (slot ? ' stu-nav--dock' : ''); n.setAttribute('aria-label', T('pagesTitle'));
  const first = k <= 0, last = k >= L.length - 1;
  n.innerHTML = `<button class="btn btn--ghost" data-go="-1" ${first && !hasPrev ? 'disabled' : ''} title="${first && hasPrev ? esc(U[u - 1].name) : ''}">‹ ${first && hasPrev ? T('unitPrev') : T('prevPage')}</button>
    <span class="stu-n">${T('page')} ${k + 1} / ${L.length}</span>
    <button class="btn" data-go="1" ${last && !hasNext ? 'disabled' : ''} title="${last && hasNext ? esc(U[u + 1].name) : ''}">${last && hasNext ? T('unitNext') : T('nextPage')} ›</button>`;
}
let saveT = null, remoteRaw = null;
let applying = false; // reprise des données d'un autre onglet : on n'écrit rien pendant le réaffichage
function save(now) {
  if (applying) return true;
  clearTimeout(saveT);
  if (now) return LS.set(KEY, S); saveT = setTimeout(() => LS.set(KEY, S), 300); return true;
}
window.addEventListener('beforeunload', () => { if (remoteRaw === null) LS.set(KEY, S); }); // jamais par-dessus des données plus récentes d'un autre onglet

/* ---------- Langue ---------- */
const T = k => { const d = window.DIDAC_I18N[S.lang] || {}; return d[k] ?? window.DIDAC_I18N.fr[k] ?? k; };
const locale = () => ({ de: 'de-CH', en: 'en-GB', it: 'it-CH' }[S.lang] || 'fr-CH');
function applyStatic() {
  document.documentElement.lang = S.lang;
  document.title = T('appTitle');
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === S.lang));
  $('#btnClasses').innerHTML = `<span class="ico-on-rot">${ICON('class-lesson', 'blanc')}</span><span class="ico-on-white">${ICON('class-lesson')}</span><span class="lbl">${T('classes')}</span>`;
  $('#btnProf').innerHTML = `<span class="ico-on-rot">${ICON('graduation-cap', 'blanc')}</span><span class="ico-on-white">${ICON('graduation-cap')}</span><span class="lbl">${T('profSpace')}</span>`;
  $('#btnFull').innerHTML = `<span class="lbl">${document.fullscreenElement ? T('exitFull') : T('fullscreen')}</span>`;
  $('#btnFull').title = T('fullscreen');
  if ($('#dockShow')) applyDock();
  applySide(); applyHome();
}

/* ---------- Classes (partagées avec l'espace prof) ---------- */
const classById = id => S.classes.find(c => c.id === id);
function presentStudents(cls) {
  const p = S.presence[cls.id];
  const absent = p && p.date === todayISO() ? p.absent : [];
  return cls.students.filter(s => !absent.includes(s.id));
}
function toggleAbsent(classId, sid) { setPresence(classId, sid, isAbsent(classId, sid) ? 'P' : 'A'); }
function isAbsent(classId, sid) { const p = S.presence[classId]; return !!(p && p.date === todayISO() && p.absent.includes(sid)); }
// v1.81.6 : retards du jour (S.presence[c].late), les élèves en retard comptent comme présents (groupes, tirage)
function isLate(classId, sid) { const p = S.presence[classId]; return !!(p && p.date === todayISO() && Array.isArray(p.late) && p.late.includes(sid)); }
function presStatus(classId, sid) { return isAbsent(classId, sid) ? 'A' : isLate(classId, sid) ? 'L' : 'P'; }
function setPresence(classId, sid, k) {
  let p = S.presence[classId];
  if (!p || p.date !== todayISO()) p = S.presence[classId] = { date: todayISO(), absent: [], late: [] };
  if (!Array.isArray(p.late)) p.late = [];
  p.absent = p.absent.filter(x => x !== sid); p.late = p.late.filter(x => x !== sid);
  if (k === 'A') p.absent.push(sid); if (k === 'L') p.late.push(sid);
  save();
}
function classSelect(cur) {
  if (!S.classes.length) return `<span class="lbl-s">${T('noClass')}</span> <button class="btn btn--s btn--ghost" data-act="openClasses">${T('createClass')}</button>`;
  return `<select class="inp" data-role="cls" aria-label="${T('class')}">${S.classes.map(c => `<option value="${c.id}" ${c.id === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
}
function presenceChips(cls) {
  return `<div class="chips">${cls.students.map(s => `<button class="chip${isLate(cls.id, s.id) ? ' chip--late' : ''}" data-sid="${s.id}" aria-pressed="${!isAbsent(cls.id, s.id)}">${esc(s.name)}</button>`).join('')}</div>`;
}

/* ---------- Son ---------- */
let actx = null;
function beep(times = 3) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 0.45;
      o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.start(t0); o.stop(t0 + 0.4);
    }
  } catch (e) { /* pas de son */ }
}

/* ---------- Boucle d'horloge commune ---------- */
const tickers = new Set();
setInterval(() => tickers.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }), 200);

/* =====================================================================
   WIDGETS
   Chaque widget : { icon|glyph, w, h, init() → state, mount(body, wd, ctx) → cleanup }
   ===================================================================== */
// chiffres : on note le nombre de caractères (--nch) pour que la taille du texte tienne dans la largeur de l'outil
const setDigits = (el, txt) => { txt = String(txt); if (el.textContent !== txt) el.textContent = txt; el.style.setProperty('--nch', txt.length); };
const fmtHMS = (sec, forceH) => {
  sec = Math.max(0, Math.round(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60;
  return (hh || forceH) ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
};

// Créneaux Didac Bern (LA_Stundenplan SJ 2026/27) : base de l'horaire auto si aucun emploi du temps
const DIDAC_SLOTS = [['08:40', '09:20'], ['09:25', '10:05'], ['10:20', '11:00'], ['11:05', '11:45'], ['11:50', '12:30'], ['12:35', '13:30', 1], ['13:30', '14:10'], ['14:20', '15:00'], ['15:05', '15:45'], ['15:50', '16:30'], ['16:40', '17:20']].map(([s, e, brk]) => ({ s, e, brk: !!brk }));
/* ---------- Dessin : pinceaux et formes (rendu partagé : outil, aperçus) ---------- */
const DR_BRUSHES = ['pen', 'pencil', 'marker', 'hl', 'soft', 'calli', 'spray', 'eraser'];
const DR_SHAPES = ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'star'];
const DR_PAD = { hl: 3, marker: 1.6, soft: 2.4, spray: 4, eraser: 3, calli: 1.3 };
const DR_ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 3l14 8.5-6.2 1.3L16.5 20l-2.8 1.3-3.7-7.2L5 18.5z" fill="currentColor"/></svg>';
const DR_SG = { line: '<span class="dr-g">╱</span>', arrow: '<span class="dr-g">➜</span>', rect: '<span class="dr-g">▭</span>', ellipse: '<span class="dr-g">◯</span>', triangle: '<span class="dr-g">△</span>', star: '<span class="dr-g">☆</span>' };
function drRand(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// dessine un objet ; « scale » = pixels du canevas par unité de dessin
function drObj(g, o, scale, bb) {
  const t = o.tr || [0, 0, 0, 1], p = o.p, w = o.w;
  g.save(); g.setTransform(scale, 0, 0, scale, 0, 0);
  g.translate(bb.cx + t[0], bb.cy + t[1]); g.rotate(t[2]); g.scale(t[3], t[3]); g.translate(-bb.cx, -bb.cy);
  g.strokeStyle = g.fillStyle = o.c; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w;
  const path = () => { g.beginPath(); g.moveTo(p[0], p[1]); if (p.length === 2) { g.lineTo(p[0] + .01, p[1]); return; }
    for (let i = 2; i + 3 < p.length; i += 2) { const mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2; g.quadraticCurveTo(p[i], p[i + 1], mx, my); }
    g.lineTo(p[p.length - 2], p[p.length - 1]); };
  if (o.t === 's') {
    const b = o.b;
    if (b === 'eraser') { g.globalCompositeOperation = 'destination-out'; g.lineWidth = w * 3; path(); g.stroke(); }
    else if (b === 'pencil') { g.globalAlpha = .85; g.lineWidth = Math.max(1, w * .55); path(); g.stroke(); g.globalAlpha = .25; g.translate(.6, .4); g.lineWidth = Math.max(.6, w * .35); path(); g.stroke(); }
    else if (b === 'marker') { g.globalAlpha = .9; g.lineWidth = w * 1.6; g.lineCap = 'square'; g.lineJoin = 'bevel'; path(); g.stroke(); }
    else if (b === 'hl') { g.globalAlpha = .38; g.lineWidth = w * 3; g.lineCap = 'butt'; g.lineJoin = 'round'; path(); g.stroke(); }
    else if (b === 'soft') { g.globalAlpha = .55; g.shadowColor = o.c; g.shadowBlur = w * scale * t[3] * .9; g.lineWidth = w * 1.4; path(); g.stroke(); }
    else if (b === 'calli') { const nx = Math.cos(-Math.PI / 4) * w * .65, ny = Math.sin(-Math.PI / 4) * w * .65; g.beginPath();
      if (p.length === 2) { g.moveTo(p[0] - nx, p[1] - ny); g.lineTo(p[0] + nx, p[1] + ny); g.lineWidth = Math.max(1, w * .18); g.stroke(); }
      for (let i = 0; i + 3 < p.length; i += 2) { g.moveTo(p[i] - nx, p[i + 1] - ny); g.lineTo(p[i] + nx, p[i + 1] + ny); g.lineTo(p[i + 2] + nx, p[i + 3] + ny); g.lineTo(p[i + 2] - nx, p[i + 3] - ny); g.closePath(); }
      g.fill(); g.lineWidth = Math.max(.8, w * .12); g.stroke(); }
    else if (b === 'spray') { const R = drRand(o.sd || 7), rad = w * 2, n = Math.max(6, Math.round(w * 1.3)), d = Math.max(1, w / 7);
      for (let i = 0; i < p.length; i += 2) for (let j = 0; j < n; j++) { const a = R() * Math.PI * 2, r = rad * Math.sqrt(R()); g.fillRect(p[i] + Math.cos(a) * r, p[i + 1] + Math.sin(a) * r, d, d); } }
    else { path(); g.stroke(); }
  } else {
    let [x0, y0, x1, y1] = p; const k = o.k; g.beginPath();
    if (k === 'line') { g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    else if (k === 'arrow') { const ang = Math.atan2(y1 - y0, x1 - x0), hl = Math.max(12, w * 3.5), ex = x1 - Math.cos(ang) * hl * .6, ey = y1 - Math.sin(ang) * hl * .6;
      g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke(); g.beginPath();
      g.moveTo(x1, y1); g.lineTo(x1 - hl * Math.cos(ang - .45), y1 - hl * Math.sin(ang - .45)); g.lineTo(x1 - hl * Math.cos(ang + .45), y1 - hl * Math.sin(ang + .45)); g.closePath(); g.fill(); }
    else {
      if (k === 'rect') g.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      if (k === 'ellipse') g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
      if (k === 'triangle') { g.moveTo((x0 + x1) / 2, Math.min(y0, y1)); g.lineTo(Math.max(x0, x1), Math.max(y0, y1)); g.lineTo(Math.min(x0, x1), Math.max(y0, y1)); g.closePath(); }
      if (k === 'star') { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
        for (let i = 0; i < 10; i++) { const r = i % 2 ? .45 : 1, an = -Math.PI / 2 + i * Math.PI / 5, px = cx + rx * r * Math.cos(an), py = cy + ry * r * Math.sin(an); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }
      if (o.f) g.fill(); g.stroke();
    }
  }
  g.restore();
}
// petit aperçu d'un pinceau (menu, bouton)
function drPreview(c, brush, color) {
  if (!c) return; const g = c.getContext('2d'), W = c.width, H = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  if (brush === 'eraser') { g.fillStyle = '#fff'; g.strokeStyle = '#575757'; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(W / 2 - 12, H / 2 - 7, 24, 14, 3) : g.rect(W / 2 - 12, H / 2 - 7, 24, 14); g.fill(); g.stroke(); g.fillStyle = '#E8507A'; g.fillRect(W / 2 - 12, H / 2 - 7, 8, 14); return; }
  const p = []; for (let i = 0; i <= 12; i++) { const x = 4 + (W - 8) * i / 12; p.push(x, H / 2 + Math.sin(i / 12 * Math.PI * 2) * (H / 2 - 6)); }
  const o = { t: 's', b: brush, c: color === '#FFFFFF' ? '#575757' : color, w: { pen: 3, pencil: 4, marker: 3, hl: 4, soft: 3, calli: 5, spray: 3 }[brush] || 3, p, sd: 3 };
  let x0 = Infinity, x1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); }
  drObj(g, o, 1, { cx: (x0 + x1) / 2, cy: H / 2 });
}

// mots mêlés : grille carrée, mots → ↓ (et ↘ si diagonales), lettres de remplissage tirées des mots eux-mêmes
function searchLayout(words, diag) {
  const W = words.map((w, i) => ({ i, a: w.a })).sort((x, y) => y.a.length - x.a.length), long = W.length ? W[0].a.length : 5;
  const total = W.reduce((t, w) => t + w.a.length, 0), n = Math.min(15, Math.max(8, long, Math.ceil(Math.sqrt(total * 2.2))));
  const g = Array(n * n).fill(''), D = diag ? [[1, 0], [0, 1], [1, 1]] : [[1, 0], [0, 1]], placed = [];
  W.forEach(w => { const L = w.a.length;
    for (let t = 0; t < 300; t++) { const [dx, dy] = D[Math.floor(Math.random() * D.length)], x = Math.floor(Math.random() * (n - (dx ? L - 1 : 0))), y = Math.floor(Math.random() * (n - (dy ? L - 1 : 0)));
      if (x < 0 || y < 0) continue; const cells = Array.from({ length: L }, (_, k) => (y + dy * k) * n + x + dx * k);
      if (cells.every((c, k) => !g[c] || g[c] === w.a[k])) { cells.forEach((c, k) => { g[c] = w.a[k]; }); placed.push({ i: w.i, a: w.a, cells }); return; } } });
  const pool = W.map(w => w.a).join('') + 'ABCDEFGHIJKLMNOPRSTUV';
  return { n, g: g.map(c => c || pool[Math.floor(Math.random() * pool.length)]).join(''), words: placed.sort((x, y) => x.i - y.i), skip: words.length - placed.length };
}
const AVK = ['video', 'audio']; // vidéo / audio avec questions : même moteur
const EXO_KINDS = ['gap', 'order', 'table', 'match', 'memory', 'group', 'matrix', 'qcm', 'quiz', 'cross', 'search', 'hangman', 'wordle', 'sketch', 'pins', 'video', 'audio'];
const EXO_GLYPH = { gap: 'A_C', order: '1·2·3', table: '▦', match: '⇄', memory: '▣▣', group: '▤▤', matrix: '⊞', qcm: '☑', quiz: '✎', cross: '✚', search: 'A⌕', hangman: '_A_', pins: '◉ A', video: '▶ ?', audio: '♪ ?', wordle: '▩▩▢', sketch: '✎ ?' };
/* ---------- Mes exercices : bibliothèque d'exercices préparés à l'avance (S.exos, dans la sauvegarde) ----------
   élément = { id, title, tags: 'a, b', kind, state (état complet de l'outil Exercice), created, updated } */
S.exos = Array.isArray(S.exos) ? S.exos : [];
function exoClone(st, view) { const c = JSON.parse(JSON.stringify(st || {})); delete c.play; c.pick = false; c.view = view || 'edit'; return c; }
const exoTags = it => String(it.tags || '').split(',').map(x => x.trim()).filter(Boolean);
function exoTitle(it) { if (it.title && it.title.trim()) return it.title.trim(); const t = String((it.state && it.state.text) || '').replace(/https?:\/\/\S+/g, '').replace(/[*;|=]/g, ' ').replace(/\s+/g, ' ').trim(); return T('exo_' + (it.kind || 'gap')) + (t ? ' · ' + t.slice(0, 40) + (t.length > 40 ? '…' : '') : ''); }
function exoSaveNew(st, title, tags) { const it = { id: uid(), title: String(title || '').slice(0, 120), tags: String(tags || '').slice(0, 200), kind: st.kind || 'gap', state: exoClone(st), created: Date.now(), updated: Date.now() }; S.exos.unshift(it); if (!save(true)) { S.exos.shift(); alertBox(T('storageFull')); return null; } return it; }
function exoUse(it) { if (HOME) { HOME = false; applyHome(); renderBoard(); } addWidget('exo', exoClone(it.state, 'play')); }
// mode 'manage' (espace prof) : liste + éditeur ; mode 'pick' (depuis un outil Exercice) : enregistrer celui-ci ou en charger un
function exoLibrary(el, o) {
  o = o || {}; const ui = { q: '', kind: '', tag: '', edit: null }; let cleanup = null;
  const fmt = d => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  function list() {
    const all = S.exos, tags = [...new Set(all.flatMap(exoTags))].sort((a, b) => a.localeCompare(b)), kinds = EXO_KINDS.filter(k => all.some(it => it.kind === k));
    const q = ui.q.toLowerCase(), L = all.filter(it => (!ui.kind || it.kind === ui.kind) && (!ui.tag || exoTags(it).includes(ui.tag)) && (!q || (exoTitle(it) + ' ' + it.tags + ' ' + ((it.state && it.state.text) || '')).toLowerCase().includes(q)));
    return `${o.mode === 'pick' ? `<form class="exl-save" data-exl="saveform"><b>${T('exlSaveThis')}</b><div class="row"><input class="inp" name="title" maxlength="120" placeholder="${T('exlTitle')}" style="flex:2;min-width:160px"><input class="inp" name="tags" maxlength="200" placeholder="${T('exlTags')}" style="flex:1;min-width:120px"><button class="btn">${T('exlSave')}</button></div></form><h3 class="exl-h3">${T('exlLoad')}</h3>` : ''}
      <div class="row exl-bar"><input class="inp" type="search" data-exl="q" value="${esc(ui.q)}" placeholder="${T('search')}…" aria-label="${T('search')}" style="flex:1;min-width:140px">
        <select class="inp" data-exl="kind" aria-label="${T('exlType')}"><option value="">${T('exlAllTypes')}</option>${kinds.map(k => `<option value="${k}" ${k === ui.kind ? 'selected' : ''}>${T('exo_' + k)}</option>`).join('')}</select>
        ${tags.length ? `<select class="inp" data-exl="tag" aria-label="${T('exlTags')}"><option value="">${T('exlAllTags')}</option>${tags.map(t => `<option ${t === ui.tag ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
        ${o.mode === 'pick' ? '' : `<button class="btn" data-exl="new">+ ${T('exlNew')}</button>`}</div>
      ${L.length ? `<div class="exl-grid">${L.map(it => `<div class="exl-card"><div class="exl-top"><span class="ex-gl" aria-hidden="true">${EXO_GLYPH[it.kind] || '?'}</span><span class="lbl-s">${T('exo_' + it.kind)}</span><span style="flex:1"></span><span class="lbl-s">${fmt(it.updated || it.created)}</span></div>
          <b class="exl-t">${esc(exoTitle(it))}</b>${exoTags(it).length ? `<div class="exl-tags">${exoTags(it).map(t => `<button class="chip" data-exl="tagf" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
          <div class="row exl-acts">${o.mode === 'pick' ? `<button class="btn btn--s" data-exl="pick" data-id="${it.id}">${T('exlLoadHere')}</button>` : `<button class="btn btn--s" data-exl="use" data-id="${it.id}">${T('exlUse')}</button><button class="btn btn--s btn--ghost" data-exl="edit" data-id="${it.id}">${T('edit')}</button><button class="btn btn--s btn--ghost" data-exl="dup" data-id="${it.id}">${T('exlDup')}</button><span style="flex:1"></span><button class="w-x" data-exl="del" data-id="${it.id}" aria-label="${T('delete')}" title="${T('delete')}">×</button>`}</div></div>`).join('')}</div>`
        : `<p class="lbl-s exl-empty">${all.length ? T('exlNone') : T('exlEmpty')}</p>`}`;
  }
  function render() {
    if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
    const it = ui.edit && S.exos.find(x => x.id === ui.edit);
    if (!it) { ui.edit = null; el.innerHTML = list(); return; }
    el.innerHTML = `<div class="exl-ed"><div class="row"><button class="btn btn--ghost btn--s" data-exl="back">← ${T('exlMine')}</button><input class="inp" data-exl="title" value="${esc(it.title)}" maxlength="120" placeholder="${T('exlTitle')}" style="flex:2;min-width:160px"><input class="inp" data-exl="tags" value="${esc(it.tags)}" maxlength="200" placeholder="${T('exlTags')}" style="flex:1;min-width:120px"><button class="btn btn--s" data-exl="use" data-id="${it.id}">${T('exlUse')}</button></div>
      <div class="exl-box w-body"></div><p class="lbl-s">${T('exlAutoSave')}</p></div>`;
    const box = $('.exl-box', el); cleanup = WIDGETS.exo.mount(box, { id: 'exl-' + it.id, state: it.state }) || null;
    const touch = () => { it.kind = it.state.kind || it.kind; it.updated = Date.now(); };
    box.addEventListener('input', touch); box.addEventListener('click', () => setTimeout(() => { touch(); save(); }, 0));
  }
  el.addEventListener('input', e => { const k = e.target.dataset.exl; if (k === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; el.innerHTML = list(); const f = $('[data-exl=q]', el); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
    const it = ui.edit && S.exos.find(x => x.id === ui.edit); if (it && (k === 'title' || k === 'tags')) { it[k] = e.target.value.slice(0, k === 'title' ? 120 : 200); it.updated = Date.now(); save(); } });
  el.addEventListener('change', e => { const k = e.target.dataset.exl; if (k === 'kind' || k === 'tag') { ui[k] = e.target.value; render(); } });
  el.addEventListener('submit', e => { if (e.target.dataset.exl !== 'saveform') return; e.preventDefault(); const f = e.target; if (o.onSave) o.onSave(f.title.value.trim(), f.tags.value.trim()); });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-exl]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT' || b.tagName === 'FORM') return; const k = b.dataset.exl, it = b.dataset.id && S.exos.find(x => x.id === b.dataset.id);
    if (k === 'new') { const n = { id: uid(), title: '', tags: ui.tag || '', kind: 'gap', state: Object.assign(WIDGETS.exo.init(), { pick: true }), created: Date.now(), updated: Date.now() }; S.exos.unshift(n); save(); ui.edit = n.id; render(); return; }
    if (k === 'back') { const cur = S.exos.find(x => x.id === ui.edit); if (cur && !String(cur.state.text || '').trim() && !cur.title.trim() && !cur.state.pimg) S.exos = S.exos.filter(x => x !== cur); save(); ui.edit = null; render(); return; }
    if (k === 'tagf') { ui.tag = b.dataset.t; render(); return; }
    if (!it) return;
    if (k === 'edit') { ui.edit = it.id; render(); return; }
    if (k === 'use') { save(); if (o.onUse) o.onUse(it); return; }
    if (k === 'pick') { if (o.onPick) o.onPick(it); return; }
    if (k === 'dup') { const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.title = (exoTitle(it) + ' ' + T('exlCopy')).slice(0, 120); c.created = c.updated = Date.now(); S.exos.splice(S.exos.indexOf(it) + 1, 0, c); if (!save(true)) { S.exos = S.exos.filter(x => x !== c); alertBox(T('storageFull')); } render(); return; }
    if (k === 'del') confirmBox(T('exlDelQ').replace('{n}', esc(exoTitle(it))), T('delete')).then(ok => { if (!ok) return; S.exos = S.exos.filter(x => x !== it); save(); render(); });
  });
  render();
  return () => { if (cleanup) try { cleanup(); } catch (e) { } };
}
/* v1.81.1 : Mes listes de flashcards (S.lists) gérées dans l'espace prof, onglet Exercices (Tony 7.12) */
function listLibrary(el, o) {
  o = o || {}; const ui = { q: '', edit: null };
  const fmt = d => d ? new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const nm = l => (l.name || '').trim() || T('flashCards');
  function list() {
    const q = ui.q.toLowerCase(), L = S.lists.filter(l => !q || (nm(l) + ' ' + l.text).toLowerCase().includes(q));
    return `<div class="row exl-bar"><input class="inp" type="search" data-lsl="q" value="${esc(ui.q)}" placeholder="${T('search')}…" aria-label="${T('search')}" style="flex:1;min-width:140px"><button class="btn" data-lsl="new">+ ${T('lslNew')}</button></div>
      ${L.length ? `<div class="exl-grid">${L.map(l => { const C = listCards(l.text); return `<div class="exl-card"><div class="exl-top"><span class="ex-gl" aria-hidden="true">${ICON('cards')}</span><span class="lbl-s">${T('lslCards').replace('{n}', C.length)}</span><span style="flex:1"></span><span class="lbl-s">${fmt(l.updated || l.created)}</span></div>
          <b class="exl-t">${esc(nm(l))}</b><span class="lbl-s lsl-pv">${esc(C.slice(0, 4).map(c => c.f + (c.b ? ' → ' + c.b : '')).join(' · '))}${C.length > 4 ? ' …' : ''}</span>
          <div class="row exl-acts"><button class="btn btn--s" data-lsl="use" data-id="${l.id}">${T('exlUse')}</button><button class="btn btn--s btn--ghost" data-lsl="edit" data-id="${l.id}">${T('edit')}</button><button class="btn btn--s btn--ghost" data-lsl="dup" data-id="${l.id}">${T('lslDup')}</button><button class="btn btn--s btn--ghost" data-lsl="del" data-id="${l.id}">${T('delete')}</button></div></div>`; }).join('')}</div>`
        : `<p class="lbl-s exl-empty">${S.lists.length ? T('exlNone') : T('lslEmpty')}</p>`}`;
  }
  function render() {
    const l = ui.edit && listById(ui.edit);
    if (!l) { ui.edit = null; el.innerHTML = list(); return; }
    el.innerHTML = `<div class="exl-ed"><div class="row"><button class="btn btn--ghost btn--s" data-lsl="back">← ${T('lslMine')}</button><input class="inp" data-lsl="name" value="${esc(l.name || '')}" maxlength="120" placeholder="${T('listNamePh')}" aria-label="${T('listName')}" style="flex:1;min-width:160px"><span class="lbl-s" data-lsl="n">${T('lslCards').replace('{n}', listCards(l.text).length)}</span></div>
      <textarea class="inp lsl-txt" data-lsl="text" rows="14" placeholder="${esc(T('flashPh'))}" aria-label="${T('flashCards')}">${esc(l.text || '')}</textarea><p class="lbl-s">${T('exlAutoSave')}</p></div>`;
  }
  el.addEventListener('input', e => { const k = e.target.dataset.lsl;
    if (k === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; el.innerHTML = list(); const f = $('[data-lsl=q]', el); if (f) { f.focus(); f.setSelectionRange(pos, pos); } return; }
    const l = ui.edit && listById(ui.edit); if (!l) return;
    if (k === 'name') l.name = e.target.value.slice(0, 120);
    if (k === 'text') { l.text = e.target.value.slice(0, 50000); const n = $('[data-lsl=n]', el); if (n) n.textContent = T('lslCards').replace('{n}', listCards(l.text).length); }
    if (k === 'name' || k === 'text') { l.updated = Date.now(); save(); } });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-lsl]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'TEXTAREA') return; const k = b.dataset.lsl, l = b.dataset.id && listById(b.dataset.id);
    if (k === 'new') { const n = { id: uid(), name: '', text: '', created: Date.now(), updated: Date.now() }; S.lists.unshift(n); save(); ui.edit = n.id; render(); const i = $('[data-lsl=name]', el); if (i) i.focus(); return; }
    if (k === 'back') { const cur = listById(ui.edit); if (cur && !cur.text.trim() && !(cur.name || '').trim()) S.lists = S.lists.filter(x => x !== cur); save(); ui.edit = null; render(); return; }
    if (!l) return;
    if (k === 'edit') { ui.edit = l.id; render(); return; }
    if (k === 'use') { save(); if (o.onUse) o.onUse(l); return; }
    if (k === 'dup') { const c = { id: uid(), name: (nm(l) + ' ' + T('exlCopy')).slice(0, 120), text: l.text, created: Date.now(), updated: Date.now() }; S.lists.splice(S.lists.indexOf(l) + 1, 0, c); if (!save(true)) { S.lists = S.lists.filter(x => x !== c); alertBox(T('storageFull')); } render(); return; }
    if (k === 'del') confirmBox(T('lslDelQ').replace('{n}', esc(nm(l))), T('delete')).then(ok => { if (!ok) return;
      S.pages.forEach(p => (p.widgets || []).forEach(w => { const st = w.state; if (st && st.listId === l.id) { if (w.type === 'flash') st.text = l.text; st.listId = ''; } })); // les flashcards gardent une copie
      S.lists = S.lists.filter(x => x !== l); save(); render(); });
  });
  render();
  return () => { };
}
function listUse(l) { if (HOME) { HOME = false; applyHome(); renderBoard(); } addWidget('flash', { listId: l.id, text: '', view: 'play' }); }
const WIDGETS = {
  /* ----- Horloge ----- */
  clock: {
    icon: 'alarm-clock', w: 420, h: 300, sets: true, init: () => ({ sec: true, mode: 'both' }),
    mount(b, wd, ctx) {
      const st = wd.state; st.mode = st.mode || 'digital';
      const ticks = Array.from({ length: 60 }, (_, i) => { const a = i * 6 * Math.PI / 180, big = i % 5 === 0, r1 = big ? 40 : 43; return `<line x1="${50 + r1 * Math.sin(a)}" y1="${50 - r1 * Math.cos(a)}" x2="${50 + 46 * Math.sin(a)}" y2="${50 - 46 * Math.cos(a)}" stroke="${big ? '#000' : '#B2B2B2'}" stroke-width="${big ? 1.6 : .7}"/>`; }).join('');
      const nums = Array.from({ length: 12 }, (_, i) => { const n = i + 1, a = n * 30 * Math.PI / 180; return `<text x="${50 + 33 * Math.sin(a)}" y="${50 - 33 * Math.cos(a) + 3.2}" text-anchor="middle" font-size="9" font-weight="400">${n}</text>`; }).join('');
      b.innerHTML = `<div class="big clock-wrap" data-mode="${st.mode}"><svg class="clock-ana" viewBox="0 0 100 100" role="img" aria-label="${T('w_clock')}">
          <circle cx="50" cy="50" r="47" fill="#fff" stroke="#88004A" stroke-width="2.5"/>${ticks}${nums}
          <line data-h x1="50" y1="50" x2="50" y2="27" stroke="#000" stroke-width="3.2" stroke-linecap="round"/>
          <line data-m x1="50" y1="50" x2="50" y2="15" stroke="#000" stroke-width="2.2" stroke-linecap="round"/>
          <line data-s x1="50" y1="56" x2="50" y2="12" stroke="#88004A" stroke-width="1" stroke-linecap="round"/>
          <circle cx="50" cy="50" r="2.4" fill="#88004A"/></svg>
          <div class="clock-dig"><div class="digits clock-time"></div><div class="clock-date"></div></div></div>
        <div class="ctl w-set"><select class="inp" data-role="mode" aria-label="${T('display')}">${['digital', 'analog', 'both'].map(m => `<option value="${m}" ${st.mode === m ? 'selected' : ''}>${T('clk_' + m)}</option>`).join('')}</select>
          <label class="chk"><input type="checkbox" data-role="sec" ${st.sec ? 'checked' : ''}> ${T('showSeconds')}</label></div>`;
      const tm = $('.clock-time', b), dt = $('.clock-date', b), wrap = $('.clock-wrap', b);
      const hH = $('[data-h]', b), hM = $('[data-m]', b), hS = $('[data-s]', b);
      b.addEventListener('change', e => {
        if (e.target.dataset.role === 'sec') st.sec = e.target.checked;
        if (e.target.dataset.role === 'mode') { st.mode = e.target.value; wrap.dataset.mode = st.mode; }
        save(); upd();
      });
      function upd() {
        const d = new Date();
        const s = d.getSeconds(), m = d.getMinutes() + s / 60, hr = (d.getHours() % 12) + m / 60;
        hH.setAttribute('transform', `rotate(${hr * 30} 50 50)`); hM.setAttribute('transform', `rotate(${m * 6} 50 50)`);
        hS.setAttribute('transform', `rotate(${s * 6} 50 50)`); hS.style.display = st.sec ? '' : 'none';
        setDigits(tm, d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', second: wd.state.sec ? '2-digit' : undefined }));
        const ds = d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        dt.textContent = ds.charAt(0).toUpperCase() + ds.slice(1);
      }
      upd(); tickers.add(upd); return () => tickers.delete(upd);
    }
  },

  /* ----- Minuteur ----- */
  timer: {
    glyph: '5:00', w: 420, h: 300, compact: true, sets: true, init: () => ({ dur: 300, remaining: 300, endAt: null, compact: false }),
    mount(b, wd, ctx) {
      const st = wd.state;
      b.innerHTML = `<div class="timer-row"><span class="timer-rw"><svg class="timer-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="#DADADA" stroke-width="10"/><circle class="ring" cx="50" cy="50" r="42" fill="none" stroke="#88004A" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 50 50)"/></svg><button class="timer-play" data-act="go"></button></span><div class="big" data-role="main"></div></div>
        <div class="ctl full-only w-set">
          ${[1, 2, 5, 10, 15].map(m => `<button class="btn btn--s btn--ghost" data-m="${m}">${m} min</button>`).join('')}
        </div>
        <div class="ctl full-only" style="padding-top:0">
          <button class="btn btn--ghost w-set" data-act="minus" aria-label="−1 min">−1</button>
          <button class="btn btn--ghost" data-act="reset">${T('reset')}</button>
          <button class="btn btn--ghost w-set" data-act="plus" aria-label="+1 min">+1</button>
        </div>`;
      const main = $('[data-role=main]', b), ring = $('.ring', b), go = $('[data-act=go]', b);
      let editing = false, rang = false;
      const left = () => st.endAt ? Math.max(0, (st.endAt - Date.now()) / 1000) : st.remaining;
      function renderMain() {
        if (editing) return;
        const l = left();
        if (st.endAt === null && st.remaining <= 0 && st.dur > 0) {
          main.innerHTML = `<div><div class="digits timer-disp">00:00</div><div class="done-msg">${T('timeUp')}</div></div>`;
          if (st.compact) main.firstElementChild.onclick = () => setDur(st.dur);
        } else {
          const txt = fmtHMS(Math.ceil(l));
          main.innerHTML = `<div class="digits timer-disp" role="button" tabindex="0" style="--nch:${txt.length}" title="${st.compact ? T('clickToStart') : T('clickToEdit')}">${dispHTML(txt)}</div>`;
          const d = $('.timer-disp', main), act = st.compact ? toggle : edit;
          d.onclick = e => { if (!e.target.closest('.ta')) act(); };
          d.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === d) { e.preventDefault(); act(); } };
        }
      }
      /* chiffres un par un, avec une petite flèche ▲ au-dessus et ▼ au-dessous (au survol) :
         ▲ sur la dizaine des minutes = +10 min, ▼ sur les secondes = −1 s, etc. */
      function dispHTML(txt) {
        const steps = [1, 10, 60, 600, 3600, 36000]; let k = [...txt].filter(c => /\d/.test(c)).length;
        return [...txt].map(c => { if (!/\d/.test(c)) return `<span class="tc">${c}</span>`; const st2 = steps[Math.min(--k, 5)];
          return `<span class="td"><button type="button" class="ta ta--up" data-step="${st2}" tabindex="-1" aria-label="+${st2} s">▲</button><span class="tv">${c}</span><button type="button" class="ta ta--dn" data-step="-${st2}" tabindex="-1" aria-label="−${st2} s">▼</button></span>`; }).join('');
      }
      function setDisp(d, txt) {
        const tv = d.querySelectorAll('.tv'), digits = [...txt].filter(c => /\d/.test(c));
        if (tv.length !== digits.length || d.textContent.replace(/[▲▼]/g, '').length !== txt.length) { d.innerHTML = dispHTML(txt); d.style.setProperty('--nch', txt.length); return; }
        tv.forEach((x, i) => { if (x.textContent !== digits[i]) x.textContent = digits[i]; });
      }
      function bump(sec) {
        if (st.endAt) { st.endAt = Math.max(Date.now(), Math.min(Date.now() + 86399000, st.endAt + sec * 1000)); st.dur = Math.max(st.dur, left()); save(); upd(); return; }
        editing = false; setDur(Math.min(86399, Math.max(0, (st.remaining > 0 ? st.remaining : st.dur) + sec)));
      }
      function upd() {
        const l = left();
        if (st.endAt && l <= 0) { st.endAt = null; st.remaining = 0; save(); ctx.el.classList.add('is-done'); if (!rang) { rang = true; beep(); } renderMain(); }
        if (!editing) { const d = $('.timer-disp', main); if (d && st.endAt && d.querySelector('.tv')) setDisp(d, fmtHMS(Math.ceil(l))); }
        ring.setAttribute('stroke-dasharray', `${st.dur ? Math.min(100, l / st.dur * 100) : 0} 100`);
        const on = !!st.endAt; if (go.dataset.on !== String(on)) { go.dataset.on = on; go.innerHTML = on ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>'; go.title = on ? T('pause') : T('start'); go.setAttribute('aria-label', go.title); }
      }
      function toggle() {
        editing = false;
        if (st.endAt) { st.remaining = left(); st.endAt = null; }
        else { if (st.remaining <= 0) { st.remaining = st.dur; ctx.el.classList.remove('is-done'); rang = false; } if (st.remaining > 0) st.endAt = Date.now() + st.remaining * 1000; }
        save(); renderMain(); upd();
      }
      function setDur(sec) { st.dur = Math.max(0, sec); st.remaining = st.dur; st.endAt = null; rang = false; ctx.el.classList.remove('is-done'); save(); renderMain(); upd(); }
      function edit() {
        if (st.endAt) return;
        editing = true;
        const l = Math.round(st.remaining || st.dur);
        main.innerHTML = `<form class="timer-edit"><input class="inp" type="number" min="0" max="599" value="${Math.floor(l / 60)}" aria-label="min"> : <input class="inp" type="number" min="0" max="59" value="${l % 60}" aria-label="s"> <button class="btn">OK</button></form>`;
        const f = $('form', main); $('input', f).select();
        f.onsubmit = e => { e.preventDefault(); const [m, s] = [...f.querySelectorAll('input')].map(i => parseInt(i.value || 0, 10)); editing = false; setDur(m * 60 + s); };
      }
      b.addEventListener('click', e => {
        const ta = e.target.closest('.ta'); if (ta) { e.stopPropagation(); bump(+ta.dataset.step); return; }
        const m = e.target.closest('[data-m]'); if (m) { editing = false; setDur(+m.dataset.m * 60); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'go') toggle();
        if (a.dataset.act === 'reset') { editing = false; setDur(st.dur); }
        if (a.dataset.act === 'plus' || a.dataset.act === 'minus') {
          const d = a.dataset.act === 'plus' ? 60 : -60;
          if (st.endAt) { st.endAt = Math.max(Date.now(), st.endAt + d * 1000); st.dur = Math.max(st.dur, left()); }
          else { setDur(Math.max(0, (st.remaining > 0 ? st.remaining : st.dur) + d)); return; }
          save(); upd();
        }
      });
      if (st.endAt === null && st.remaining <= 0 && st.dur > 0) ctx.el.classList.add('is-done');
      renderMain(); upd(); tickers.add(upd); return () => tickers.delete(upd);
    }
  },

  /* ----- Horaire auto : enchaînement cours → pause → cours, calé sur l'heure ----- */
  schedule: {
    icon: 'arrow-roadmap', w: 460, h: 380, compact: true, sets: true, init: () => ({ mode: 'mine', sound: true, picked: [], compact: false }),
    mount(b, wd, ctx) {
      const st = wd.state; let lastKey = null;
      const toMin = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
      const fmtT = sec => fmtHMS(Math.max(0, Math.ceil(sec)), sec >= 3600);
      function segments(now) {
        const sched = S.schedule || { slots: DIDAC_SLOTS, cells: {} };
        const day = now.getDay();
        // mode « créneaux choisis » : les créneaux cliqués par le prof, tous les jours, sans emploi du temps
        if (st.mode === 'pick') return withPauses(sched, sched.slots.map((sl, i) => ({ sl, i })).filter(({ sl, i }) => !sl.brk && (st.picked || []).includes(i))
          .map(({ sl }) => ({ type: 'lesson', s: toMin(sl.s), e: toMin(sl.e), label: T('lesson') })));
        if (day < 1 || day > 5) return [];
        const iso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, once = sched.once || {};
        const cellOf = i => once[iso + '|' + i] || (sched.cells || {})[day + '-' + i];
        const hasMine = sched.slots.some((sl, i) => !sl.brk && cellOf(i));
        const mode = st.mode === 'mine' && (Object.keys(sched.cells || {}).length || Object.keys(once).length) ? 'mine' : 'all';
        if (mode === 'mine' && !hasMine) return [];
        const L = sched.slots.map((sl, i) => ({ sl, i })).filter(({ sl, i }) => !sl.brk && (mode === 'all' || cellOf(i)))
          .map(({ sl, i }) => { const c = cellOf(i); return { type: 'lesson', s: toMin(sl.s), e: toMin(sl.e), label: c ? [c.subject, c.cls].filter(Boolean).join(' · ') || T('lesson') : T('lesson'), room: c && c.room, color: c && c.color }; });
        return withPauses(sched, L);
      }
      function withPauses(sched, L) {
        const out = [];
        L.forEach((seg, k) => {
          out.push(seg); const nx = L[k + 1];
          if (nx && nx.s > seg.e) {
            const lunch = sched.slots.some(sl => sl.brk && toMin(sl.s) < nx.s && toMin(sl.e) > seg.e);
            out.push({ type: 'pause', s: seg.e, e: nx.s, label: lunch ? T('lunch') : T('pauseLbl') });
          }
        });
        return out;
      }
      const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      function upd() {
        const now = new Date(); const nowM = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
        const segs = segments(now);
        let cur = segs.findIndex(sg => nowM >= sg.s && nowM < sg.e), state;
        if (!segs.length) state = 'none'; else if (cur >= 0) state = 'run'; else if (nowM < segs[0].s) state = 'before'; else state = 'after';
        const seg = cur >= 0 ? segs[cur] : null, next = state === 'before' ? segs[0] : (cur >= 0 ? segs[cur + 1] : null);
        const key = state + ':' + cur;
        if (lastKey !== null && key !== lastKey && st.sound && (state === 'run' || state === 'after')) beep(seg && seg.type === 'pause' ? 2 : 3);
        const changed = key !== lastKey; lastKey = key;
        ctx.el.classList.toggle('is-pause', !!(seg && seg.type === 'pause') || state === 'before');
        const left = seg ? (seg.e - nowM) * 60 : state === 'before' ? (segs[0].s - nowM) * 60 : 0;
        const pct = seg ? Math.min(100, (seg.e - nowM) / (seg.e - seg.s) * 100) : 0;
        if (changed || !$('.sch-main', b)) {
          const title = state === 'none' ? T('noLessonToday') : state === 'after' ? T('dayOver') : state === 'before' ? T('beforeFirst') : seg.label;
          b.innerHTML = `<div class="timer-row"><svg class="timer-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="#DADADA" stroke-width="10"/><circle class="ring" cx="50" cy="50" r="42" fill="none" stroke="#88004A" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 50 50)"/></svg>
            <div class="big sch-main"><div><div class="sch-kind">${seg ? (seg.type === 'pause' ? T('pauseLbl') : T('lesson')) + ` · ${hhmm(seg.s)}–${hhmm(seg.e)}` : ''}</div><div class="sch-title">${esc(title)}</div>
              ${state === 'run' || state === 'before' ? `<div class="digits sch-left"></div>` : ''}
              ${next ? `<div class="sch-next">${T('nextUp')} ${esc(next.type === 'pause' ? next.label : next.label)} · ${hhmm(next.s)}${next.room ? ' · ' + T('room') + ' ' + esc(next.room) : ''}</div>` : ''}</div></div></div>
            <ol class="sch-list full-only">${segs.map((sg, k) => `<li class="${k === cur ? 'is-cur' : ''} ${sg.type === 'pause' ? 'is-p' : ''} ${sg.e <= nowM ? 'is-past' : ''}"><span>${hhmm(sg.s)}–${hhmm(sg.e)}</span><span>${esc(sg.label)}</span></li>`).join('')}</ol>
            <div class="ctl full-only w-set"><select class="inp" data-role="mode" aria-label="${T('display')}"><option value="mine" ${st.mode === 'mine' ? 'selected' : ''}>${T('schMine')}</option><option value="all" ${st.mode === 'all' ? 'selected' : ''}>${T('schAll')}</option><option value="pick" ${st.mode === 'pick' ? 'selected' : ''}>${T('schPick')}</option></select>
              <label class="chk"><input type="checkbox" data-role="sound" ${st.sound ? 'checked' : ''}> ${T('sound')}</label></div>
            ${st.mode === 'mine' && !Object.keys((S.schedule || {}).cells || {}).length ? `<div class="hint full-only w-set">${T('schHint')}</div>` : ''}
            ${st.mode === 'pick' ? `<div class="sch-pick full-only w-set" role="group" aria-label="${T('schPick')}"><span class="lbl-s">${T('schPickHint')}</span>${(S.schedule || { slots: DIDAC_SLOTS }).slots.map((sl, i) => sl.brk ? '' : `<button class="sch-slot" data-slot="${i}" aria-pressed="${(st.picked || []).includes(i)}">${sl.s}–${sl.e}</button>`).join('')}</div>` : ''}`;
        }
        const lf = $('.sch-left', b); if (lf) setDigits(lf, fmtT(left));
        const ring = $('.ring', b); if (ring) ring.setAttribute('stroke-dasharray', `${pct} 100`);
      }
      b.addEventListener('change', e => {
        if (e.target.dataset.role === 'mode') { st.mode = e.target.value; lastKey = null; save(); b.innerHTML = ''; upd(); }
        if (e.target.dataset.role === 'sound') { st.sound = e.target.checked; save(); }
      });
      b.addEventListener('click', e => {
        const sb = e.target.closest('[data-slot]'); if (!sb) return;
        const i = +sb.dataset.slot; st.picked = st.picked || [];
        st.picked = st.picked.includes(i) ? st.picked.filter(x => x !== i) : [...st.picked, i].sort((a, c) => a - c);
        save(); b.innerHTML = ''; lastKey = null; upd();
      });
      const onSched = () => { b.innerHTML = ''; lastKey = null; upd(); };
      window.addEventListener('didac-schedule', onSched);
      upd(); tickers.add(upd);
      return () => { tickers.delete(upd); window.removeEventListener('didac-schedule', onSched); };
    }
  },

  /* ----- Chronomètre ----- */
  stopwatch: {
    glyph: '0:00', w: 400, h: 280, init: () => ({ start: null, acc: 0, laps: [] }),
    mount(b, wd) {
      const st = wd.state;
      b.innerHTML = `<div class="big"><div class="digits sw-disp"></div></div><ol class="sw-laps"></ol>
        <div class="ctl"><button class="btn" data-act="go"></button><button class="btn btn--ghost" data-act="lap">${T('lap')}</button><button class="btn btn--ghost" data-act="reset">${T('reset')}</button></div>`;
      const disp = $('.sw-disp', b), laps = $('.sw-laps', b), go = $('[data-act=go]', b);
      const el = () => st.acc + (st.start ? Date.now() - st.start : 0);
      const fmt = ms => { const t = Math.floor(ms / 100); const ds = t % 10, s = Math.floor(t / 10); return fmtHMS(s) + '.' + ds; };
      function renderLaps() { laps.innerHTML = st.laps.map((l, i) => `<li><span>${T('lap')} ${i + 1}</span><span>${fmt(l)}</span></li>`).reverse().join(''); }
      function upd() { setDigits(disp, fmt(el())); go.textContent = st.start ? T('pause') : T('start'); }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'go') { if (st.start) { st.acc = el(); st.start = null; } else st.start = Date.now(); }
        if (a.dataset.act === 'lap' && el() > 0) { st.laps.push(el()); renderLaps(); }
        if (a.dataset.act === 'reset') { st.start = null; st.acc = 0; st.laps = []; renderLaps(); }
        save(); upd();
      });
      renderLaps(); upd(); tickers.add(upd); return () => tickers.delete(upd);
    }
  },

  /* ----- Pomodoro : travail / pause, grande pause après N cycles ----- */
  pomodoro: {
    glyph: '25', w: 420, h: 340, sets: true, init: () => ({ work: 25, short: 5, long: 15, every: 4, phase: 'work', endAt: null, remaining: 1500, done: 0, sound: true, edit: false }),
    mount(b, wd, ctx) {
      const st = wd.state, PH = ['work', 'short', 'long'];
      const lim = (v, a, z, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(a, Math.min(z, v)) : d; };
      const durOf = ph => 60 * (st[ph] || 1);
      st.work = lim(st.work, 1, 120, 25); st.short = lim(st.short, 1, 60, 5); st.long = lim(st.long, 1, 90, 15); st.every = lim(st.every, 1, 12, 4); st.done = lim(st.done, 0, 9999, 0);
      if (!PH.includes(st.phase)) st.phase = 'work'; if (!Number.isFinite(+st.remaining)) st.remaining = durOf(st.phase);
      const left = () => st.endAt ? Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) : st.remaining;
      function next(skip) {
        if (st.phase === 'work') { if (!skip) st.done++; st.phase = !skip && st.done % st.every === 0 ? 'long' : 'short'; } else st.phase = 'work';
        st.remaining = durOf(st.phase); if (st.endAt) st.endAt = Date.now() + st.remaining * 1000; save(); render();
      }
      function render() {
        if (st.edit) {
          b.innerHTML = `<div class="pomo-edit">${[['work', 'pomoWork', 120], ['short', 'pomoShort', 60], ['long', 'pomoLong', 90], ['every', 'pomoEvery', 12]].map(([k, l, z]) => `<label class="field"><span>${T(l)}</span><input class="inp" type="number" inputmode="numeric" min="1" max="${z}" data-k="${k}" value="${st[k]}"></label>`).join('')}
            <label class="chk"><input type="checkbox" data-k="sound" ${st.sound ? 'checked' : ''}> ${T('pomoSound')}</label></div>
            <div class="ctl"><button class="btn" data-act="ok">${T('ok')}</button></div>`; return;
        }
        const cyc = st.every, inSet = st.phase === 'long' && st.done ? cyc : st.done % cyc, lab = T('pomoDone').replace('{n}', st.done);
        b.innerHTML = `<div class="pomo pomo--${st.phase}"><div class="pomo-ph">${T('pomo_' + st.phase)}</div>
          <div class="big"><div class="digits pomo-disp"></div></div>
          <div class="pomo-tom" title="${lab}" aria-label="${lab}">${Array.from({ length: cyc }, (_, i) => `<span class="${i < inSet ? 'on' : ''}">${i < inSet ? '🍅' : ''}</span>`).join('')}<b>${st.done}</b></div></div>
          <div class="ctl"><button class="btn" data-act="go"></button><button class="btn btn--ghost" data-act="skip" title="${T('pomoSkipHint')}" aria-label="${T('pomoSkip')}"><span class="pomo-l">${T('pomoSkip')} </span>⏭︎</button><button class="btn btn--ghost" data-act="reset" title="${T('reset')}" aria-label="${T('reset')}"><span class="pomo-i" aria-hidden="true">↺︎</span><span class="pomo-l">${T('reset')}</span></button></div>`;
        upd();
      }
      function upd() {
        if (st.edit) return;
        if (st.endAt && Date.now() >= st.endAt) { if (st.sound) beep(st.phase === 'work' ? 3 : 2); next(false); return; }
        const d = b.querySelector('.pomo-disp'), g = b.querySelector('[data-act=go]'); if (!d) return;
        const l = left(); setDigits(d, `${pad(Math.floor(l / 60))}:${pad(l % 60)}`); g.textContent = st.endAt ? T('pause') : T('start');
      }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act;
        if (act === 'go') { if (st.endAt) { st.remaining = left(); st.endAt = null; } else st.endAt = Date.now() + left() * 1000; }
        if (act === 'skip') { next(true); return; }
        if (act === 'reset') { st.endAt = null; st.phase = 'work'; st.done = 0; st.remaining = durOf('work'); }
        if (act === 'edit') st.edit = !st.edit;
        if (act === 'ok') {
          b.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k; if (k === 'sound') st.sound = i.checked; else st[k] = lim(i.value, 1, { work: 120, short: 60, long: 90, every: 12 }[k], st[k]); });
          st.edit = false; if (!st.endAt) st.remaining = durOf(st.phase);
        }
        save(); render();
      });
      ctx.onSets = () => { if (st.edit) { const ok = b.querySelector('[data-act=ok]'); if (ok) { ok.click(); return; } } st.edit = true; save(); render(); };
      render(); tickers.add(upd); return () => tickers.delete(upd);
    }
  },

  /* ----- Nom au hasard ----- */
  random: {
    icon: 'user-single-neutral-male', w: 460, h: 320, sets: true, init: () => ({ classId: null, noRepeat: true, drawn: [], last: null, view: 'draw', list: '' }),
    mount(b, wd) {
      const st = wd.state; if (st.list === undefined) st.list = '';
      const isList = () => st.classId === '__list';
      if (!isList() && !classById(st.classId)) st.classId = S.classes[0] ? S.classes[0].id : '__list';
      let spinning = null;
      // éléments tirables : élèves présents de la classe, ou lignes de la liste libre
      const items = () => isList() ? st.list.split('\n').map(x => x.trim()).filter(Boolean).map((name, i) => ({ id: 'L' + i + ':' + name, name }))
        : presentStudents(classById(st.classId));
      const srcSelect = () => `<select class="inp" data-role="cls" aria-label="${T('source')}">${S.classes.map(c => `<option value="${c.id}" ${c.id === st.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__list" ${isList() ? 'selected' : ''}>${T('freeList')}</option></select>`;
      function render() {
        const all = items();
        const pool = all.filter(s => !st.noRepeat || !st.drawn.includes(s.id));
        const lastS = all.find(s => s.id === st.last) || (isList() ? null : (classById(st.classId) || { students: [] }).students.find(s => s.id === st.last));
        const sideBtn = isList() ? `<button class="btn btn--s btn--ghost" data-act="view">${st.view === 'edit' ? T('back') : T('editList')}</button>`
          : `<button class="btn btn--s btn--ghost" data-act="view">${st.view === 'draw' ? T('presence') : T('back')}</button>`;
        const head = `<div class="ctl">${srcSelect()}<label class="chk"><input type="checkbox" data-role="norep" ${st.noRepeat ? 'checked' : ''}> ${T('noRepeat')}</label>${sideBtn}</div>`;
        if (isList() && (st.view === 'edit' || !all.length)) {
          b.innerHTML = `${head}<textarea class="inp rn-list" data-role="list" placeholder="${T('freeListPh')}" aria-label="${T('freeList')}">${esc(st.list)}</textarea>
            <div class="ctl"><button class="btn" data-act="listOk">${T('ok')}</button><span class="lbl-s">${T('nItems').replace('{n}', all.length)}</span></div>`;
          return;
        }
        if (!isList() && st.view === 'presence') { b.innerHTML = `${head}<div class="hint" style="padding-top:4px">${T('presenceHint')}</div><div class="panel-sub">${presenceChips(classById(st.classId))}</div>`; return; }
        b.innerHTML = `${head.replace('class="ctl"', 'class="ctl w-set"')}<div class="big"><div><div class="rn-name">${lastS ? esc(lastS.name) : '?'}</div>
            <div class="rn-count">${st.noRepeat ? T(isList() ? 'remainingItems' : 'remaining').replace('{n}', pool.length) : T(isList() ? 'nItems' : 'presentCount').replace('{n}', all.length)}</div></div></div>
          <div class="ctl"><button class="btn" data-act="draw" ${all.length ? '' : 'disabled'}>${pool.length || !st.noRepeat ? T('draw') : T('restart')}</button>
            ${st.noRepeat ? `<button class="btn btn--ghost" data-act="restart">${T('restart')}</button>` : ''}</div>`;
      }
      b.addEventListener('change', e => {
        if (e.target.dataset.role === 'cls') { st.classId = e.target.value; st.drawn = []; st.last = null; st.view = 'draw'; save(); render(); }
        if (e.target.dataset.role === 'norep') { st.noRepeat = e.target.checked; st.drawn = []; save(); render(); }
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'list') { st.list = e.target.value; save(); const n = $('.ctl .lbl-s', b); if (n) n.textContent = T('nItems').replace('{n}', items().length); } });
      b.addEventListener('click', e => {
        const chip = e.target.closest('.chip'); if (chip) { toggleAbsent(st.classId, chip.dataset.sid); chip.setAttribute('aria-pressed', !isAbsent(st.classId, chip.dataset.sid)); return; }
        const a = e.target.closest('[data-act]'); if (!a || spinning) return;
        if (a.dataset.act === 'view') { st.view = st.view === 'draw' ? (isList() ? 'edit' : 'presence') : 'draw'; save(); render(); }
        if (a.dataset.act === 'listOk') { st.view = 'draw'; st.drawn = []; st.last = null; save(); render(); }
        if (a.dataset.act === 'restart') { st.drawn = []; st.last = null; save(); render(); }
        if (a.dataset.act === 'draw') {
          const all = items(); if (!all.length) return;
          const pool = all.filter(s => !st.noRepeat || !st.drawn.includes(s.id));
          if (!pool.length) { st.drawn = []; save(); render(); return; }
          const pick = pool[Math.floor(Math.random() * pool.length)];
          const nameEl = $('.rn-name', b); nameEl.classList.add('is-spin'); let n = 0;
          spinning = setInterval(() => {
            nameEl.textContent = all[Math.floor(Math.random() * all.length)].name;
            if (++n > 14) { clearInterval(spinning); spinning = null; st.last = pick.id; if (st.noRepeat) st.drawn.push(pick.id); save(); render(); }
          }, 70);
        }
      });
      render();
      return () => { if (spinning) clearInterval(spinning); };
    }
  },
  /* ----- Flashcards : une ligne = une carte (« recto ; verso »), recto seul ou recto-verso ----- */
  flash: {
    icon: 'cards', w: 520, h: 360, big: true, init: () => ({ text: '', listId: '', mode: 'rv', reverse: false, shuffle: true, view: 'edit', order: [], pos: 0, known: [], flipped: false }),
    mount(b, wd) {
      const st = wd.state; if (st.listId && !listById(st.listId)) st.listId = '';
      const L0 = () => listById(st.listId);
      const txt = () => L0() ? L0().text : st.text;
      const cards = () => listCards(txt());
      // images des cartes : avec la liste (partagée par les outils) ou dans l'outil ; clé = recto de la carte
      const imgs = () => { const o = L0() || st; if (!Array.isArray(o.imgs)) o.imgs = []; return o.imgs; };
      const imgOf = k => imgs().find(x => x.k === k) || null;
      // fenêtre « Images » : une ligne par carte ; + Image / Changer ouvre la recherche, puis on revient ici
      function imgMgr() {
        const C = cards(); if (!C.length) { alertBox(T('fcImgNoCards')); return; }
        openDlg(`<h2>${T('fcImages')}</h2><p class="lbl-s" style="margin-top:0">${T('fcImgMgrHint')}</p><div class="fc-il">${C.slice(0, 200).map((c, i) => { const im = imgOf(c.f); return `<div class="fc-ir">${im ? `<img class="fc-ith" src="${esc(im.src)}" alt="" referrerpolicy="no-referrer">` : '<span class="fc-ith fc-ith--none"></span>'}<span class="fc-it">${esc(c.f)}${c.b ? ` <span class="lbl-s">· ${esc(c.b)}</span>` : ''}</span>
            <button class="btn btn--ghost btn--s" data-img="${i}">${im ? T('fcImgChange') : '+ ' + T('fcImgAdd')}</button>${im ? `<button class="btn btn--ghost btn--s" data-img-del="${i}" aria-label="${T('delete')}">×</button>` : ''}</div>`; }).join('')}</div>
          <div class="row row--end"><button class="btn" data-act="closeDlg">${T('close')}</button></div>`, body => {
          body.querySelectorAll('img.fc-ith').forEach(i => i.onerror = () => i.replaceWith(Object.assign(document.createElement('span'), { className: 'fc-ith fc-ith--none' })));
          body.onclick = e => {
            const ib = e.target.closest('[data-img]'); if (ib) { const c = C[+ib.dataset.img]; if (c) imgPicker(c.f, im => { setImg(c.f, im); imgMgr(); }, imgMgr); return; }
            const idl = e.target.closest('[data-img-del]'); if (idl) { const c = C[+idl.dataset.imgDel]; if (c) { setImg(c.f, null); imgMgr(); } }
          };
        });
      }
      const setImg = (k, im) => { const a = imgs(), i = a.findIndex(x => x.k === k); if (i >= 0) a.splice(i, 1); if (im) a.push(Object.assign({ k }, im)); save(); render(); };
      const listBar = () => `<div class="ctl fc-lists"><select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${S.lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
        ${L0() ? `<button class="btn btn--ghost btn--s" data-act="lsRen">${T('rename')}</button><button class="btn btn--ghost btn--s" data-act="lsDel">${T('delete')}</button><span class="lbl-s">${T('listShared')}</span>`
          : `<button class="btn btn--ghost btn--s" data-act="lsSave" ${st.text.trim() ? '' : 'disabled'}>${T('listSave')}</button>`}
        <span class="fc-csv"><button class="btn btn--s" data-act="imgMgr" title="${T('fcImgMgrHint')}">${T('fcImages')} (${cards().filter(c => imgOf(c.f)).length}/${cards().length})</button><label class="btn btn--s" title="${T('csvFlashHint')}">${T('flashCsvBtn')}<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden data-role="csv"></label>
        <button class="btn btn--ghost btn--s" data-act="csvTpl" title="${T('csvFlashTplHint')}">${T('csvTemplate')}</button></span></div>`;
      function askName(title, val, done) {
        openDlg(`<h2>${title}</h2><label class="field"><span>${T('listName')}</span><input class="inp" id="lsName" value="${esc(val)}" placeholder="${T('listNamePh')}"></label>
          <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="lsOk">${T('save')}</button></div>`, body => {
          const i = $('#lsName', body); i.focus(); i.select();
          const ok = () => { const n = i.value.trim(); if (!n) { i.focus(); return; } closeDlg(); done(n); };
          $('#lsOk', body).onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
        });
      }
      function deal() {
        const n = cards().length; st.order = [...Array(n).keys()];
        if (st.shuffle) for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st.order[i], st.order[j]] = [st.order[j], st.order[i]]; }
        st.pos = 0; st.known = []; st.flipped = false;
      }
      const left = () => st.order.filter(i => !st.known.includes(i));
      /* v1.67 : mode « Aimants à mots » (idée de Tony, façon Mix n' match). Une ligne = une catégorie (fonction dans la phrase) ;
         recto = nom de la catégorie, verso = mots séparés par des virgules. On tire un mot d'une catégorie : il devient un aimant
         coloré qu'on glisse librement pour construire des phrases. Pas de solution imposée. */
      const MAG_COLS = ['gelb', 'blau', 'gruen', 'orange', 'pink', 'gris1'];
      const magCats = C => C.map((c, i) => ({ n: c.f, w: String(c.b || '').split(/\s*[,|]\s*/).map(x => x.trim()).filter(Boolean), col: MAG_COLS[i % MAG_COLS.length] })).filter(x => x.w.length);
      function renderMag(C) {
        const K = magCats(C); st.mags = Array.isArray(st.mags) ? st.mags.slice(0, 120) : [];
        b.innerHTML = `<div class="mg-cats" role="group" aria-label="${T('magCats')}">${K.map((k, i) => `<button class="mg-cat jc-${k.col === 'gris1' ? 'gris2' : k.col}" data-mgcat="${i}" title="${esc(T('magDraw'))}">${esc(k.n)} <span aria-hidden="true">+</span></button>`).join('')}</div>
          <div class="mg-board" data-role="mgb">${st.mags.map((m, i) => `<span class="mg jc-${m.c === 'gris1' ? 'gris2' : esc(m.c)}" data-mg="${i}" style="left:${+m.x || 0}%;top:${+m.y || 0}%">${esc(m.t)}<button class="mg-x" data-mgx="${i}" aria-label="${T('delete')} ${esc(m.t)}">×</button></span>`).join('')}
            ${st.mags.length ? '' : `<p class="lbl-s mg-empty">${T('magEmpty')}</p>`}</div>
          <div class="ctl"><button class="btn btn--ghost btn--s" data-act="mgAll" title="${T('magAllHint')}">${T('magAll')}</button><button class="btn btn--ghost btn--s" data-act="mgTidy">${T('magTidy')}</button><button class="btn btn--ghost btn--s" data-act="mgClear" ${st.mags.length ? '' : 'disabled'}>${T('magClear')}</button>
            <span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="edit">${T('editList')}</button></div>`;
      }
      function magAdd(k, word) { const n = st.mags.length; st.mags.push({ t: word, c: k.col, x: 4 + (n * 17) % 78, y: 6 + Math.floor(n / 5) * 14 % 80 }); }
      function magDraw(i) { const K = magCats(cards()), k = K[i]; if (!k) return; const on = st.mags.map(m => m.t), free = k.w.filter(w => !on.includes(w)), pool = free.length ? free : k.w; magAdd(k, pool[Math.floor(Math.random() * pool.length)]); save(); render(); }
      // glisser un aimant (souris et doigt), positions en % du plateau pour suivre la taille de l'outil
      b.addEventListener('pointerdown', e => {
        const m = e.target.closest('[data-mg]'); if (!m || e.target.closest('.mg-x') || e.button) return;
        const bd = m.parentElement, r = bd.getBoundingClientRect(), mr = m.getBoundingClientRect(), dx = e.clientX - mr.left, dy = e.clientY - mr.top, it = st.mags[+m.dataset.mg]; if (!it) return;
        e.preventDefault(); e.stopPropagation(); m.setPointerCapture(e.pointerId); m.classList.add('mg--drag');
        const mv = ev => { it.x = Math.max(0, Math.min(100 - mr.width / r.width * 100, (ev.clientX - dx - r.left) / r.width * 100)); it.y = Math.max(0, Math.min(100 - mr.height / r.height * 100, (ev.clientY - dy - r.top) / r.height * 100)); m.style.left = it.x + '%'; m.style.top = it.y + '%'; };
        const up = () => { m.removeEventListener('pointermove', mv); m.removeEventListener('pointerup', up); m.removeEventListener('pointercancel', up); m.classList.remove('mg--drag');
          const i = st.mags.indexOf(it); st.mags.splice(i, 1); st.mags.push(it); save(); render(); };
        m.addEventListener('pointermove', mv); m.addEventListener('pointerup', up); m.addEventListener('pointercancel', up);
      });
      function render() {
        const C = cards();
        if (st.view === 'edit' || !C.length) {
          b.innerHTML = `${listBar()}<textarea class="inp rn-list" data-role="text" placeholder="${T('flashPh')}" aria-label="${T('flashCards')}">${esc(txt())}</textarea>
            <div class="ctl"><div class="seg-s" role="group" aria-label="${T('flashMode')}">
              <button data-mode="recto" aria-pressed="${st.mode === 'recto'}">${T('flashRecto')}</button><button data-mode="rv" aria-pressed="${st.mode === 'rv'}">${T('flashRV')}</button><button data-mode="mag" aria-pressed="${st.mode === 'mag'}" title="${T('magHint')}">${T('magMode')}</button></div>
              ${st.mode === 'mag' ? `<span class="lbl-s">${T('magFormat')}</span>` : ''}
              ${st.mode === 'mag' ? '' : `<label class="chk"><input type="checkbox" data-role="shuffle" ${st.shuffle ? 'checked' : ''}> ${T('shuffle')}</label>`}
              ${st.mode === 'rv' ? `<label class="chk"><input type="checkbox" data-role="reverse" ${st.reverse ? 'checked' : ''}> ${T('flashReverse')}</label>` : ''}
              <span style="flex:1"></span><button class="btn" data-act="start" ${C.length ? '' : 'disabled'}>${T('flashStart')} (${C.length})</button></div>`;
          return;
        }
        if (st.mode === 'mag') { renderMag(C); return; }
        if (st.order.length !== C.length) deal();
        const L = left();
        if (!L.length) {
          b.innerHTML = `<div class="big"><div><div class="fc-done">${ICON('trophy')}<b>${T('flashAllKnown')}</b></div></div></div>
            <div class="ctl"><button class="btn" data-act="again">${T('restart')}</button><button class="btn btn--ghost" data-act="edit">${T('editList')}</button></div>`;
          return;
        }
        st.pos = Math.min(st.pos, L.length - 1);
        const c = C[L[st.pos]], front = st.mode === 'rv' && st.reverse ? c.b || c.f : c.f, back = st.mode === 'rv' && st.reverse ? c.f : c.b;
        // image : côté réponse par défaut (st.imgSide 'a'), ou côté question ('q') ; st.showImg === false = masquée
        const rv = st.mode === 'rv' && back, im = st.showImg !== false ? imgOf(c.f) : null, onFront = !rv || st.imgSide === 'q';
        const pic = im ? `<img class="fc-img" src="${esc(im.src)}" alt="" referrerpolicy="no-referrer" draggable="false">${im.by || im.lic ? `<small class="fc-cr">${esc([im.by, im.lic].filter(Boolean).join(' · '))}</small>` : ''}` : '';
        b.innerHTML = `<div class="fc-wrap"><button class="fc ${st.flipped && rv ? 'is-flipped' : ''}" data-act="flip" aria-label="${rv ? T('flashFlip') : ''}" ${rv ? '' : 'tabindex="-1"'}>
            <span class="fc-face fc-front ${pic && onFront ? 'has-img' : ''}">${onFront ? pic : ''}<span>${esc(front)}</span></span>${rv ? `<span class="fc-face fc-back ${pic && !onFront ? 'has-img' : ''}">${onFront ? '' : pic}<span>${esc(back)}</span></span>` : ''}</button></div>
          <div class="ctl"><button class="btn btn--ghost btn--s" data-act="prev" aria-label="${T('prev')}" ${st.pos ? '' : 'disabled'}>←</button>
            <span class="lbl-s fc-count">${st.pos + 1} / ${L.length}${st.known.length ? ` · ✓ ${st.known.length}` : ''}</span>
            <button class="btn btn--ghost btn--s" data-act="next" aria-label="${T('next')}" ${st.pos < L.length - 1 ? '' : 'disabled'}>→</button>
            ${rv ? `<button class="btn btn--s" data-act="flip">${T('flashFlip')}</button>` : ''}
            <button class="btn btn--ghost btn--s" data-act="known" title="${T('flashKnownHint')}">✓ ${T('flashKnown')}</button>
            ${st.mode === 'rv' ? `<button class="btn btn--ghost btn--s" data-act="rev" title="${T('flashReverse')}">⇄ ${st.reverse ? T('fcStartFront') : T('fcStartBack')}</button>` : ''}
            ${imgs().length ? `<button class="btn btn--s ${st.showImg !== false ? '' : 'btn--ghost'}" data-act="imgTog" title="${T('fcImgTogHint')}">${T('fcImages')} : ${st.showImg === false ? T('fcImgOff') : st.mode !== 'rv' ? T('fcImgOn') : st.imgSide === 'q' ? T('fcImgQ') : T('fcImgA')}</button>` : ''}
            <span style="flex:1"></span>
            <button class="btn btn--ghost btn--s full-only" data-act="again">${T('shuffle')}</button><button class="btn btn--ghost btn--s full-only" data-act="edit">${T('editList')}</button></div>`;
      }
      new MutationObserver(() => b.querySelectorAll('img.fc-img, img.fc-ith').forEach(i => { if (!i.onerror) i.onerror = () => { const n = i.nextElementSibling; if (n && n.classList.contains('fc-cr')) n.remove(); i.remove(); }; })).observe(b, { childList: true, subtree: true });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'text') { if (L0()) L0().text = e.target.value; else { st.text = e.target.value; const sv = $('[data-act=lsSave]', b); if (sv) sv.disabled = !st.text.trim(); } save(); const s = $('[data-act=start]', b); if (s) { const n = cards().length; s.disabled = !n; s.textContent = `${T('flashStart')} (${n})`; } } });
      b.addEventListener('change', e => {
        const r = e.target.dataset.role;
        if (r === 'shuffle') { st.shuffle = e.target.checked; save(); }
        if (r === 'reverse') { st.reverse = e.target.checked; save(); }
        if (r === 'listId') { st.listId = e.target.value; st.order = []; save(); render(); }
        if (r === 'csv' && e.target.files[0]) {
          const file = e.target.files[0];
          readTextFile(file).then(text => {
            const lines = flashFromCSV(text);
            if (!lines.length) { alertBox(T('csvFlashEmpty')); return; }
            const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || T('flashCards');
            const l = { id: uid(), name, text: lines.join('\n'), created: Date.now() }; S.lists.push(l);
            st.listId = l.id; st.order = []; st.view = 'edit'; save(); render();
            toast(T('csvFlashDone').replace('{n}', lines.length).replace('{l}', esc(name)));
          });
        }
      });
      b.addEventListener('click', e => {
        const md = e.target.closest('[data-mode]'); if (md) { st.mode = md.dataset.mode; save(); render(); return; }
        const mc = e.target.closest('[data-mgcat]'); if (mc) { magDraw(+mc.dataset.mgcat); return; }
        const mx = e.target.closest('[data-mgx]'); if (mx) { st.mags.splice(+mx.dataset.mgx, 1); save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        const act = a.dataset.act, L = left();
        if (act === 'mgClear') { st.mags = []; save(); render(); return; }
        if (act === 'mgAll') { st.mags = []; magCats(cards()).forEach(k => k.w.forEach(w => magAdd(k, w))); save(); render(); return; }
        if (act === 'mgTidy') { const M = st.mags.slice().sort((a, b) => MAG_COLS.indexOf(a.c) - MAG_COLS.indexOf(b.c)); st.mags = []; M.forEach(m => { const k = { col: m.c }; magAdd(k, m.t); }); save(); render(); return; }
        if (act === 'imgMgr') { imgMgr(); return; }
        if (act === 'imgTog') { // réponse → question → masquées → réponse
          if (st.showImg === false) { st.showImg = true; st.imgSide = 'a'; } else if (st.mode === 'rv' && st.imgSide !== 'q') st.imgSide = 'q'; else st.showImg = false;
          save(); render(); return; }
        if (act === 'rev') { st.reverse = !st.reverse; st.flipped = false; save(); render(); return; }
        if (act === 'csvTpl') { download(T('csvFlashFile') + '.csv', '\ufeff' + T('csvFlashSample'), 'text/csv;charset=utf-8'); return; }
        if (act === 'lsSave') { askName(T('listSave'), '', n => { const l = { id: uid(), name: n, text: st.text, created: Date.now() }; S.lists.push(l); st.listId = l.id; st.text = ''; save(); render(); toast(T('listSaved').replace('{n}', esc(n))); }); return; }
        if (act === 'lsRen') { askName(T('rename'), L0().name, n => { L0().name = n; save(); render(); }); return; }
        if (act === 'lsDel') { const l = L0(); confirmBox(T('listDelQ').replace('{n}', esc(l.name)), T('delete')).then(ok => { if (!ok) return; st.text = l.text; S.lists = S.lists.filter(x => x !== l); st.listId = ''; save(); render(); }); return; }
        if (act === 'start' || act === 'again') { deal(); st.view = 'play'; }
        if (act === 'edit') st.view = 'edit';
        if (act === 'flip') { if (st.mode !== 'rv') return; st.flipped = !st.flipped; const f = $('.fc', b); if (f) { f.classList.toggle('is-flipped', st.flipped); save(); return; } }
        if (act === 'next' && st.pos < L.length - 1) { st.pos++; st.flipped = false; }
        if (act === 'prev' && st.pos > 0) { st.pos--; st.flipped = false; }
        if (act === 'known') { st.known.push(L[st.pos]); st.flipped = false; }
        save(); render();
      });
      b.addEventListener('keydown', e => {
        if (st.view === 'edit' || e.target.tagName === 'TEXTAREA') return;
        const k = { ArrowRight: 'next', ArrowLeft: 'prev', ' ': 'flip', Enter: 'flip' }[e.key]; if (!k) return;
        e.preventDefault(); const btn = $(`[data-act=${k}]`, b); if (btn && !btn.disabled) btn.click(); const f = $('.fc', b); if (f) f.focus();
      });
      render();
    }
  },

  /* ----- Groupes (avec glisser-déposer des noms) ----- */
  groups: {
    icon: 'user-multiple-group', w: 620, h: 400, sets: true, init: () => ({ classId: null, mode: 'count', n: 4, groups: [], view: 'groups' }),
    mount(b, wd) {
      const st = wd.state;
      if (!classById(st.classId) && S.classes[0]) st.classId = S.classes[0].id;
      function render() {
        const cls = classById(st.classId);
        if (!cls) { b.innerHTML = `<div class="big"><div><p>${T('noClassHint')}</p><button class="btn" data-act="openClasses">${T('createClass')}</button></div></div>`; return; }
        const names = id => (cls.students.find(s => s.id === id) || {}).name;
        b.innerHTML = `<div class="ctl"><span class="w-set w-set--in">${classSelect(st.classId)}
            <select class="inp" data-role="mode"><option value="count" ${st.mode === 'count' ? 'selected' : ''}>${T('nbGroups')}</option><option value="size" ${st.mode === 'size' ? 'selected' : ''}>${T('perGroup')}</option><option value="manual" ${st.mode === 'manual' ? 'selected' : ''}>${T('grManual')}</option></select>
            <input class="inp" type="number" min="1" max="40" value="${st.n}" data-role="n" style="width:4.5em" aria-label="n">
            <label class="chk"><input type="checkbox" data-role="roles" ${st.roles ? 'checked' : ''}> ${T('grRoles')}</label>${st.roles ? `<button class="btn btn--s btn--ghost" data-act="rolesEdit">${T('grRolesEdit')}</button><button class="btn btn--s btn--ghost" data-act="rolesTurn" title="${T('grRolesTurnHint')}">↻ ${T('grRolesTurn')}</button>` : ''}</span>
            <button class="btn" data-act="make">${T('makeGroups')}</button><button class="btn btn--ghost" data-act="makeManual" title="${T('grManualHint')}">✋ ${T('grManualBtn')}</button>${st.view === 'groups' && st.groups.length > 1 ? `<button class="btn btn--ghost" data-act="pickGrp" title="${T('grPickHint')}">🎲 ${T('grPick')}</button>` : ''}
            <button class="btn btn--s btn--ghost${st.view === 'groups' ? ' w-set' : ''}" data-act="view">${st.view === 'groups' ? T('presence') : T('back')}</button></div>
          ${st.view === 'groups' ? (st.groups.length ? `<div class="hint" style="padding:0 10px">${T('dragHint')}</div>${Array.isArray(st.pool) && st.pool.some(id => names(id)) ? `<div class="grp grp-pool" data-g="-1"><h4><span>${T('grPool')} (${st.pool.filter(id => names(id)).length})</span><button type="button" class="gdone gsort" data-act="poolSort" title="${T('grSortAZ')}">A→Z</button></h4><ol>${st.pool.filter(id => names(id)).map(id => `<li class="gname" data-id="${esc(id)}"><span class="gn-t">${esc(names(id))}</span></li>`).join('')}</ol></div>` : ''}<div class="grp-grid${st.colW ? ' grp-grid--w' : ''}"${st.colW ? ` style="--gcw:${+st.colW}px"` : ''}>${st.groups.map((g, i) => { const L = g.filter(id => names(id)); const dn = !!(st.done && st.done[i]), gc = (st.gcol || [])[i], gn = (st.gname || [])[i]; return `<div class="grp${dn ? ' grp--done' : ''}${st.pick === i ? ' grp--pick' : ''}" data-g="${i}"${GRP_COLS.includes(gc) ? ` style="background:var(--d-${gc})"` : ''}><span class="grp-rz" data-rz="1" title="${T('colWidthHint')}" aria-hidden="true"></span><h4><button type="button" class="gname-ed" data-gedit="${i}" title="${T('grEdit')}">${esc(gn || T('group') + ' ' + (i + 1))}</button><span class="gacts"><button type="button" class="gdone" data-done="${i}" aria-pressed="${dn}" title="${dn ? T('grUndone') : T('grDone')}">✓</button>${L.length > 1 ? `<button type="button" class="gshuf" data-shuf="${i}" title="${T('shuffle')}" aria-label="${T('shuffle')} · ${T('group')} ${i + 1}">⤨</button>` : ''}</span></h4><ol>${L.map((id, k) => `<li class="gname" data-id="${esc(id)}"><span class="gn-n">${k + 1}.</span><span class="gn-t">${esc(names(id))}</span>${roleTag(k)}<span class="gn-mv"><button type="button" data-mv="-1" title="${T('moveUp')}" aria-label="${T('moveUp')}" ${k ? '' : 'disabled'}>↑</button><button type="button" data-mv="1" title="${T('moveDown')}" aria-label="${T('moveDown')}" ${k < L.length - 1 ? '' : 'disabled'}>↓</button></span></li>`).join('')}</ol></div>`; }).join('')}</div>`
            : `<div class="big"><p class="lbl-s">${T('groupsHint')}</p></div>`)
          : `<div class="hint" style="padding-top:4px">${T('presenceHint')}</div><div class="panel-sub">${presenceChips(cls)}</div>`}`;
      }
      const RC = ['gelb', 'blau', 'gruen', 'pink', 'orange', 'rot'];
      const roleList = () => (Array.isArray(st.roleList) && st.roleList.length ? st.roleList : T('grRoleDef').split(',')).map(x => String(x).trim()).filter(Boolean).slice(0, 8);
      const roleTag = k => { if (!st.roles) return ''; const L = roleList(); if (k >= L.length) return ''; const r = (k + (st.roleOff || 0)) % L.length; return `<span class="gn-role gr-${RC[r % 6]}" title="${esc(L[r])}">${esc(L[r])}</span>`; };
      b.addEventListener('change', e => {
        const r = e.target.dataset.role;
        if (r === 'cls') { st.classId = e.target.value; st.groups = []; save(); render(); }
        if (r === 'mode') { st.mode = e.target.value; save(); }
        if (r === 'n') { st.n = Math.max(1, Math.min(40, parseInt(e.target.value, 10) || 1)); save(); }
        if (r === 'roles') { st.roles = e.target.checked; save(); render(); }
      });
      b.addEventListener('click', e => {
        const chip = e.target.closest('.chip'); if (chip) { toggleAbsent(st.classId, chip.dataset.sid); chip.setAttribute('aria-pressed', !isAbsent(st.classId, chip.dataset.sid)); return; }
        const mvb = e.target.closest('[data-mv]');
        if (mvb) { // ordre dans le groupe (ordre de passage) : flèches, utilisables au doigt
          const id = mvb.closest('.gname').dataset.id, gi = +mvb.closest('.grp').dataset.g, g = st.groups[gi], k = g.indexOf(id), j = k + +mvb.dataset.mv;
          if (k < 0 || j < 0 || j >= g.length) return; g.splice(k, 1); g.splice(j, 0, id); save(); render();
          const nb = b.querySelector(`.grp[data-g="${gi}"] .gname[data-id="${CSS.escape(id)}"] [data-mv="${mvb.dataset.mv}"]`); if (nb && !nb.disabled) nb.focus(); return;
        }
        const ged = e.target.closest('[data-gedit]');
        if (ged) { const gi = +ged.dataset.gedit; st.gname = Array.isArray(st.gname) ? st.gname : []; st.gcol = Array.isArray(st.gcol) ? st.gcol : [];
          let col = st.gcol[gi] || '';
          openDlg(`<h2>${T('grEdit')}</h2><label class="field"><span>${T('grName')}</span><input class="inp" id="grNm" maxlength="40" value="${esc(st.gname[gi] || '')}" placeholder="${esc(T('group') + ' ' + (gi + 1))}" enterkeyhint="done"></label>
            <div class="field"><span>${T('grColor')}</span><div class="row gcol-row">${['', ...GRP_COLS].map(c => `<button type="button" class="gcol-sw" data-gc="${c}" aria-pressed="${c === col}" title="${c ? T('bg_' + c) || c : T('grColAuto')}" style="${c ? `background:var(--d-${c})` : ''}">${c ? '' : 'A'}</button>`).join('')}</div></div>
            <div class="row row--end"><button class="btn btn--ghost" id="grDel">${T('grDel')}</button><span style="flex:1"></span><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="grOk">OK</button></div>`, body => {
            const inp = $('#grNm', body);
            $('#grDel', body).onclick = () => { // supprimer ce groupe : ses membres vont dans « À répartir »
              const mem = st.groups[gi] || []; st.pool = (Array.isArray(st.pool) ? st.pool : []).concat(mem.filter(id => !(st.pool || []).includes(id)));
              st.groups.splice(gi, 1); st.gname.splice(gi, 1); st.gcol.splice(gi, 1); if (Array.isArray(st.done)) st.done.splice(gi, 1);
              if (st.pick === gi) st.pick = null; else if (st.pick > gi) st.pick--;
              if (!st.groups.length) st.groups = [[]];
              save(); closeDlg(); render(); }; inp.focus(); inp.select();
            body.querySelectorAll('[data-gc]').forEach(x => x.onclick = () => { col = x.dataset.gc; body.querySelectorAll('[data-gc]').forEach(y => y.setAttribute('aria-pressed', y === x)); });
            const ok = () => { st.gname[gi] = inp.value.trim().slice(0, 40); st.gcol[gi] = col; save(); closeDlg(); render(); };
            $('#grOk', body).onclick = ok; inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } };
          }); return; }
        const dnb = e.target.closest('[data-done]');
        if (dnb) { const gi = +dnb.dataset.done; st.done = Array.isArray(st.done) ? st.done : []; st.done[gi] = !st.done[gi]; if (st.done[gi] && st.pick === gi) st.pick = null; save(); render(); const nb = b.querySelector(`[data-done="${gi}"]`); if (nb) nb.focus(); return; }
        const sh = e.target.closest('[data-shuf]');
        if (sh) { const gi = +sh.dataset.shuf; st.groups[gi] = shuffle(st.groups[gi]); save(); render(); const nb = b.querySelector(`[data-shuf="${gi}"]`); if (nb) nb.focus(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'view') { st.view = st.view === 'groups' ? 'presence' : 'groups'; save(); render(); }
        if (a.dataset.act === 'pickGrp') { // tirage au sort d'un groupe (parmi ceux pas encore passés), cadre qui saute puis ralentit
          const C = st.groups.map((g, i) => i).filter(i => !(st.done && st.done[i]) && st.groups[i].length); if (!C.length) { toast(T('grAllDone')); return; } const P = C;
          if (b.dataset.picking) return; b.dataset.picking = '1'; const win = P[Math.floor(Math.random() * P.length)];
          const steps = 14 + Math.floor(Math.random() * P.length); let k = Math.floor(Math.random() * P.length), n = 0;
          const hop = () => { const cur = n >= steps ? win : P[k++ % P.length];
            b.querySelectorAll('.grp-grid .grp').forEach(x => x.classList.toggle('grp--pick', +x.dataset.g === cur));
            if (n++ < steps) setTimeout(hop, 60 + n * n * 1.6); else { st.pick = win; save(); delete b.dataset.picking; render(); const g = b.querySelector('.grp--pick'); if (g) g.classList.add('grp--won'); } };
          st.pick = null; hop(); return; }
        if (a.dataset.act === 'rolesTurn') { st.roleOff = ((st.roleOff || 0) + 1) % Math.max(1, roleList().length); save(); render(); }
        if (a.dataset.act === 'rolesEdit') {
          const L = roleList();
          openDlg(`<h2>${T('grRoles')}</h2><p class="lbl-s">${T('grRolesHint')}</p><textarea class="inp" id="grRoleTa" rows="6">${esc(L.join('\n'))}</textarea>
            <div class="row" style="margin-top:10px"><button class="btn btn--ghost" id="grRoleDef">${T('grRoleReset')}</button><span style="flex:1"></span><button class="btn" id="grRoleOk">OK</button></div>`, body => {
            $('#grRoleOk', body).onclick = () => { st.roleList = $('#grRoleTa', body).value.split('\n').map(x => x.trim().slice(0, 30)).filter(Boolean).slice(0, 8); if (!st.roleList.length) delete st.roleList; st.roleOff = 0; save(); closeDlg(); render(); };
            $('#grRoleDef', body).onclick = () => { $('#grRoleTa', body).value = T('grRoleDef').split(',').map(x => x.trim()).join('\n'); };
          });
        }
        if (a.dataset.act === 'poolSort') { const cls = classById(st.classId); if (!cls) return; const nm = id => (cls.students.find(x => x.id === id) || {}).name || ''; st.pool = [...(st.pool || [])].sort((x, y) => nm(x).localeCompare(nm(y), locale(), { sensitivity: 'base' })); save(); render(); return; }
        if (a.dataset.act === 'makeManual') { st.mode = 'manual'; const sel = $('[data-role=mode]', b); if (sel) sel.value = 'manual'; }
        if (a.dataset.act === 'make' || a.dataset.act === 'makeManual') {
          const cls = classById(st.classId); if (!cls) return;
          const nInput = $('[data-role=n]', b); if (nInput) st.n = Math.max(1, parseInt(nInput.value, 10) || 1);
          st.done = []; st.pool = []; st.pick = null;
          if (st.mode === 'manual') { // former les groupes à la main : groupes vides + élèves présents « À répartir », à glisser
            st.groups = Array.from({ length: Math.max(1, Math.min(40, st.n)) }, () => []);
            st.pool = presentStudents(cls).sort((x, y) => x.name.localeCompare(y.name, locale(), { sensitivity: 'base' })).map(s => s.id); st.view = 'groups'; save(); render(); return; }
          const list = shuffle(presentStudents(cls).map(s => s.id));
          const k = st.mode === 'count' ? Math.min(st.n, list.length) : Math.max(1, Math.round(list.length / st.n));
          const g = Array.from({ length: Math.max(1, k) }, () => []);
          list.forEach((id, i) => g[i % g.length].push(id));
          st.groups = g; st.view = 'groups'; save(); render();
        }
      });
      b.addEventListener('dblclick', e => {
        if (!e.target.closest('[data-rz]')) return;
        const grid = $('.grp-grid', b); if (!grid) return;
        let need = 0; grid.querySelectorAll('.gname').forEach(li => { const t = $('.gn-t', li), n = $('.gn-n', li);
          const m = document.createElement('span'); m.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap'; m.textContent = t.textContent; t.appendChild(m);
          need = Math.max(need, m.offsetWidth + (n ? n.offsetWidth : 0) + 64); m.remove(); });
        st.colW = Math.max(90, Math.min(900, Math.ceil(need))); save(); render();
      });
      // Glisser un nom vers un autre groupe (souris, stylet, écran tactile)
      b.addEventListener('pointerdown', e => {
        const rz = e.target.closest('[data-rz]');
        if (rz && e.button < 1) { // élargir les colonnes (toutes la même largeur), gardé dans le widget
          e.preventDefault(); e.stopPropagation();
          const grp = rz.closest('.grp'), r = grp.getBoundingClientRect(), k = r.width / grp.offsetWidth || 1, x0 = e.clientX, w0 = grp.offsetWidth, grid = grp.parentElement;
          grid.classList.add('grp-grid--w'); document.body.classList.add('is-rz-col');
          const mv = ev => { st.colW = Math.round(Math.max(90, Math.min(900, w0 + (ev.clientX - x0) / k))); grid.style.setProperty('--gcw', st.colW + 'px'); };
          const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); document.body.classList.remove('is-rz-col'); save(); };
          document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
          return;
        }
        const li = e.target.closest('.gname'); if (!li || e.button > 0 || e.target.closest('button')) return;
        e.preventDefault(); e.stopPropagation();
        const id = li.dataset.id, from = +li.closest('.grp').dataset.g;
        const ghost = li.cloneNode(true); ghost.classList.add('gghost'); document.body.appendChild(ghost);
        const place = ev => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
        place(e); li.classList.add('is-drag');
        let over = null, at = null; // at : position d'insertion { el, after } dans le groupe survolé
        const clearAt = () => { b.querySelectorAll('.gname.ins-before, .gname.ins-after').forEach(x => x.classList.remove('ins-before', 'ins-after')); };
        const mv = ev => {
          place(ev);
          const t = document.elementFromPoint(ev.clientX, ev.clientY); const g = t && t.closest('.grp');
          const ok = g && b.contains(g) ? g : null;
          if (over && over !== ok) over.classList.remove('is-over');
          over = ok; if (over) over.classList.add('is-over');
          clearAt(); at = null;
          if (over) { const L = [...over.querySelectorAll('.gname')].filter(x => x !== li);
            for (const x of L) { const r = x.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { at = { el: x, after: false }; break; } }
            if (!at && L.length) at = { el: L[L.length - 1], after: true };
            if (at) at.el.classList.add(at.after ? 'ins-after' : 'ins-before'); }
        };
        const up = () => {
          document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          ghost.remove(); li.classList.remove('is-drag'); clearAt();
          if (over) { // déposer dans un autre groupe ou à une autre place du même groupe
            const to = +over.dataset.g; if (!Array.isArray(st.pool)) st.pool = [];
            if (from < 0) st.pool = st.pool.filter(x => x !== id); else st.groups[from] = st.groups[from].filter(x => x !== id);
            const dst = to < 0 ? st.pool : st.groups[to]; let k = at ? dst.indexOf(at.el.dataset.id) + (at.after ? 1 : 0) : dst.length; if (k < 0) k = dst.length;
            dst.splice(k, 0, id); save();
          }
          render();
        };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
      render();
    }
  },

  /* ----- Dés : d4, d6, d8, d10, d12, d20, pièce ----- */
  dice: {
    icon: 'dices-entertainment-gaming-dices', w: 420, h: 320, sets: true, init: () => ({ kind: 'd6', count: 1, values: [6] }),
    mount(b, wd) {
      const st = wd.state; st.kind = st.kind || 'd6';
      const KINDS = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20, coin: 2, custom: 0 };
      const sides = () => st.kind === 'custom' ? Math.max(2, Math.min(1000, Math.round(+st.faces) || 6)) : KINDS[st.kind];
      const SHAPES = { d4: '50,6 95,90 5,90', d8: '50,3 95,50 50,97 5,50', d10: '50,3 95,42 50,97 5,42', d12: '50,3 96,36 79,92 21,92 4,36', d20: '50,2 93,26 93,74 50,98 7,74 7,26' };
      const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
      const face = v => {
        if (st.kind === 'd6') return `<div class="die" role="img" aria-label="${v}">${Array.from({ length: 9 }, (_, i) => PIPS[v].includes(i + 1) ? '<i></i>' : '<span></span>').join('')}</div>`;
        if (st.kind === 'coin') { const l = v === 1 ? T('heads') : T('tails'); return `<div class="die die--coin" role="img" aria-label="${l}"><span>${l}</span></div>`; }
        if (st.kind === 'custom') { const fs = v > 99 ? 28 : v > 9 ? 36 : 44;
          return `<svg class="die die--poly" viewBox="0 0 100 100" role="img" aria-label="${v}"><rect x="6" y="6" width="88" height="88" rx="18" fill="#fff" stroke="#000" stroke-width="4"/><text x="50" y="${50 + fs * .36}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#88004A">${v}</text></svg>`; }
        const ty = st.kind === 'd4' ? 70 : 58;
        return `<svg class="die die--poly" viewBox="0 0 100 100" role="img" aria-label="${v}"><polygon points="${SHAPES[st.kind]}" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round"/><text x="50" y="${ty}" text-anchor="middle" font-size="${v > 9 ? 30 : 36}" font-weight="700" fill="#88004A">${v}</text></svg>`;
      };
      const roll = () => Array.from({ length: st.count }, () => 1 + Math.floor(Math.random() * sides()));
      function render(anim) {
        const sum = st.values.reduce((a, c) => a + c, 0);
        b.innerHTML = `<div class="big"><div><div class="dice-row" data-n="${st.values.length}">${st.values.map(face).join('')}</div>${st.count > 1 && st.kind !== 'coin' ? `<div class="dice-sum">${T('total')} : ${sum}</div>` : ''}</div></div>
          <div class="ctl"><span class="w-set w-set--in"><select class="inp" data-role="kind" aria-label="${T('diceType')}">${Object.keys(KINDS).map(k => `<option value="${k}" ${k === st.kind ? 'selected' : ''}>${k === 'coin' ? T('coin') : k === 'custom' ? T('diceCustom') : k.toUpperCase().replace('D', T('dieShort'))}</option>`).join('')}</select>
          ${st.kind === 'custom' ? `<label class="dice-faces">${T('diceFaces')} <input class="inp" type="number" min="2" max="1000" value="${sides()}" data-role="faces" style="width:5em"></label>` : ''}
          <select class="inp" data-role="count" aria-label="${T('dice')}">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === st.count ? 'selected' : ''}>${n}</option>`).join('')}</select></span>
          <button class="btn" data-act="roll">${st.kind === 'coin' ? T('flip') : T('roll')}</button></div>`;
        if (anim) b.querySelectorAll('.die').forEach(d => d.classList.add('is-roll'));
      }
      b.addEventListener('change', e => {
        if (e.target.dataset.role === 'count') st.count = +e.target.value;
        if (e.target.dataset.role === 'kind') st.kind = e.target.value;
        if (e.target.dataset.role === 'faces') { st.faces = sides.call(null, st.faces = e.target.value); e.target.value = st.faces; }
        st.values = roll(); save(); render(true);
      });
      b.addEventListener('click', e => { if (e.target.closest('[data-act=roll]')) { st.values = roll(); save(); render(true); } });
      if (st.values.some(v => v > sides())) st.values = roll();
      render();
    }
  },

  /* ----- Compte à rebours (manuel ou évènement de l'espace prof) ----- */
  countdown: {
    icon: 'blank-calendar', w: 520, h: 280, sets: true, init: () => ({ title: '', target: '', daysOnly: false, eventId: null }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = !st.target && !st.eventId;
      ctx.onSets = () => { if (editing && !(st.target || st.eventId)) return; editing = !editing; render(); };
      const evOf = () => st.eventId ? (S.events || []).find(e => e.id === st.eventId) : null;
      const cur = () => { const e = evOf(); return e ? { title: e.title, target: e.date } : { title: st.title, target: st.target }; };
      function render() {
        if (editing) {
          const evs = (S.events || []).slice().sort((a, c) => a.date.localeCompare(c.date));
          b.innerHTML = `<div class="big"><form class="cd-form">
            ${evs.length ? `<label class="field"><span>${T('fromAgenda')}</span><select class="inp" name="ev"><option value="">${T('manualEvent')}</option>${evs.map(e => `<option value="${e.id}" ${e.id === st.eventId ? 'selected' : ''}>${esc(e.title)} · ${new Date(e.date).toLocaleDateString(locale())}</option>`).join('')}</select></label>` : `<p class="lbl-s" style="margin:0">${T('eventsTip')}</p>`}
            <div data-role="manual" class="cd-form" style="padding:0">
            <label class="field"><span>${T('eventName')}</span><input class="inp" name="t" value="${esc(st.title)}" placeholder="${T('eventPh')}"></label>
            <label class="field"><span>${T('eventDate')}</span><input class="inp" type="datetime-local" name="d" value="${esc(st.target)}"></label></div>
            <label class="chk"><input type="checkbox" name="o" ${st.daysOnly ? 'checked' : ''}> ${T('daysOnly')}</label>
            <div class="row"><button class="btn">OK</button></div></form></div>`;
          const f = $('form', b), man = $('[data-role=manual]', b);
          const sync = () => { man.hidden = !!(f.ev && f.ev.value); };
          if (f.ev) f.ev.onchange = sync; sync();
          f.onsubmit = e => {
            e.preventDefault();
            st.eventId = f.ev && f.ev.value ? f.ev.value : null;
            if (!st.eventId) { if (!f.d.value) { f.d.focus(); return; } st.title = f.t.value.trim(); st.target = f.d.value; }
            st.daysOnly = f.o.checked; editing = false; save(); render();
          };
          return;
        }
        const c = cur();
        b.innerHTML = `<div class="big"><div><div class="cd-title">${esc(c.title || T('countdown'))}</div><div class="cd-units"></div><div class="lbl-s cd-when" data-role="when"></div></div></div>`;
        upd();
      }
      function upd() {
        if (editing) return;
        const box = $('.cd-units', b); if (!box) return;
        const c = cur(); if (!c.target) { box.innerHTML = `<p class="lbl-s">${T('eventGone')}</p>`; return; }
        const t = new Date(c.target).getTime(); let s = Math.floor((t - Date.now()) / 1000);
        $('[data-role=when]', b).textContent = new Date(c.target).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        if (!(s > 0)) { box.innerHTML = `<div class="done-msg">${T('eventNow')}</div>`; return; }
        if (st.daysOnly) { const dd = Math.ceil(s / 86400); box.innerHTML = `<div class="cd-unit"><b>${dd}</b><span>${dd > 1 ? T('days') : T('day')}</span></div>`; return; }
        const u = [[Math.floor(s / 86400), T('days')], [Math.floor(s % 86400 / 3600), T('hours')], [Math.floor(s % 3600 / 60), T('minutes')], [s % 60, T('seconds')]];
        box.innerHTML = u.map(([v, l]) => `<div class="cd-unit"><b>${l === T('days') ? v : pad(v)}</b><span>${l}</span></div>`).join('');
      }
      const onEv = () => { if (!editing) render(); };
      window.addEventListener('didac-events', onEv);
      render(); tickers.add(upd); return () => { tickers.delete(upd); window.removeEventListener('didac-events', onEv); };
    }
  },

  /* ----- Texte (export PDF) ----- */
  text: {
    icon: 'pencil', w: 560, h: 380, big: true, init: () => ({ html: '', size: 26, onTrame: false }),
    mount(b, wd) {
      const st = wd.state;
      // dernière couleur de surlignage : gardée pour l'outil (et proposée aux nouveaux textes)
      const HLS = ['gelb', 'gruen', 'blau', 'pink'], HLC = () => HLS.includes(st.hlc) ? st.hlc : (HLS.includes(S.hlc) ? S.hlc : 'gelb');
      b.innerHTML = `<div class="tx-tools">
          <button class="tb" data-cmd="bold" title="${T('bold')}"><b>B</b></button>
          <button class="tb" data-cmd="italic" title="${T('italic')}"><i>I</i></button>
          <button class="tb" data-cmd="underline" title="${T('underline')}"><u>U</u></button>
          <button class="tb" data-cmd="insertUnorderedList" title="${T('list')}">• ≡</button>
          <button class="tb" data-cmd="insertOrderedList" title="${T('numList')}">1. ≡</button>
          <button class="tb" data-opts="style" aria-expanded="false" title="${T('txStyleHint')}">${T('txStyle')} ▾</button>
          <span class="tx-opts" data-for="style" hidden>
            <button class="tb" data-blk="h2" title="${T('txStyleHint')}"><b>${T('txH2')}</b></button>
            <button class="tb" data-blk="h3" title="${T('txStyleHint')}"><b>${T('txH3')}</b></button>
            <button class="tb" data-blk="p" title="${T('txStyleHint')}">${T('txP')}</button>
          </span>
          <span class="tx-split"><button class="tb tx-hlnow" data-hl="${HLC()}" title="${T('highlight')}" aria-label="${T('highlight')}"><span class="hl${HLC() === 'gelb' ? '' : ' hl-' + HLC()}" style="padding:0 4px">ab</span></button><button class="tb tx-hlarr" data-opts="hl" aria-expanded="false" title="${T('hlChoose')}" aria-label="${T('hlChoose')}">▾</button></span>
          <span class="tx-opts" data-for="hl" hidden>
            ${['gelb', 'gruen', 'blau', 'pink'].map((c, i) => `<button class="tb tx-sw hl-${c}" data-hl="${c}" aria-pressed="${c === HLC()}" title="${T('highlight')}" aria-label="${T('highlight')} ${i + 1}"></button>`).join('')}
            <button class="tb" data-hl="" title="${T('hlNone')}" aria-label="${T('hlNone')}">×</button>
          </span>
          <button class="tb" data-size="-" title="${T('smallerHint')}">A−</button>
          <button class="tb" data-size="+" title="${T('biggerHint')}">A+</button>
          <button class="tb tb-tbl" data-tbl="new" title="${T('insertTable')}" aria-label="${T('insertTable')}">${TBL_SVG}</button>
          <span class="tx-tblctl" hidden>
            <button class="tb" data-tbl="rowA" title="${T('tblRowAdd')}">+ ${T('tblRow')}</button>
            <button class="tb" data-tbl="colA" title="${T('tblColAdd')}">+ ${T('tblCol')}</button>
            <button class="tb" data-tbl="rowD" title="${T('tblRowDel')}">− ${T('tblRow')}</button>
            <button class="tb" data-tbl="colD" title="${T('tblColDel')}">− ${T('tblCol')}</button>
            <button class="tb" data-tbl="head" title="${T('tblHead')}">${T('tblHeadShort')}</button>
            <button class="tb" data-tbl="del" title="${T('tblDel')}" aria-label="${T('tblDel')}">${TBL_SVG}×</button>
          </span>
          <span class="sp"></span>
          <button class="tb tx-trame" data-act="trame" aria-pressed="${!!st.onTrame}" title="${T('onTrameHint')}">${T('onTrame')}</button>
          <button class="btn btn--s" data-act="pdf">PDF</button>
        </div>
        <div class="tx-area" contenteditable="true" spellcheck="true" data-ph="${T('textPh')}"></div>`;
      const area = $('.tx-area', b);
      if (isRO()) { area.contentEditable = 'false'; $('.tx-tools', b).classList.add('is-ro'); }
      area.innerHTML = st.html; area.style.fontSize = st.size + 'px'; area.style.setProperty('--tx', st.size + 'px');
      // sur la trame : pas de cadre ; interligne = lignes du cahier (2 lignes si la police est trop grande), ligne de base posée sur la ligne
      const trame = () => {
        area.style.setProperty('--tx', st.size + 'px');
        const w = b.closest('.w'), on = !!st.onTrame; if (w) w.classList.toggle('w--trame', on);
        const tb = $('[data-act=trame]', b); if (tb) tb.setAttribute('aria-pressed', on);
        if (!on) { area.style.lineHeight = ''; area.style.paddingTop = ''; area.style.paddingLeft = ''; if (w) w.classList.remove('w--tr-top', 'w--tr-bot'); return; }
        const L = trameLine(), lh = Math.max(1, Math.ceil(st.size * 1.15 / L)) * L;
        const bx = boxOf(wd) || {}, y0 = bx.y || 0, off = ((L - (y0 % L)) % L + L) % L, padL = TRAME_LINE[(page() || {}).bg] && (bx.x || 0) < TRAME_MARGIN ? TRAME_MARGIN + 6 - (bx.x || 0) : 0;
        area.style.paddingLeft = padL ? padL + 'px' : '';
        if (w) { const bh = PH ? Infinity : board.clientHeight / (ZS || 1); w.classList.toggle('w--tr-top', (bx.y || 0) < 48); w.classList.toggle('w--tr-bot', (bx.y || 0) + (bx.h || 0) + 60 > bh); } // en-tête / barre qui sortiraient du tableau : ramenés à l'intérieur // disposition auto (téléphone) : le texte commence à droite de la marge rose // outil pas posé sur une ligne (ex. disposition auto du téléphone) : on décale le texte
        area.style.lineHeight = lh + 'px'; area.style.paddingTop = (off + Math.max(0, lh - baselineTop(st.size, lh) - Math.round(st.size * .04))) + 'px';
        [['h2', TX_H.h2], ['h3', TX_H.h3]].forEach(([t, k]) => { const fs = Math.round(st.size * k), l2 = Math.max(1, Math.ceil(fs / L)) * L; area.style.setProperty('--' + t + 'lh', l2 + 'px'); area.style.setProperty('--' + t + 't', (l2 - lh + baselineTop(st.size, lh) - baselineTop(fs, l2)) + 'px'); });
      };
      requestAnimationFrame(() => { const w = b.closest('.w'); if (w) w.trame = trame; trame(); }); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(trame);
      const store = () => { st.html = area.innerHTML; save(); };
      area.addEventListener('input', store);
      // coller : tableaux de Word / Excel / Google Sheets gardés (nettoyés), sinon texte brut
      area.addEventListener('paste', e => {
        e.preventDefault(); const cd = e.clipboardData || window.clipboardData;
        const html = cd.getData('text/html'), t = cd.getData('text/plain');
        let out = null;
        if (html && /<table/i.test(html)) out = pasteTableHTML(html);
        else if (/\t/.test(t) && t.trim().includes('\n') || /\t/.test(t) && !html) out = tsvTable(t);
        if (out) document.execCommand('insertHTML', false, out + '<p><br></p>'); else document.execCommand('insertText', false, t);
        store();
      });
      const cellAt = () => { const sel = window.getSelection(); if (!sel.rangeCount) return null; const n = sel.anchorNode; const el = n && (n.nodeType === 1 ? n : n.parentElement); const c = el && el.closest('td, th'); return c && area.contains(c) ? c : null; };
      const ctl = $('.tx-tblctl', b);
      const syncCtl = () => { ctl.hidden = !cellAt(); };
      document.addEventListener('selectionchange', syncCtl);
      const putCaret = el => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(true); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); };
      const newCell = tag => { const c = document.createElement(tag); c.innerHTML = '<br>'; return c; };
      function tableCmd(k) {
        if (k === 'new') { openTableDlg(); return; }
        const c = cellAt(); if (!c) return;
        const tr = c.parentElement, tbl = c.closest('table'), ci = [...tr.children].indexOf(c), rows = [...tbl.rows];
        if (k === 'rowA') { const nr = document.createElement('tr'); [...tr.children].forEach(() => nr.appendChild(newCell('td'))); tr.after(nr); putCaret(nr.cells[Math.min(ci, nr.cells.length - 1)]); }
        if (k === 'colA') { rows.forEach(r => { const ref = r.cells[Math.min(ci, r.cells.length - 1)]; ref.after(newCell(ref.tagName.toLowerCase())); }); putCaret(tr.cells[ci + 1]); }
        if (k === 'rowD') { if (rows.length < 2) { tbl.remove(); } else { const nxt = tr.nextElementSibling || tr.previousElementSibling; tr.remove(); putCaret(nxt.cells[0]); } }
        if (k === 'colD') { if (tr.cells.length < 2) tbl.remove(); else rows.forEach(r => { const x = r.cells[Math.min(ci, r.cells.length - 1)]; x && x.remove(); }); }
        if (k === 'head') { const r0 = tbl.rows[0], to = r0.cells[0].tagName === 'TH' ? 'td' : 'th'; [...r0.cells].forEach(x => { const y = document.createElement(to); y.innerHTML = x.innerHTML; x.replaceWith(y); }); }
        if (k === 'del') tbl.remove();
        store(); syncCtl();
      }
      function openTableDlg() {
        const sel = window.getSelection(), saved = sel.rangeCount && area.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
        openDlg(`<h2>${T('insertTable')}</h2>
          <div class="row"><label class="field"><span>${T('tblRows')}</span><input class="inp" type="number" id="tbR" min="1" max="30" value="3" style="width:90px"></label>
          <label class="field"><span>${T('tblCols')}</span><input class="inp" type="number" id="tbC" min="1" max="12" value="3" style="width:90px"></label></div>
          <label class="chk"><input type="checkbox" id="tbH" checked> ${T('tblHead')}</label>
          <p class="lbl-s" style="margin:0">${T('tblPasteHint')}</p>
          <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="tbOk">${T('insert')}</button></div>`, body => {
          $('#tbOk', body).onclick = () => {
            const R = Math.max(1, Math.min(30, +$('#tbR', body).value || 3)), C = Math.max(1, Math.min(12, +$('#tbC', body).value || 3)), H = $('#tbH', body).checked;
            const html = '<table class="tx-tbl" data-new="1">' + Array.from({ length: R }, (_, r) => '<tr>' + Array.from({ length: C }, () => r === 0 && H ? '<th><br></th>' : '<td><br></td>').join('') + '</tr>').join('') + '</table><p><br></p>';
            closeDlg(); area.focus();
            const s2 = window.getSelection(); s2.removeAllRanges();
            if (saved) s2.addRange(saved); else { const r = document.createRange(); r.selectNodeContents(area); r.collapse(false); s2.addRange(r); }
            document.execCommand('insertHTML', false, html);
            const nt = area.querySelector('table[data-new]'); if (nt) { nt.removeAttribute('data-new'); putCaret(nt.rows[0].cells[0]); }
            store(); syncCtl();
          };
        });
      }
      area.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return; const c = cellAt(); if (!c) return;
        e.preventDefault(); const cells = [...c.closest('table').querySelectorAll('td, th')], i = cells.indexOf(c);
        let n = cells[i + (e.shiftKey ? -1 : 1)];
        if (!n && !e.shiftKey) { putCaret(c); tableCmd('rowA'); n = c.parentElement.nextElementSibling.cells[0]; }
        if (n) putCaret(n);
      });
      // morceaux de texte de la sélection (coupés aux bords), dans l'ordre
      const selParts = () => {
        const s = window.getSelection(); if (!s.rangeCount || s.isCollapsed || !area.contains(s.anchorNode) || !area.contains(s.focusNode)) return null;
        const r = s.getRangeAt(0); let root = r.commonAncestorContainer; if (root.nodeType === 3) root = root.parentNode;
        const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), L = [];
        while (tw.nextNode()) { const t = tw.currentNode; if (t.length && r.intersectsNode(t)) L.push(t); }
        const sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset;
        const P = L.map(t => { let n = t; if (n === ec) { if (eo === 0) return null; if (eo < n.length) n.splitText(eo); } if (n === sc && so > 0) { if (so >= n.length) return null; n = n.splitText(so); } return n; }).filter(Boolean);
        return P.length ? P : null;
      };
      const reselect = (a, z) => { const r = document.createRange(); r.setStartBefore(a); r.setEndAfter(z); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); };
      const wrapParts = (P, test, mk) => P.map(n => {
        const pe = n.parentElement; if (pe && pe !== area && pe.tagName === 'SPAN' && test(pe) && pe.childNodes.length === 1) { mk(pe); return pe; }
        const sp = document.createElement('span'); n.replaceWith(sp); sp.appendChild(n); mk(sp); return sp;
      });
      const FS = ['fs-s', 'fs-m', 'fs-l', 'fs-xl'], isFs = el => FS.some(c => el.classList.contains(c));
      const sizeSel = d => {
        const P = selParts(); if (!P) return false;
        const f0 = P[0].parentElement.closest('.fs-s, .fs-m, .fs-l, .fs-xl'), cur = f0 && area.contains(f0) ? FS.findIndex(c => f0.classList.contains(c)) : 1;
        const k = Math.max(0, Math.min(FS.length - 1, cur + d)), out = wrapParts(P, isFs, el => { FS.forEach(c => el.classList.remove(c)); el.classList.add(FS[k]); });
        reselect(out[0], out[out.length - 1]); return true;
      };
      const hlSel = c => {
        const P = selParts(); if (!P) return;
        if (!c) { P.forEach(n => { const x = n.parentElement.closest('.hl'); if (x && area.contains(x)) x.replaceWith(...x.childNodes); }); reselect(P[0], P[P.length - 1]); return; }
        const out = wrapParts(P, el => el.classList.contains('hl'), el => { el.className = [...el.classList].filter(x => x !== 'hl' && !/^hl-/.test(x)).concat(c === 'gelb' ? ['hl'] : ['hl', 'hl-' + c]).join(' '); });
        reselect(out[0], out[out.length - 1]);
      };
      const opts = k => b.querySelectorAll('.tx-opts').forEach(o => { const on = o.dataset.for === k && o.hidden; o.hidden = !on; const t = $(`[data-opts="${o.dataset.for}"]`, b); if (t) t.setAttribute('aria-expanded', on); });
      b.addEventListener('mousedown', e => { if (e.target.closest('.tb')) e.preventDefault(); });
      b.addEventListener('click', e => {
        const tb = e.target.closest('[data-tbl]'); if (tb) { tableCmd(tb.dataset.tbl); return; }
        const op = e.target.closest('[data-opts]'); if (op) { opts(op.dataset.opts); return; }
        const bk = e.target.closest('[data-blk]');
        if (bk) { area.focus(); document.execCommand('formatBlock', false, bk.dataset.blk); opts(''); store(); return; }
        const hc = e.target.closest('[data-hl]'); if (hc) { const c = hc.dataset.hl; area.focus(); hlSel(c);
          if (HLS.includes(c)) { st.hlc = S.hlc = c; const sp = b.querySelector('.tx-hlnow'); if (sp) { sp.dataset.hl = c; sp.firstElementChild.className = c === 'gelb' ? 'hl' : 'hl hl-' + c; }
            b.querySelectorAll('.tx-sw[data-hl]').forEach(x => x.setAttribute('aria-pressed', x.dataset.hl === c)); }
          opts(''); store(); return; }
        const c = e.target.closest('[data-cmd]');
        if (c) { area.focus(); document.execCommand(c.dataset.cmd, false, null); store(); return; }
        const sz = e.target.closest('[data-size]');
        if (sz) {
          const d = sz.dataset.size === '+' ? 1 : -1;
          if (sizeSel(d)) { store(); return; } // une partie du texte sélectionnée : seulement elle
          st.size = Math.max(14, Math.min(96, st.size + 4 * d)); area.style.fontSize = st.size + 'px'; trame(); save(); return;
        }
        if (e.target.closest('[data-act=trame]')) { st.onTrame = !st.onTrame; trame(); trameSnap(wd); save(); return; }
        if (e.target.closest('[data-act=pdf]')) exportPDF(area.innerHTML);
      });
      return () => document.removeEventListener('selectionchange', syncCtl);
    }
  },

  /* ----- Dictaphone : enregistrements gardés dans ce navigateur (IndexedDB), jamais envoyés ----- */
  rec: {
    icon: 'politics-speech', w: 440, h: 360, init: () => ({ recs: [] }),
    mount(b, wd) {
      const st = wd.state; st.recs = st.recs || [];
      let mr = null, stream = null, chunks = [], t0 = 0, tick = null, err = '';
      const urls = new Map();
      const fmt = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
      async function render() {
        if (mr) {
          b.innerHTML = `<div class="big"><div><div class="rc-live"><span class="rc-dot"></span><span class="rc-time">${fmt((Date.now() - t0) / 1000)}</span></div>
            <button class="btn rc-stop" data-act="stop">■ ${T('recStop')}</button></div></div>`;
          return;
        }
        b.innerHTML = `<div class="ctl"><button class="btn rc-go" data-act="go"><span class="rc-dot rc-dot--s"></span>${T('recStart')}</button>
            <label class="rc-fmt lbl-s">${T('recFmt')} <select class="inp inp--s" data-role="fmt">${[['mp3', 'MP3'], ['wav', 'WAV'], ['orig', T('recFmtOrig')]].map(([k, l]) => `<option value="${k}" ${k === (st.fmt || 'mp3') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <span class="lbl-s">${T('recLocal')}</span></div>
          ${err ? `<p class="lbl-s rc-err">${err}</p>` : ''}
          <div class="rc-list">${st.recs.length ? st.recs.map(r => `<div class="rc-item" data-id="${r.id}">
            <div class="rc-top"><b>${esc(r.n)}</b><span class="lbl-s">${new Date(r.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })} · ${fmt(r.dur)}</span><span style="flex:1"></span>
              <button class="btn btn--ghost btn--s" data-dl="${r.id}">${T('download')}</button><button class="w-x" data-del="${r.id}" title="${T('delete')}" aria-label="${T('delete')} ${esc(r.n)}">×</button></div>
            <audio controls preload="none" data-au="${r.id}"></audio></div>`).join('') : `<p class="lbl-s">${T('recEmpty')}</p>`}</div>`;
        for (const r of st.recs) { const u = await clipURL(r.id); const a = b.querySelector(`[data-au="${r.id}"]`); if (a && u) a.src = u; }
      }
      async function clipURL(id) {
        if (urls.has(id)) return urls.get(id);
        const c = await AudioDB.get(id).catch(() => null); if (!c) return null;
        const u = URL.createObjectURL(c.blob); urls.set(id, u); return u;
      }
      async function start() {
        err = '';
        if (!navigator.mediaDevices || !window.MediaRecorder) { err = T('recNoSupport'); render(); return; }
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { err = T('recDenied'); render(); return; }
        chunks = []; mr = new MediaRecorder(stream);
        mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        mr.onstop = async () => {
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), dur = (Date.now() - t0) / 1000, id = uid();
          stream.getTracks().forEach(t => t.stop()); stream = null; mr = null; clearInterval(tick);
          await AudioDB.put({ id, blob }).catch(() => { err = T('storageFull'); });
          if (!err) { st.recs.unshift({ id, n: `${T('recName')} ${st.recs.length + 1}`, dur, at: Date.now(), type: blob.type }); save(); }
          render();
        };
        mr.start(); t0 = Date.now(); render();
        tick = setInterval(() => { const t = $('.rc-time', b); if (t) t.textContent = fmt((Date.now() - t0) / 1000); }, 250);
      }
      b.addEventListener('change', e => { if (e.target.dataset.role === 'fmt') { st.fmt = e.target.value; save(); } });
      b.addEventListener('click', async e => {
        const a = e.target.closest('[data-act]');
        if (a && a.dataset.act === 'go') { start(); return; }
        if (a && a.dataset.act === 'stop') { if (mr && mr.state !== 'inactive') mr.stop(); return; }
        const dl = e.target.closest('[data-dl]');
        if (dl) { const r = st.recs.find(x => x.id === dl.dataset.dl), u = await clipURL(dl.dataset.dl); if (!u) return;
          const fmtK = st.fmt || 'mp3', base = r.n.replace(/[^\p{L}\p{N} _-]/gu, '') || 'audio';
          if (fmtK !== 'orig') { const old = dl.textContent; dl.disabled = true; dl.textContent = '…';
            try { const c = await AudioDB.get(r.id); download(`${base}.${fmtK}`, await audioConvert(c.blob, fmtK), fmtK === 'mp3' ? 'audio/mpeg' : 'audio/wav'); }
            catch (er) { console.warn(er); alertBox(T('recFmtErr')); } dl.disabled = false; dl.textContent = old; return; }
          const ext = /mp4|aac|m4a/.test(r.type || '') ? 'm4a' : /ogg/.test(r.type || '') ? 'ogg' : 'webm';
          const l = document.createElement('a'); l.href = u; l.download = `${r.n.replace(/[^\p{L}\p{N} _-]/gu, '')}.${ext}`; document.body.appendChild(l); l.click(); l.remove(); return; }
        const d = e.target.closest('[data-del]');
        if (d) { const r = st.recs.find(x => x.id === d.dataset.del); if (!r || !(await confirmBox(T('recDelQ').replace('{n}', esc(r.n)), T('delete')))) return;
          st.recs = st.recs.filter(x => x !== r); AudioDB.del(r.id).catch(() => {}); if (urls.has(r.id)) { URL.revokeObjectURL(urls.get(r.id)); urls.delete(r.id); } save(); render(); }
      });
      render();
      return () => { clearInterval(tick); if (mr && mr.state !== 'inactive') { mr.onstop = null; mr.stop(); } if (stream) stream.getTracks().forEach(t => t.stop()); urls.forEach(u => URL.revokeObjectURL(u)); };
    }
  },

  /* ----- Plan de classe : on clique un élève puis une place (marche aussi au doigt sur l'écran tactile) ----- */
  seats: {
    icon: 'class-lesson', w: 640, h: 460, sets: true, init: () => ({ classId: null, plans: {}, edit: false }),
    mount(b, wd) {
      const st = wd.state; st.plans = st.plans || {};
      if (!classById(st.classId)) st.classId = S.classes[0] ? S.classes[0].id : null;
      let sel = null, paint = null; // élève sélectionné ; peinture des tables en mode « Modifier la salle »
      const plan = () => { const p = st.plans[st.classId] = st.plans[st.classId] || { rows: 4, cols: 6, off: [], seat: {} }; return p; };
      // changer la taille de la grille sans déplacer les tables ni les élèves (index = ligne × colonnes + colonne)
      const regrid = (P, nr, nc, off) => {
        const mv = i => { const r = Math.floor(i / P.cols), c = i % P.cols; return r < nr && c < nc ? r * nc + c : -1; };
        const seat = {}; Object.keys(P.seat).forEach(k => { const j = mv(+k); if (j >= 0) seat[j] = P.seat[k]; });
        P.off = off ? off : P.off.map(mv).filter(j => j >= 0); P.seat = seat; P.rows = nr; P.cols = nc;
        Object.keys(P.seat).forEach(k => { if (P.off.includes(+k)) delete P.seat[k]; });
      };
      const applyLayout = (P, L) => {
        const seat = Object.values(P.seat); P.rows = L.rows; P.cols = L.cols; P.off = L.off.slice(); P.seat = {};
        const free = Array.from({ length: L.rows * L.cols }, (_, i) => i).filter(i => !P.off.includes(i));
        seat.slice(0, free.length).forEach((id, n) => { P.seat[free[n]] = id; }); // les élèves déjà placés restent placés (dans l'ordre)
      };
      const mini = L => { const c = 4; return `<svg viewBox="0 0 ${L.cols * c} ${L.rows * c + 3}" aria-hidden="true"><rect x="${L.cols * c / 2 - 5}" y="0" width="10" height="1.6" fill="#88004A"/>${Array.from({ length: L.rows * L.cols }, (_, i) => L.off.includes(i) ? '' : `<rect x="${(i % L.cols) * c + .5}" y="${Math.floor(i / L.cols) * c + 3.5}" width="${c - 1}" height="${c - 1}" rx=".6"/>`).join('')}</svg>`; };
      function render() {
        const cls = classById(st.classId);
        if (!cls) { b.innerHTML = `<div class="big"><div><p>${T('noClassHint')}</p><button class="btn" data-act="openClasses">${T('createClass')}</button></div></div>`; return; }
        const P = plan(), N = P.rows * P.cols, byId = id => cls.students.find(s => s.id === id);
        Object.keys(P.seat).forEach(k => { if (+k >= N || P.off.includes(+k) || !byId(P.seat[k])) delete P.seat[k]; });
        const seated = new Set(Object.values(P.seat)), bench = cls.students.filter(s => !seated.has(s.id));
        const desk = i => {
          if (P.off.includes(i)) return `<button class="st-desk is-off" data-desk="${i}" ${st.edit ? '' : 'tabindex="-1"'} aria-label="${T('seatAisle')}"></button>`;
          const s = byId(P.seat[i]);
          return `<button class="st-desk ${s ? 'is-full' : ''} ${s && isAbsent(cls.id, s.id) ? 'is-abs' : ''} ${s && sel === s.id ? 'is-sel' : ''}" data-desk="${i}">${s ? esc(s.name) : ''}</button>`;
        };
        b.innerHTML = `<div class="ctl"><select class="inp w-set" data-role="cls" aria-label="${T('class')}">${S.classes.map(c => `<option value="${c.id}" ${c.id === st.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
            <button class="btn btn--s" data-act="shuffle">${T('seatRandom')}</button>
            <button class="btn btn--ghost btn--s w-set" data-act="clear">${T('seatClear')}</button>
            <span style="flex:1"></span>
            <span class="full-only st-size w-set"><label class="lbl-s">${T('seatRows')} <input class="inp st-n" type="number" min="1" max="14" data-role="rows" value="${P.rows}"></label>
            <label class="lbl-s">${T('seatCols')} <input class="inp st-n" type="number" min="1" max="16" data-role="cols" value="${P.cols}"></label></span>
            <button class="btn btn--ghost btn--s full-only${st.edit ? '' : ' w-set'}" data-act="edit" aria-pressed="${st.edit}">${T('seatEdit')}</button></div>
          <div class="st-lays w-set"><span class="lbl-s">${T('seatLayouts')}</span>${SEAT_LAYOUTS.map(L => `<button class="st-lay" data-lay="${L.id}" title="${T('lay_' + L.id)}">${mini(L)}<span>${T('lay_' + L.id)}</span></button>`).join('')}
            <span class="st-rooms"><select class="inp" data-role="room" aria-label="${T('seatRoom')}"><option value="">${T('seatRoomPick')}</option>${(S.rooms || []).map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select>
            <button class="btn btn--ghost btn--s" data-act="roomSave">${T('seatRoomSave')}</button>${(S.rooms || []).length ? `<button class="btn btn--ghost btn--s" data-act="roomDel">${T('seatRoomDel')}</button>` : ''}</span></div>
          ${st.edit ? `<p class="lbl-s st-hint">${T('seatPaintHint')}</p>` : ''}
          <div class="st-room"><div class="st-front">${T('seatFront')}</div>
            <div class="st-grid${st.edit ? ' is-edit' : ''}" style="grid-template-columns:repeat(${P.cols},1fr);grid-template-rows:repeat(${P.rows},1fr)">${Array.from({ length: N }, (_, i) => desk(i)).join('')}</div></div>
          <div class="st-bench full-only" data-bench="1">${bench.length ? bench.map(s => `<button class="chip ${sel === s.id ? 'is-sel' : ''} ${isAbsent(cls.id, s.id) ? 'is-abs' : ''}" data-sid="${s.id}">${esc(s.name)}</button>`).join('') : `<span class="lbl-s">${st.edit ? T('seatEditHint') : T('seatAllPlaced')}</span>`}</div>`;
      }
      b.addEventListener('click', e => {
        if (e.target.closest('[data-act=openClasses]')) { openClasses(); return; }
        const P = st.classId && plan();
        const a = e.target.closest('[data-act]');
        if (a) {
          const k = a.dataset.act, cls = classById(st.classId);
          if (k === 'edit') st.edit = !st.edit;
          if (k === 'clear') P.seat = {};
          if (k === 'roomSave') {
            const nm = (window.prompt(T('seatRoomName'), '') || '').trim(); if (!nm) return;
            S.rooms = S.rooms || []; const ex = S.rooms.find(r => r.name === nm), L = { rows: P.rows, cols: P.cols, off: P.off.slice() };
            if (ex) Object.assign(ex, L); else S.rooms.push(Object.assign({ id: uid(), name: nm }, L));
          }
          if (k === 'roomDel') { const v = $('[data-role=room]', b).value, r = (S.rooms || []).find(x => x.id === v); if (!r) { toast(T('seatRoomPickFirst')); return; } S.rooms = S.rooms.filter(x => x !== r); }
          if (k === 'shuffle') {
            const free = Array.from({ length: P.rows * P.cols }, (_, i) => i).filter(i => !P.off.includes(i));
            const L = presentStudents(cls).map(s => s.id).concat(cls.students.filter(s => isAbsent(cls.id, s.id)).map(s => s.id));
            for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
            P.seat = {}; L.slice(0, free.length).forEach((id, n) => { P.seat[free[n]] = id; });
          }
          sel = null; save(); render(); return;
        }
        const ly = e.target.closest('[data-lay]'); if (ly && P) { const L = SEAT_LAYOUTS.find(x => x.id === ly.dataset.lay); applyLayout(P, L); if (L.id === 'free') st.edit = true; sel = null; save(); render(); return; }
        const ch = e.target.closest('[data-sid]'); if (ch) { sel = sel === ch.dataset.sid ? null : ch.dataset.sid; render(); return; }
        const dk = e.target.closest('[data-desk]');
        if (dk) {
          const i = +dk.dataset.desk;
          if (st.edit) return;
          if (P.off.includes(i)) return;
          const here = P.seat[i];
          if (sel) { const from = Object.keys(P.seat).find(k => P.seat[k] === sel); if (from !== undefined) { if (here) P.seat[from] = here; else delete P.seat[from]; } P.seat[i] = sel; sel = null; save(); }
          else if (here) sel = here;
          render(); return;
        }
        if (e.target.closest('[data-bench]') && sel) { const from = Object.keys(P.seat).find(k => P.seat[k] === sel); if (from !== undefined) delete P.seat[from]; sel = null; save(); render(); }
      });
      // peindre les tables : cliquer ou glisser sur les cases (ajoute ou enlève, selon la première case touchée)
      const setDesk = (P, i, on) => { if (on) P.off = P.off.filter(x => x !== i); else if (!P.off.includes(i)) { P.off.push(i); delete P.seat[i]; } };
      b.addEventListener('pointerdown', e => {
        const dk = e.target.closest('[data-desk]'); if (!st.edit || !dk || !st.classId) return; e.preventDefault();
        const P = plan(), i = +dk.dataset.desk; paint = P.off.includes(i); setDesk(P, i, paint); dk.classList.toggle('is-off', !paint); dk.textContent = '';
        const mv = ev => { const el = document.elementFromPoint(ev.clientX, ev.clientY), d = el && el.closest('[data-desk]'); if (!d || !b.contains(d)) return; setDesk(P, +d.dataset.desk, paint); d.classList.toggle('is-off', !paint); if (!paint) d.textContent = ''; };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); paint = null; save(); render(); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      });
      b.addEventListener('change', e => {
        const r = e.target.dataset.role; if (!r) return;
        if (r === 'cls') { st.classId = e.target.value; sel = null; }
        if (r === 'room') { const R = (S.rooms || []).find(x => x.id === e.target.value); if (R && st.classId) applyLayout(plan(), R); }
        if (r === 'rows' || r === 'cols') { const P = plan(); const v = Math.max(1, Math.min(r === 'rows' ? 14 : 16, +e.target.value || 1)); regrid(P, r === 'rows' ? v : P.rows, r === 'cols' ? v : P.cols); }
        save(); render();
      });
      const onCls = () => { if (!classById(st.classId)) st.classId = S.classes[0] ? S.classes[0].id : null; render(); };
      window.addEventListener('didac-classes', onCls);
      render();
      return () => window.removeEventListener('didac-classes', onCls);
    }
  },

  /* ----- Jeu de l'oie : plateau, dés, équipes, cartes (Mes listes), scores ----- */
  goose: {
    icon: 'trophy', w: 820, h: 560, init: () => ({ view: 'setup', cells: 30, dice: 1, nTeams: 4, names: [], listId: '', specials: true, teams: [], turn: 0, card: null, deck: [], last: [], msg: '', winner: null }),
    mount(b, wd) {
      const st = wd.state;
      const COLS = ['rot', 'blau', 'gruen', 'gelb', 'orange', 'pink', 'noir', 'gris3'];
      const DARK = ['rot', 'noir'];
      // types de cases : intitulé, couleur, effet (question d'une liste, avancer, reculer, rejouer, passer un tour), nombre de cases
      const TCOLS = ['gelb', 'blau', 'gruen', 'orange', 'pink', 'rot'], EFF = ['card', 'fwd', 'back', 'again', 'skip'];
      const defTypes = () => [{ id: 't1', label: '+2', color: 'gruen', effect: 'fwd', n: 2, count: 4, listId: '' }, { id: 't2', label: '−3', color: 'orange', effect: 'back', n: 3, count: 3, listId: '' }, { id: 't3', label: '↻', color: 'gelb', effect: 'again', n: 0, count: 2, listId: '' }];
      if (!Array.isArray(st.types)) st.types = st.specials === false ? [] : defTypes();
      if (!st.decks || typeof st.decks !== 'object') st.decks = {};
      const SYM = { card: '?', fwd: '+', back: '−', again: '↻', skip: '⏸' };
      const symOf = t => t.effect === 'fwd' ? '+' + (t.n || 2) : t.effect === 'back' ? '−' + (t.n || 3) : SYM[t.effect] || '';
      function cellMap() {
        const n = st.cells, TT = st.types.filter(t => EFF.includes(t.effect) && t.count > 0 && (t.effect === 'card' || st.bonus !== false)), left = TT.map(t => Math.min(+t.count || 0, 60)), seq = [];
        while (left.some(x => x > 0)) TT.forEach((t, i) => { if (left[i] > 0) { seq.push(t); left[i]--; } });
        const slots = n - 2, m = Math.min(seq.length, slots), map = {};
        if (st.fill) {
          // pas de cases blanches : bonus répartis, toutes les autres cases = questions, catégories en alternance
          const Q = st.types.filter(t => t.effect === 'card'), B = seq.filter(t => t.effect !== 'card'), mb = Math.min(B.length, slots);
          for (let i = 0; i < mb; i++) map[1 + Math.floor((i + .5) * slots / mb)] = B[i];
          if (Q.length) { let k = 0; for (let i = 1; i <= slots; i++) if (!map[i]) map[i] = Q[k++ % Q.length]; }
          return map;
        }
        for (let i = 0; i < m; i++) map[1 + Math.floor((i + .5) * slots / m)] = seq[i];
        return map;
      }
      const special = i => (i > 0 && i < st.cells - 1 && cellMap()[i]) || null;
      const deckCards = id => { const L = listById(id); return L ? listCards(L.text) : []; };
      const txtOn = c => c === 'rot' ? '#fff' : '#000';
      let busy = false;
      const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
      function typeRow(t, i) {
        const lists = S.lists || [];
        return `<div class="gs-type"><div class="gs-tcol" role="group" aria-label="${T('wColor')}">${TCOLS.map(c => `<button class="sw" data-tc="${i}:${c}" style="background:var(--d-${c})" aria-pressed="${t.color === c}" aria-label="${T('bg_' + c)}"></button>`).join('')}</div>
              <input class="inp gs-tl" data-tl="${i}" value="${esc(t.label)}" placeholder="${T('gooseLabel')}" aria-label="${T('gooseLabel')}" maxlength="40">
              ${t.effect === 'card' ? `<select class="inp" data-tli="${i}" aria-label="${T('gooseCards')}"><option value="">${T('gooseNoCards')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === t.listId ? 'selected' : ''}>${esc(l.name)} (${listCards(l.text).length})</option>`).join('')}</select><span></span>`
                : `<select class="inp" data-te="${i}" aria-label="${T('gooseEffect')}">${EFF.filter(e => e !== 'card').map(e => `<option value="${e}" ${t.effect === e ? 'selected' : ''}>${T('gooseEff_' + e)}</option>`).join('')}</select>${t.effect === 'fwd' || t.effect === 'back' ? `<input class="inp gs-n" type="number" min="1" max="12" data-tn="${i}" value="${t.n || 2}" aria-label="${T('gooseSteps')}">` : '<span></span>'}`}
              ${st.fill && t.effect === 'card' ? `<span class="lbl-s gs-cnt">${T('gooseAuto')}</span>` : `<label class="gs-cnt"><input class="inp gs-n" type="number" min="0" max="60" data-tk="${i}" value="${t.count}" aria-label="${T('gooseCount')}"> ${T('gooseCount')}</label>`}
              <button class="w-x" data-tdel="${i}" aria-label="${T('delete')}">×</button></div>`;
      }
      function setup() {
        const lists = S.lists || [];
        b.innerHTML = `<div class="gs-setup">
          <div class="gs-row"><label class="field"><span>${T('gooseCells')}</span><input class="inp gs-n" type="number" min="12" max="80" data-role="cells" value="${st.cells}"></label>
            <div class="field"><span>${T('gooseDice')}</span><div class="seg-s" role="group">${[1, 2].map(n => `<button data-dice="${n}" aria-pressed="${st.dice === n}">${n}</button>`).join('')}</div></div>
            <label class="field"><span>${T('gooseTeams')}</span><input class="inp gs-n" type="number" min="1" max="8" data-role="nTeams" value="${st.nTeams}"></label></div>
          <div class="gs-names">${Array.from({ length: st.nTeams }, (_, i) => `<label class="gs-name"><span class="gs-pawn" style="background:var(--d-${COLS[i]});color:${DARK.includes(COLS[i]) ? '#fff' : '#000'}">${i + 1}</span><input class="inp" data-name="${i}" value="${esc(st.names[i] || '')}" placeholder="${T('gooseTeam')} ${i + 1}"></label>`).join('')}</div>
          <div class="gs-row"><label class="field"><span>${T('gooseNormal')}</span><select class="inp" data-role="listId"><option value="">${T('gooseNoCards')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)} (${listCards(l.text).length})</option>`).join('')}</select></label></div>
          <div class="gs-types"><b>${T('gooseQTypes')}</b><span class="lbl-s">${T('gooseQTypesHint')}</span>
            <label class="chk"><input type="checkbox" data-role="fill" ${st.fill ? 'checked' : ''}> ${T('gooseFill')}</label>
            ${st.types.map((t, i) => t.effect === 'card' ? typeRow(t, i) : '').join('')}
            <div class="ctl" style="padding:0"><button class="btn btn--ghost btn--s" data-act="addType" data-kind="card">+ ${T('gooseQTypeAdd')}</button></div></div>
          <div class="gs-types"><label class="chk"><input type="checkbox" data-role="bonus" ${st.bonus !== false ? 'checked' : ''}> <b>${T('gooseBonus')}</b></label>
            ${st.bonus !== false ? `${st.types.map((t, i) => t.effect !== 'card' ? typeRow(t, i) : '').join('')}
            <div class="ctl" style="padding:0"><button class="btn btn--ghost btn--s" data-act="addType" data-kind="fwd">+ ${T('gooseBonusAdd')}</button><span class="lbl-s">${T('gooseTypesHint')}</span></div>` : ''}</div>
          <p class="lbl-s" style="margin:0">${lists.length ? T('gooseCardsHint') : T('gooseNoListHint')}</p>
          <div class="ctl" style="padding:0">${st.teams.length && !st.winner ? `<button class="btn btn--ghost" data-act="resume">${T('gooseResume')}</button>` : ''}<span style="flex:1"></span><button class="btn" data-act="new">${T('gooseStart')}</button></div></div>`;
      }
      function boardHTML() {
        const n = st.cells, r = b.getBoundingClientRect(), ratio = Math.max(.8, (r.width || 800) / Math.max(200, (r.height || 500) - 120));
        const cols = Math.max(4, Math.min(n, Math.round(Math.sqrt(n * ratio)))), rows = Math.ceil(n / cols);
        let cells = '';
        for (let i = 0; i < n; i++) {
          const row = Math.floor(i / cols), c = row % 2 ? cols - 1 - (i % cols) : i % cols, sp = special(i);
          const pawns = st.teams.map((t, k) => t.pos === i ? `<span class="gs-pawn ${k === st.turn ? 'is-turn' : ''}" style="background:var(--d-${COLS[k]});color:${DARK.includes(COLS[k]) ? '#fff' : '#000'}">${k + 1}</span>` : '').join('');
          cells += `<div class="gs-cell ${i === 0 ? 'is-start' : ''} ${i === n - 1 ? 'is-end' : ''} ${sp ? 'is-sp' : ''}" style="grid-row:${row + 1};grid-column:${c + 1};${sp ? `background:var(--d-${sp.color});color:${txtOn(sp.color)}` : ''}" ${sp ? `title="${esc(sp.label)}"` : ''}>
            <span class="gs-num">${i === 0 ? T('gooseGo') : i === n - 1 ? '🏁' : i}</span>${sp ? `<span class="gs-sp">${esc(sp.label.length <= 4 ? sp.label : symOf(sp))}</span>` : ''}<span class="gs-pawns">${pawns}</span></div>`;
        }
        const used = new Set(Object.values(cellMap()));
        const legend = st.types.filter(t => used.has(t)).map(t => `<span class="gs-leg"><span class="gs-legc" style="background:var(--d-${t.color});color:${txtOn(t.color)}">${esc(t.label.length <= 4 ? t.label : symOf(t))}</span>${esc(t.label)}${t.effect !== 'card' ? ` · ${T('gooseEff_' + t.effect)}${t.effect === 'fwd' || t.effect === 'back' ? ' ' + (t.n || 2) : ''}` : ''}</span>`).join('');
        return `${legend ? `<div class="gs-legend">${legend}</div>` : ''}<div class="gs-board" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${cells}</div>`;
      }
      function play() {
        const t = st.teams[st.turn], k = st.turn;
        b.innerHTML = `<div class="gs-score">${st.teams.map((x, i) => `<span class="gs-team ${i === st.turn ? 'is-turn' : ''}"><span class="gs-pawn" style="background:var(--d-${COLS[i]});color:${DARK.includes(COLS[i]) ? '#fff' : '#000'}">${i + 1}</span><b>${esc(x.n)}</b><span class="gs-pts" title="${T('goosePoints')}">${x.pts} ★</span></span>`).join('')}</div>
          ${boardHTML()}
          <div class="ctl gs-ctl"><span class="gs-who"><span class="gs-pawn" style="background:var(--d-${COLS[k]});color:${DARK.includes(COLS[k]) ? '#fff' : '#000'}">${k + 1}</span>${esc(t.n)}</span>
            <span class="gs-dice">${(st.last.length ? st.last : Array(st.dice).fill('?')).map(v => `<span class="gs-die">${v}</span>`).join('')}</span>
            <span class="lbl-s gs-msg">${st.msg || ''}</span><span style="flex:1"></span>
            <button class="btn" data-act="roll" ${busy || st.card || st.winner ? 'disabled' : ''}>${T('gooseRoll')}</button>
            <button class="btn btn--ghost btn--s" data-act="skip" ${busy || st.winner ? 'disabled' : ''}>${T('gooseNext')}</button>
            <button class="btn btn--ghost btn--s full-only" data-act="setup">${T('gooseSettings')}</button></div>
          ${st.card ? cardHTML() : ''}${st.winner ? endHTML() : ''}`;
      }
      function cardHTML() {
        const c = st.card;
        return `<div class="gs-over"><div class="gs-card"><span class="lbl-s">${esc(st.teams[st.turn].n)}</span>${c.tl ? `<span class="gs-legc gs-cardt" style="background:var(--d-${TCOLS.includes(c.tc) ? c.tc : 'gelb'});color:${txtOn(c.tc)}">${esc(c.tl)}</span>` : ''}<div class="gs-q">${esc(c.f)}</div>
          ${c.b ? (c.show ? `<div class="gs-a">${esc(c.b)}</div>` : `<button class="btn btn--ghost" data-act="show">${T('gooseShow')}</button>`) : ''}
          <div class="row" style="justify-content:center"><button class="btn" data-act="right">✓ ${T('gooseRight')}</button><button class="btn btn--black" data-act="wrong">✗ ${T('gooseWrong')}</button></div></div></div>`;
      }
      function endHTML() {
        const R = st.teams.map((t, i) => ({ t, i })).sort((a, b2) => (b2.t.pos - a.t.pos) || (b2.t.pts - a.t.pts));
        return `<div class="gs-over"><div class="gs-card">${ICON('trophy')}<div class="gs-q">${esc(st.teams[st.winner - 1].n)}</div>
          <ol class="gs-rank">${R.map(({ t, i }) => `<li><span class="gs-pawn" style="background:var(--d-${COLS[i]});color:${DARK.includes(COLS[i]) ? '#fff' : '#000'}">${i + 1}</span>${esc(t.n)} · ${t.pos === st.cells - 1 ? '🏁' : T('gooseCell') + ' ' + t.pos} · ${t.pts} ★</li>`).join('')}</ol>
          <div class="row" style="justify-content:center"><button class="btn" data-act="new">${T('gooseAgainBtn')}</button><button class="btn btn--ghost" data-act="setup">${T('gooseSettings')}</button></div></div></div>`;
      }
      const render = () => (st.view === 'setup' || !st.teams.length ? setup() : play());
      const wait = ms => new Promise(r => setTimeout(r, ms));
      function nextTurn() {
        st.last = []; st.msg = '';
        for (let k = 0; k < st.teams.length; k++) { st.turn = (st.turn + 1) % st.teams.length; const t = st.teams[st.turn]; if (!t.skip) break; t.skip = false; st.msg = T('gooseSkipMsg').replace('{t}', t.n); }
      }
      function drawCard(listId, key) {
        const C = deckCards(listId); if (!C.length) return null;
        let D = key === 'main' ? st.deck : st.decks[key];
        if (!Array.isArray(D) || !D.length || D.some(i => i >= C.length)) { D = [...C.keys()]; for (let i = D.length - 1; i > 0; i--) { const j = rnd(i + 1) - 1; [D[i], D[j]] = [D[j], D[i]]; } }
        const c = Object.assign({ show: false }, C[D.pop()]); if (key === 'main') st.deck = D; else st.decks[key] = D; return c;
      }
      async function walk(t, steps) {
        const dir = Math.sign(steps);
        for (let s = 0; s < Math.abs(steps); s++) { const np = t.pos + dir; if (np < 0 || np > st.cells - 1) break; t.pos = np; play(); await wait(220); }
      }
      async function roll() {
        if (busy) return; busy = true; st.msg = ''; const t = st.teams[st.turn];
        for (let i = 0; i < 8; i++) { st.last = Array.from({ length: st.dice }, () => rnd(6)); play(); await wait(70); }
        st.last = Array.from({ length: st.dice }, () => rnd(6)); const sum = st.last.reduce((a, c) => a + c, 0); play(); await wait(300);
        await walk(t, Math.min(sum, st.cells - 1 - t.pos));
        let again = false;
        if (t.pos === st.cells - 1) { st.winner = st.turn + 1; busy = false; save(); play(); return; }
        const sp = special(t.pos);
        if (sp && sp.effect !== 'card') { st.msg = `${sp.label} · ${T('gooseEff_' + sp.effect)}`; play(); await wait(700);
          if (sp.effect === 'fwd') await walk(t, Math.min(+sp.n || 2, st.cells - 1 - t.pos)); if (sp.effect === 'back') await walk(t, -(+sp.n || 3)); if (sp.effect === 'again') again = true; if (sp.effect === 'skip') t.skip = true; }
        if (t.pos === st.cells - 1) { st.winner = st.turn + 1; busy = false; save(); play(); return; }
        busy = false;
        st.card = sp && sp.effect === 'card' ? drawCard(sp.listId, sp.id) : drawCard(st.listId, 'main');
        if (st.card && sp && sp.effect === 'card') { st.card.tl = sp.label; st.card.tc = sp.color; }
        if (!st.card && !again) { save(); play(); await wait(600); nextTurn(); }
        else if (!st.card && again) st.msg = T('gooseAgain');
        st.again = again; save(); play();
      }
      b.addEventListener('click', e => {
        const dc = e.target.closest('[data-dice]'); if (dc) { st.dice = +dc.dataset.dice; save(); setup(); return; }
        const tc = e.target.closest('[data-tc]'); if (tc) { readNames(); const [i, c] = tc.dataset.tc.split(':'); st.types[+i].color = c; save(); setup(); return; }
        const td = e.target.closest('[data-tdel]'); if (td) { readNames(); st.types.splice(+td.dataset.tdel, 1); save(); setup(); return; }
        const ad = e.target.closest('[data-act=addType]'); if (ad) { readNames(); const used = st.types.map(t => t.color); const ef = ad.dataset.kind === 'fwd' ? 'fwd' : 'card'; st.types.push({ id: 't' + Date.now().toString(36), label: ef === 'fwd' ? '+2' : T('gooseTypeNew'), color: TCOLS.find(c => !used.includes(c)) || 'blau', effect: ef, n: 2, count: ef === 'fwd' ? 2 : 6, listId: '' }); save(); setup(); const f = b.querySelector(`[data-tl="${st.types.length - 1}"]`); if (f) { f.focus(); f.select(); } return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        const k = a.dataset.act;
        if (k === 'new') { readNames(); st.teams = Array.from({ length: st.nTeams }, (_, i) => ({ n: st.names[i] || `${T('gooseTeam')} ${i + 1}`, pos: 0, pts: 0 })); st.turn = 0; st.card = null; st.winner = null; st.last = []; st.msg = ''; st.deck = []; st.view = 'play'; }
        if (k === 'resume') { readNames(); st.teams.forEach((t, i) => { if (st.names[i]) t.n = st.names[i]; }); st.view = 'play'; }
        if (k === 'setup') { st.view = 'setup'; }
        if (k === 'roll') { roll(); return; }
        if (k === 'skip') { st.card = null; nextTurn(); }
        if (k === 'show' && st.card) st.card.show = true;
        if ((k === 'right' || k === 'wrong') && st.card) { if (k === 'right') st.teams[st.turn].pts++; st.card = null; if (st.again) { st.again = false; st.msg = T('gooseAgain'); st.last = []; } else nextTurn(); }
        save(); render();
      });
      function readNames() { b.querySelectorAll('[data-name]').forEach(inp => { st.names[+inp.dataset.name] = inp.value.trim(); }); }
      b.addEventListener('change', e => {
        const r = e.target.dataset.role, d0 = e.target.dataset; if (!r && d0.te === undefined && d0.tli === undefined && d0.tn === undefined && d0.tk === undefined) return; readNames();
        if (r === 'cells') st.cells = Math.max(12, Math.min(80, +e.target.value || 30));
        if (r === 'nTeams') st.nTeams = Math.max(1, Math.min(8, +e.target.value || 2));
        if (r === 'listId') { st.listId = e.target.value; st.deck = []; }
        if (r === 'specials') st.specials = e.target.checked;
        if (r === 'bonus') st.bonus = e.target.checked;
        if (r === 'fill') st.fill = e.target.checked;
        const d = e.target.dataset;
        if (d.te !== undefined) st.types[+d.te].effect = EFF.includes(e.target.value) ? e.target.value : 'card';
        if (d.tli !== undefined) st.types[+d.tli].listId = e.target.value;
        if (d.tn !== undefined) st.types[+d.tn].n = Math.max(1, Math.min(12, +e.target.value || 2));
        if (d.tk !== undefined) st.types[+d.tk].count = Math.max(0, Math.min(60, +e.target.value || 0));
        save(); setup();
      });
      b.addEventListener('input', e => { if (e.target.dataset.name !== undefined) { st.names[+e.target.dataset.name] = e.target.value.trim(); save(); } if (e.target.dataset.tl !== undefined) { st.types[+e.target.dataset.tl].label = e.target.value.slice(0, 40); save(); } });
      const ro = new ResizeObserver(() => { if (st.view === 'play' && !busy) play(); }); ro.observe(b);
      render();
      return () => ro.disconnect();
    }
  },

  /* ----- Intégrer : page externe dans un cadre (YouTube, LearningApps, Wordwall, Google Slides…) ----- */
  embed: {
    icon: 'computer-pc-desktop', w: 720, h: 460, big: true, compact: true, init: () => ({ url: '', src: '', compact: false }),
    mount(b, wd) {
      const st = wd.state;
      function render() {
        if (!st.src) {
          b.innerHTML = `<div class="em-set"><label class="field"><span>${esc(T('embedUrl'))}</span><input class="inp" data-role="url" value="${esc(st.url)}" placeholder="https://…"></label>
            <div class="ctl" style="padding:0;justify-content:flex-start"><button class="btn" data-act="show">${T('embedShow')}</button></div>
            <p class="lbl-s" style="margin:0">${T('embedHint')}</p>${st.err ? `<p class="lbl-s rc-err" style="margin:0">${T('embedBad')}</p>` : ''}</div>`;
          const i = $('[data-role=url]', b); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-act=show]', b).click(); } };
          return;
        }
        b.innerHTML = `<div class="em-box"><iframe src="${esc(st.src)}" title="${T('w_embed')}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation allow-popups-to-escape-sandbox" allow="fullscreen; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
          <div class="ctl full-only"><span class="lbl-s em-u">${esc(st.url)}</span><span style="flex:1"></span>
            <a class="btn btn--ghost btn--s" href="${esc(st.url)}" target="_blank" rel="noopener">${T('embedOpen')} ↗</a>
            <button class="btn btn--ghost btn--s" data-act="change">${T('embedChange')}</button></div>`;
      }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'show') { const raw = $('[data-role=url]', b).value; const src = embedSrc(raw); st.err = !src; if (src) { st.src = src; st.url = embedUrlOf(raw); } save(); render(); }
        if (a.dataset.act === 'change') { st.src = ''; save(); render(); }
      });
      render();
    }
  },

  /* ----- Exercices : texte lacunaire, associations, remettre dans l'ordre ----- */
  exo: {
    icon: 'task-list', w: 900, h: 600, big: true, init: () => ({ kind: 'gap', text: '', listId: '', view: 'edit', bank: true, play: null, pick: true }),
    mount(b, wd) {
      const st = wd.state;
      if (!st.texts) st.texts = { [st.kind]: st.text || '' };
      const KINDS = EXO_KINDS, KGLYPH = EXO_GLYPH;
      const PAIRK = ['match', 'memory', 'quiz', 'hangman', 'cross', 'search', 'wordle', 'sketch'];
      const MINN = { match: 2, order: 2, memory: 2, cross: 2, group: 2 };
      const minN = () => MINN[st.kind] || 1;
      const CHECKK = ['gap', 'match', 'order', 'qcm', 'group', 'matrix', 'cross', 'table', 'pins'];
      const SOLK = ['gap', 'table', 'cross', 'pins', 'search'];
      // placer sur l'image : « étiquette ; x ; y » (x, y en % de l'image), image dans st.pimg
      function pinsParse(t) { return String(t || '').replace(/\r/g, '').split('\n').map(l => l.split(/\s*;\s*/)).filter(a => a.length >= 3 && isFinite(parseFloat(a[a.length - 2])) && isFinite(parseFloat(a[a.length - 1])))
        .map(a => ({ t: a.slice(0, -2).join(', ').trim(), x: Math.max(0, Math.min(100, parseFloat(a[a.length - 2]))), y: Math.max(0, Math.min(100, parseFloat(a[a.length - 1]))) })); }
      const pinsText = P => P.map(p => `${String(p.t).replace(/;/g, ',').trim()} ; ${+p.x.toFixed(1)} ; ${+p.y.toFixed(1)}`).join('\n');
      // vidéo : 1re ligne = lien ; puis un bloc par arrêt : « m:ss Question », réponses (*juste) ou « = réponse/variante » ou rien (info)
      function vidParse(t) {
        const B = String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(bl => bl.split('\n').map(x => x.trim()).filter(Boolean)).filter(L => L.length);
        let url = ''; if (B.length && /^(https?:\/\/|fichier:)/i.test(B[0][0])) { url = B[0][0]; B[0] = B[0].slice(1); }
        const stops = B.filter(L => L.length).map(L => { const m = /^(\d{1,3}(?::\d{1,2}){0,2})(?:\s+(.*))?$/.exec(L[0]); if (!m) return null; const t0 = parseMS(m[1]), q = (m[2] || '').trim(), R = L.slice(1);
          if (R.length === 1 && R[0].startsWith('=')) return { t: t0, q, k: 'text', ans: R[0].slice(1).trim(), opts: [] };
          if (R.length >= 2) return { t: t0, q, k: 'qcm', ans: '', opts: R.slice(0, 6).map(x => ({ t: x.replace(/^[*+]\s*/, ''), ok: /^[*+]/.test(x) })) };
          return { t: t0, q, k: 'info', ans: '', opts: [] }; }).filter(x => x && isFinite(x.t));
        return { url, stops };
      }
      const vidText = V => [V.url.trim(), ...V.stops.map(x => { const head = `${fmtMS(x.t)} ${x.q.replace(/\n/g, ' ').trim()}`;
        if (x.k === 'text') return x.ans.trim() ? head + '\n= ' + x.ans.trim() : head;
        if (x.k === 'qcm') { const o = x.opts.filter(y => y.t.trim()); return o.length >= 2 ? [head, ...o.map(y => (y.ok ? '*' : '') + y.t.trim())].join('\n') : head; }
        return head; })].filter(Boolean).join('\n\n');
      const vGraded = x => x.k === 'text' ? !!x.ans.trim() : x.k === 'qcm' && x.opts.some(o => o.ok);
      const base = ch => String(ch).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const srLine = (n, a, z) => { const ax = a % n, ay = Math.floor(a / n), zx = z % n, zy = Math.floor(z / n), dx = Math.sign(zx - ax), dy = Math.sign(zy - ay), len = Math.max(Math.abs(zx - ax), Math.abs(zy - ay));
        if (!(ax === zx || ay === zy || Math.abs(zx - ax) === Math.abs(zy - ay))) return null; return Array.from({ length: len + 1 }, (_, k) => (ay + dy * k) * n + ax + dx * k); };
      const crossWord = f => String(f).replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue').replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const MAXERR = 7, WD_TRIES = 6;
      // mot mystère / dessine et devine : lettres A-Z sans accents, espaces et traits d'union gardés comme séparateurs
      const wdTok = f => { const out = []; [...String(f).replace(/ß/g, 'ss').replace(/[æ]/gi, 'ae').replace(/[œ]/gi, 'oe')].forEach(ch => { const l = base(ch); if (/^[a-z]$/.test(l)) out.push({ k: 'l', c: l.toUpperCase() }); else if (/[\s\-'’]/.test(ch) && out.length && out[out.length - 1].k !== 's') out.push({ k: 's' }); }); while (out.length && out[out.length - 1].k === 's') out.pop(); return out; };
      const wdWord = f => wdTok(f).filter(x => x.k === 'l').map(x => x.c).join('');
      function wdMarks(g, w) { const r = Array(w.length).fill('x'), left = {}; [...w].forEach((c, i) => { if (g[i] === c) r[i] = 'g'; else left[c] = (left[c] || 0) + 1; }); [...g].forEach((c, i) => { if (r[i] !== 'g' && left[c]) { r[i] = 'y'; left[c]--; } }); return r; }
      function wdKeys(w) { const u = [...new Set(w)], n = Math.min(26, Math.max(u.length + 4, Math.round(u.length * 1.6))), pool = 'EAISNRTOULDCMPVGBFHQJYXZKW'.split('').filter(c => !u.includes(c)); const extra = []; while (u.length + extra.length < n && pool.length) { const k = Math.floor(Math.random() * Math.min(pool.length, 12)); extra.push(pool.splice(k, 1)[0]); } return [...u, ...extra].sort().join(''); }
      function groupParse(t) { return String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(bl => bl.split('\n').map(x => x.trim()).filter(Boolean)).filter(L => L.length).map(L => ({ name: L[0].replace(/\s*:$/, ''), items: L.slice(1) })); }
      const groupText = C => C.filter(c => c.name.trim() || c.items.some(x => x.trim())).map(c => [c.name.trim() || '…', ...c.items.map(x => x.trim()).filter(Boolean)].join('\n')).join('\n\n');
      const splitCells = l => l.split(/\t|\s*;\s*/).map(x => x.trim());
      function mxParse(t) {
        const L = String(t || '').replace(/\r/g, '').split('\n').filter(x => x.trim()).map(splitCells);
        const cols = (L[0] || ['']).slice(1); while (cols.length && !cols[cols.length - 1]) cols.pop();
        return { cols, rows: L.slice(1).map(r => ({ t: r[0] || '', ok: cols.map((_, j) => /^[x✓✔*+1]$/i.test(r[j + 1] || '')) })) };
      }
      const mxText = X => [['', ...X.cols].join(' ; '), ...X.rows.map(r => [r.t, ...X.cols.map((_, j) => r.ok[j] ? 'x' : '')].join(' ; '))].join('\n');
      function tblParse(t) {
        const R = String(t || '').replace(/\r/g, '').split('\n').filter(x => x.trim()).map(l => splitCells(l).map(c => { const m = /^\*(.+)\*$/.exec(c); return m ? { t: m[1].trim(), blank: true } : { t: c, blank: false }; }));
        const w = Math.max(0, ...R.map(r => r.length)); R.forEach(r => { while (r.length < w) r.push({ t: '', blank: false }); });
        return R;
      }
      const tblText = R => R.map(r => r.map(c => c.blank && c.t ? `*${c.t}*` : c.t).join(' ; ')).join('\n');
      function crossLayout(W) {
        let best = null; const key = (x, y) => x + ',' + y;
        for (let att = 0; att < 40; att++) {
          let order = W.map((_, i) => i).sort((a, c) => W[c].a.length - W[a].a.length);
          if (att) { const f = order.shift(); order = [f, ...shuf(order)]; }
          const grid = new Map(), placed = [];
          const can = (a, x, y, d) => {
            const dx = d === 'h' ? 1 : 0, dy = 1 - dx; let cr = 0;
            if (grid.has(key(x - dx, y - dy)) || grid.has(key(x + dx * a.length, y + dy * a.length))) return -1;
            for (let k = 0; k < a.length; k++) {
              const cx = x + dx * k, cy = y + dy * k, g = grid.get(key(cx, cy));
              if (g) { if (g.ch !== a[k] || g[d]) return -1; cr++; }
              else if (grid.has(key(cx + dy, cy + dx)) || grid.has(key(cx - dy, cy - dx))) return -1;
            }
            return cr;
          };
          const put = (i, x, y, d) => { const a = W[i].a, dx = d === 'h' ? 1 : 0, dy = 1 - dx; for (let k = 0; k < a.length; k++) { const kk = key(x + dx * k, y + dy * k), g = grid.get(kk) || { ch: a[k] }; g[d] = true; grid.set(kk, g); } placed.push({ i, x, y, d }); };
          put(order[0], 0, 0, 'h');
          for (const i of order.slice(1)) {
            const a = W[i].a; let opt = null;
            for (const p of placed) { const bw = W[p.i].a; for (let j = 0; j < bw.length; j++) for (let k = 0; k < a.length; k++) if (bw[j] === a[k]) {
              const d = p.d === 'h' ? 'v' : 'h', cx = p.x + (p.d === 'h' ? j : 0), cy = p.y + (p.d === 'v' ? j : 0);
              const x = d === 'h' ? cx - k : cx, y = d === 'v' ? cy - k : cy, c = can(a, x, y, d);
              if (c > 0) { const sc = c * 10 - Math.abs(x) - Math.abs(y) + Math.random() * 3; if (!opt || sc > opt.sc) opt = { x, y, d, sc }; }
            } }
            if (opt) put(i, opt.x, opt.y, opt.d);
          }
          const xs = [], ys = []; grid.forEach((_, k) => { const [x, y] = k.split(',').map(Number); xs.push(x); ys.push(y); });
          const mx = Math.min(...xs), my = Math.min(...ys), w = Math.max(...xs) - mx + 1, h = Math.max(...ys) - my + 1;
          const sc = placed.length * 1000 - w * h - Math.abs(w - h) * 4;
          if (!best || sc > best.sc) best = { sc, w, h, words: placed.map(p => ({ i: p.i, x: p.x - mx, y: p.y - my, d: p.d, a: W[p.i].a })) };
        }
        best.words.sort((p, q) => p.y - q.y || p.x - q.x); const starts = {}; let num = 0;
        best.words.forEach(w => { const k = w.y * best.w + w.x; if (!starts[k]) starts[k] = ++num; w.n = starts[k]; });
        delete best.sc; return best;
      }
      const crossCells = L => { const m = {}; L.words.forEach(w => { for (let k = 0; k < w.a.length; k++) m[(w.y + (w.d === 'v' ? k : 0)) * L.w + w.x + (w.d === 'h' ? k : 0)] = w.a[k]; }); return m; };
      // cache des éditeurs visuels (garde les cases vides) : st['v_' + kind]
      function vcache(parse, ser) { const c = st['v_' + st.kind], p = parse(st.text); return c && ser(c) === ser(p) ? c : p; }
      const PAIR = ['blau', 'gelb', 'gruen', 'orange', 'pink', 'gris1'];
      const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const srcText = () => PAIRK.includes(st.kind) && listById(st.listId) ? listById(st.listId).text : st.text;
      const norm = x => String(x).trim().replace(/\s+/g, ' ').replace(/[’`]/g, "'").toLowerCase();
      // modèle de l'exercice
      function model() {
        const t = srcText();
        if (st.kind === 'gap') {
          const parts = t.split(/\*([^*\n]+)\*/); const gaps = [];
          for (let i = 1; i < parts.length; i += 2) gaps.push(parts[i].split('/').map(x => x.trim()).filter(Boolean));
          return { parts, gaps, n: gaps.length };
        }
        if (st.kind === 'match') { const P = listCards(t).filter(c => c.b); return { pairs: P, n: P.length }; }
        if (st.kind === 'group') {
          const cats = groupParse(t), items = []; cats.forEach((c, ci) => c.items.forEach(x => items.push({ t: x, c: ci })));
          return { cats, items, n: cats.length >= 2 ? items.length : 0 };
        }
        if (st.kind === 'matrix') { const X = mxParse(t), rows = X.rows.filter(r => r.t && r.ok.some(Boolean)); return { cols: X.cols, rows, n: X.cols.length >= 2 ? rows.length : 0 }; }
        if (st.kind === 'table') { const R = tblParse(t).filter(r => r.some(c => c.t)), gaps = []; R.forEach(r => r.forEach(c => { if (c.blank && c.t) gaps.push(c.t.split('/').map(x => x.trim()).filter(Boolean)); })); return { rows: R, gaps, n: gaps.length }; }
        if (st.kind === 'cross') { const W = listCards(t).map(p => ({ a: crossWord(p.f), f: p.f, clue: p.b })).filter(w => w.a.length >= 2 && w.clue); return { words: W, n: W.length }; }
        if (st.kind === 'search') { const W = listCards(t).map(p => ({ a: crossWord(p.f), f: p.f, clue: p.b })).filter(w => w.a.length >= 2 && w.a.length <= 15); return { words: W, n: W.length }; }
        if (st.kind === 'hangman') { const W = listCards(t).filter(p => /\p{L}/u.test(p.f)); return { words: W, n: W.length }; }
        if (st.kind === 'wordle' || st.kind === 'sketch') { const W = listCards(t).map(p => st.wside === 'b' && p.b ? { f: p.b, b: p.f } : p).filter(p => wdWord(p.f).length >= 2 && wdWord(p.f).length <= 24); return { words: W, n: W.length }; }
        if (st.kind === 'pins') { const I = pinsParse(t).filter(p => p.t); return { items: I, n: st.pimg ? I.length : 0 }; }
        if (AVK.includes(st.kind)) { const V = vidParse(t), stops = V.stops.slice().sort((a, c) => a.t - c.t), src = vidSrc(V.url); return { url: V.url, src, stops, nq: stops.filter(vGraded).length, n: src ? stops.length : 0 }; }
        if (st.kind === 'memory' || st.kind === 'quiz') { const P = listCards(t).filter(c => c.f && c.b); return { pairs: P, n: P.length }; }
        if (st.kind === 'qcm') {
          const qs = t.replace(/\r/g, '').split(/\n\s*\n/).map(bl => bl.split('\n').map(x => x.trim()).filter(Boolean)).filter(L => L.length >= 3)
            .map(L => { const opts = L.slice(1).map(x => ({ t: x.replace(/^[*+]\s*/, ''), ok: /^[*+]/.test(x) })); return { q: L[0], opts, multi: opts.filter(o => o.ok).length > 1 }; })
            .filter(q => q.opts.some(o => o.ok));
          return { qs, n: qs.length };
        }
        const L = t.split('\n').map(x => x.trim()).filter(Boolean);
        const items = L.length === 1 ? (L[0].includes('|') ? L[0].split('|').map(x => x.trim()).filter(Boolean) : L[0].split(/\s+/)) : L;
        return { items, words: L.length === 1, n: items.length };
      }
      function newPlay() {
        const M = model();
        if (st.kind === 'gap') st.play = { vals: M.gaps.map(() => ''), bank: shuf(M.gaps.map(g => g[0])), checked: false, sol: false, t0: Date.now() };
        if (st.kind === 'match') st.play = { right: shuf(M.pairs.map((_, i) => i)), links: {}, sel: null, checked: false, t0: Date.now() };
        if (st.kind === 'qcm') st.play = { qo: M.qs.map(q => shuf(q.opts.map((_, i) => i))), pick: M.qs.map(() => []), checked: false, t0: Date.now() };
        const t0 = Date.now(), ids = shuf([...Array(M.n).keys()]);
        if (st.kind === 'table') st.play = { vals: M.gaps.map(() => ''), bank: shuf(M.gaps.map(g => g[0])), checked: false, sol: false, t0 };
        if (st.kind === 'group') st.play = { pool: shuf(M.items.map((_, i) => i)), place: {}, sel: null, checked: false, t0 };
        if (st.kind === 'matrix') st.play = { pick: M.rows.map(() => []), checked: false, t0 };
        if (st.kind === 'memory') st.play = { cards: shuf(M.pairs.flatMap((_, i) => [i * 2, i * 2 + 1])), open: [], found: [], tries: 0, checked: false, t0 };
        if (st.kind === 'quiz') st.play = { ord: ids, i: 0, vals: [], res: [], checked: false, t0 };
        if (st.kind === 'search') st.play = { lay: searchLayout(M.words, !!st.sdiag), found: [], sel: null, checked: false, sol: false, t0 };
        if (st.kind === 'hangman') st.play = { ord: ids, i: 0, vals: [''], res: [], checked: false, t0 };
        if (st.kind === 'cross') { const lay = crossLayout(M.words); st.play = { lay, vals: Array(lay.w * lay.h).fill(''), dir: 'h', cur: -1, checked: false, sol: false, t0 }; }
        if (st.kind === 'wordle') st.play = { ord: ids, i: 0, rows: [], cur: '', keys: [], res: [], checked: false, t0 };
        if (st.kind === 'sketch') st.play = { ord: ids, i: 0, rev: [], go: 0, res: [], checked: false, t0 };
        if (st.kind === 'pins') st.play = { bank: shuf(M.items.map((_, i) => i)), place: {}, sel: null, checked: false, sol: false, t0 };
        if (AVK.includes(st.kind)) st.play = { done: [], ans: [], res: [], cur: -1, fb: false, ended: false, checked: false, t0 };
        if (st.kind === 'order') { let o = shuf(M.items.map((_, i) => i)); if (M.n > 1) while (o.every((v, i) => v === i)) o = shuf(o); st.play = { ord: o, sel: null, checked: false, t0: Date.now() }; }
      }
      function score() {
        const M = model(), P = st.play; let ok = 0;
        if (st.kind === 'gap') M.gaps.forEach((g, i) => { if (g.some(x => norm(x) === norm(P.vals[i]))) ok++; });
        if (st.kind === 'match') M.pairs.forEach((_, i) => { if (P.links[i] === i) ok++; });
        if (st.kind === 'order') P.ord.forEach((v, i) => { if (M.items[v] === M.items[i]) ok++; });
        if (st.kind === 'table') M.gaps.forEach((g, i) => { if (g.some(x => norm(x) === norm(P.vals[i]))) ok++; });
        if (st.kind === 'group') M.items.forEach((it, i) => { const c = P.place[i]; if (c !== undefined && M.cats[c] && M.cats[c].name === M.cats[it.c].name) ok++; });
        if (st.kind === 'matrix') M.rows.forEach((r, k) => { const good = r.ok.map((o, j) => o ? j : -1).filter(j => j >= 0), pk = P.pick[k] || []; if (good.length === pk.length && good.every(j => pk.includes(j))) ok++; });
        if (st.kind === 'memory') ok = P.found.length;
        if (st.kind === 'pins') M.items.forEach((it, m) => { const i = P.place[m]; if (i !== undefined && M.items[i] && norm(M.items[i].t) === norm(it.t)) ok++; });
        if (AVK.includes(st.kind)) { M.stops.forEach((x, i) => { if (vGraded(x) && P.res[i]) ok++; }); return { ok, n: M.nq }; }
        if (['quiz', 'hangman', 'wordle', 'sketch'].includes(st.kind)) ok = P.res.filter(Boolean).length;
        if (st.kind === 'search') return { ok: P.found.length, n: P.lay.words.length };
        if (st.kind === 'cross') { const L = P.lay; L.words.forEach(w => { let good = true; for (let k = 0; k < w.a.length; k++) { const c = (w.y + (w.d === 'v' ? k : 0)) * L.w + w.x + (w.d === 'h' ? k : 0); if ((P.vals[c] || '').toUpperCase() !== w.a[k]) good = false; } if (good) ok++; }); return { ok, n: L.words.length }; }
        if (st.kind === 'qcm') M.qs.forEach((q, k) => { const good = q.opts.map((o, i) => o.ok ? i : -1).filter(i => i >= 0); if (good.length === P.pick[k].length && good.every(i => P.pick[k].includes(i))) ok++; });
        return { ok, n: M.n };
      }
      function edit() {
        const lists = S.lists || [], listable = PAIRK.includes(st.kind);
        if (st.pick) {
          vKill();
          b.innerHTML = `<div class="ctl ex-head"><b class="ex-pick-t">${T('exoPickType')}</b><span style="flex:1"></span>${S.exos.length && !String(wd.id).startsWith('exl-') ? `<button class="btn btn--ghost btn--s" data-act="exoLib">★ ${T('exlMine')} (${S.exos.length})</button>` : ''}${st.text || st.kind !== 'gap' ? `<button class="btn btn--ghost btn--s" data-act="pickCancel">${T('cancel')}</button>` : ''}</div>
            <div class="ex-gal">${KINDS.map(k => `<button class="ex-gk ${k === st.kind ? 'is-on' : ''}" data-kind="${k}"><span class="ex-gl" aria-hidden="true">${KGLYPH[k]}</span><b>${T('exo_' + k)}</b><span class="lbl-s">${T('exoD_' + k)}</span></button>`).join('')}</div>`;
          return;
        }
        if (AVK.includes(st.kind) && !st.raw) { vRender('edit'); return; }
        vKill();
        b.innerHTML = `<div class="ctl ex-head"><button class="btn btn--ghost btn--s ex-type" data-act="pickType" title="${T('exoPickType')}"><span class="ex-gl" aria-hidden="true">${KGLYPH[st.kind]}</span> ${T('exo_' + st.kind)} ▾</button>
            ${listable ? `<select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>` : ''}
            <span style="flex:1"></span>
            ${wd.id && String(wd.id).startsWith('exl-') ? '' : `<button class="btn btn--ghost btn--s" data-act="exoLib" title="${T('exlMineHint')}">★ ${T('exlMine')}</button>`}
            <div class="seg-s full-only" role="group" aria-label="${T('exoEditor')}"><button data-raw="0" aria-pressed="${!st.raw}">${T('exoVisual')}</button><button data-raw="1" aria-pressed="${!!st.raw}">${T('exoRaw')}</button></div>
            <label class="btn btn--ghost btn--s full-only" title="${T('exoCsvHint')}">CSV<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden data-role="csv"></label>
            <button class="btn btn--ghost btn--s full-only" data-act="csvEx" title="${T('csvExHint')}">${T('csvEx')}</button></div>
          ${st.raw || (listable && listById(st.listId)) ? `<textarea class="inp rn-list ex-ta" data-role="text" placeholder="${T('exoPh_' + st.kind)}" aria-label="${T('exo_' + st.kind)}" ${listable && listById(st.listId) ? 'readonly' : ''}>${esc(srcText())}</textarea>` : `<div class="ve">${visual()}</div>`}
          <div class="ctl"><span class="lbl-s ex-help">${st.raw || (listable && listById(st.listId)) ? T('exoHelp_' + st.kind) : T('veHelp_' + veStepKey())}</span><span style="flex:1"></span>
            ${(st.kind === 'wordle' || st.kind === 'sketch') && listById(st.listId) ? `<div class="seg-s" role="group" aria-label="${T('wdSide')}" title="${T('wdSide')}"><span class="lbl-s">${T('wdSide')}</span><button data-wside="f" aria-pressed="${st.wside !== 'b'}">${T('expFront')}</button><button data-wside="b" aria-pressed="${st.wside === 'b'}">${T('expBack')}</button></div>` : ''}
            ${st.kind === 'search' ? `<label class="chk"><input type="checkbox" data-role="sdiag" ${st.sdiag ? 'checked' : ''}> ${T('srDiag')}</label>` : ''}
            ${st.kind === 'sketch' ? `<div class="seg-s" role="group" aria-label="${T('skTime')}"><span class="lbl-s">${T('skTime')}</span>${[60, 90, 120, 0].map(x => `<button data-sksec="${x}" aria-pressed="${(st.skSec === undefined ? 90 : st.skSec) === x}">${x ? x + ' s' : '∞'}</button>`).join('')}</div>` : ''}
            ${st.kind === 'gap' || st.kind === 'table' ? `<div class="seg-s" role="group" aria-label="${T('exoBank')}" title="${T('exoBankHint')}"><button data-bank="1" aria-pressed="${!!st.bank}">${T('exoBankOn')}</button><button data-bank="0" aria-pressed="${!st.bank}">${T('exoBankOff')}</button></div>` : ''}
            ${CHECKK.includes(st.kind) || st.kind === 'quiz' || AVK.includes(st.kind) ? `<label class="chk" title="${T('exoCorrHint')}"><input type="checkbox" data-role="corr" ${st.noCorr ? '' : 'checked'}> ${T('exoCorr')}</label>` : ''}
            <button class="btn" data-act="start">${T('exoStart')} (${model().n})</button></div>`;
        $('[data-act=start]', b).disabled = model().n < minN();
      }
      /* ---------- éditeur visuel ---------- */
      const WRE = /([\p{L}\p{N}][\p{L}\p{N}\-]*['’]?)/u;
      function gapTokens(text) {
        const out = []; const parts = String(text || '').split(/\*([^*\n]+)\*/);
        parts.forEach((p, i) => { if (i % 2) { out.push({ k: 'g', t: p }); return; } p.split(WRE).forEach((x, j) => { if (x) out.push({ k: j % 2 ? 'w' : 's', t: x }); }); });
        return out;
      }
      const gapText = T0 => T0.map(t => t.k === 'g' ? `*${t.t}*` : t.t).join('');
      const veStepKey = () => st.kind === 'gap' ? (st.gapStep === 'text' || !st.text.trim() ? 'gapText' : 'gapPick') : st.kind === 'order' ? (orderIsSentence() ? (st.gapStep === 'text' || !st.text.trim() ? 'ordText' : 'ordCut') : 'ordSteps') : st.kind === 'table' ? (st.gapStep === 'pick' && tblParse(st.text).some(r => r.some(c => c.t)) ? 'tablePick' : 'tableEdit') : st.kind;
      const orderIsSentence = () => (st.orderMode || 'sentence') === 'sentence';
      function visual() {
        const k = veStepKey();
        if (k === 'gapText' || k === 'ordText') return `<textarea class="inp rn-list ex-ta" data-role="vetext" placeholder="${T(k === 'gapText' ? 'vePasteText' : 'vePasteSentence')}">${esc(k === 'gapText' ? st.text : st.text.replace(/\s*\|\s*/g, ' '))}</textarea>
          <div class="ctl ve-next">${st.kind === 'order' ? orderModeSeg() : ''}<span style="flex:1"></span><button class="btn" data-ve="next">${T(k === 'gapText' ? 'veChooseGaps' : 'veCutBlocks')} →</button></div>`;
        if (k === 'gapPick') {
          const tk = gapTokens(st.text);
          return `<div class="ve-gap" data-vegap="1">${tk.map((t, i) => t.k === 's' ? esc(t.t).replace(/\n/g, '<br>') : `<span class="ve-${t.k}" data-t="${i}">${esc(t.t)}</span>`).join('')}</div>
            <div class="ctl ve-next"><button class="btn btn--ghost btn--s" data-ve="back">← ${T('veEditText')}</button><span class="lbl-s">${T('nGaps').replace('{n}', tk.filter(t => t.k === 'g').length)}</span><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="clearGaps">${T('veClearGaps')}</button></div>`;
        }
        if (k === 'ordCut') {
          const words = st.text.replace(/\s*\|\s*/g, ' | ').split(/\s+/).filter(Boolean), W = [], cut = [];
          words.forEach(w => { if (w === '|') { if (W.length) cut[W.length - 1] = true; } else W.push(w); });
          const all = !st.text.includes('|');
          return `<div class="ve-ord">${W.map((w, i) => `<span class="ve-blk ${i === 0 || all || cut[i - 1] ? 'is-start' : ''} ${i === W.length - 1 || all || cut[i] ? 'is-end' : ''}">${esc(w)}</span>${i < W.length - 1 ? `<button class="ve-cut ${all || cut[i] ? 'is-cut' : ''}" data-cut="${i}" title="${T('veCutHint')}" aria-label="${T('veCutHint')}">${all || cut[i] ? '✂' : '+'}</button>` : ''}`).join('')}</div>
            <div class="ctl ve-next"><button class="btn btn--ghost btn--s" data-ve="back">← ${T('veEditText')}</button>${orderModeSeg()}<span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="cutAll">${T('veEachWord')}</button></div>`;
        }
        if (k === 'ordSteps') {
          const L = st.text.split('\n').map(x => x.trim()).filter(Boolean); while (L.length < 2) L.push('');
          return `<div class="ve-rows">${L.map((x, i) => `<div class="ve-row"><span class="ex-pos">${i + 1}</span><input class="inp" data-vr="${i}" value="${esc(x)}" placeholder="${T('veStep')} ${i + 1}"><button class="w-x" data-vdel="${i}" aria-label="${T('delete')}">×</button></div>`).join('')}</div>
            <div class="ctl ve-next">${orderModeSeg()}<span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="addRow">+ ${T('veStep')}</button></div>`;
        }
        if (PAIRK.includes(k)) {
          const HD = { match: ['veLeft', 'veRight', 'vePair'], memory: ['veCardA', 'veCardB', 'vePair'], quiz: ['veQuestion', 'veAnswer', 'veQuestion'], hangman: ['veWord', 'veHint', 'veWord'], cross: ['veWord', 'veClue', 'veWord'], search: ['veWord', 'veHint', 'veWord'], wordle: ['veWord', 'wdClue', 'veWord'], sketch: ['veWord', 'veHint', 'veWord'] }[k];
          const P = listCards(st.text); while (P.length < 2) P.push({ f: '', b: '' });
          return `<div class="ve-rows"><div class="ve-row ve-hd"><span></span><b>${T(HD[0])}</b><b>${T(HD[1])}</b><span></span></div>${P.map((p, i) => `<div class="ve-row ve-2"><span class="ex-pos">${i + 1}</span><input class="inp" data-mf="${i}" value="${esc(p.f)}" aria-label="${T(HD[0])} ${i + 1}"><input class="inp" data-mb="${i}" value="${esc(p.b)}" aria-label="${T(HD[1])} ${i + 1}"><button class="w-x" data-vdel="${i}" aria-label="${T('delete')}">×</button></div>`).join('')}</div>
            <div class="ctl ve-next"><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="addRow">+ ${T(HD[2])}</button></div>`;
        }
        if (k === 'pins') {
          const Pn = pinsParse(st.text), imgBtns = `<label class="btn ${st.pimg ? 'btn--ghost btn--s' : ''}">${T(st.pimg ? 'changeImage' : 'chooseImage')}<input type="file" accept="image/*" hidden data-role="pimg"></label><button class="btn btn--ghost ${st.pimg ? 'btn--s' : ''}" data-ve="pimgSearch">${T('pinImgSearch')}</button>`;
          if (!st.pimg) return `<div class="big pn-empty"><div><p class="lbl-s">${T('pinImgHint')}</p><div class="ctl" style="justify-content:center">${imgBtns}</div></div></div>`;
          return `<div class="ve-pins"><div class="pn-wrap"><div class="pn-stage is-edit" data-pstage="1"><img src="${esc(st.pimg)}" alt="" draggable="false">${Pn.map((p, i) => `<button class="pn-dot is-edit" data-pdot="${i}" style="left:${p.x}%;top:${p.y}%" aria-label="${T('pinLabel')} ${i + 1}">${i + 1}</button>`).join('')}</div></div>
            <div class="ve-rows pn-list">${Pn.map((p, i) => `<div class="ve-row"><span class="ex-pos">${i + 1}</span><input class="inp" data-pl="${i}" value="${esc(p.t)}" placeholder="${T('pinLabel')} ${i + 1}"><button class="w-x" data-pdel="${i}" aria-label="${T('delete')}">×</button></div>`).join('') || `<p class="lbl-s">${T('pinNone')}</p>`}</div></div>
            <div class="ctl ve-next">${imgBtns}${st.pcred ? `<span class="lbl-s pn-cred">${esc(st.pcred)}</span>` : ''}</div>`;
        }
        if (k === 'group') {
          const C = vcache(groupParse, groupText); while (C.length < 2) C.push({ name: '', items: [] }); st.v_group = C;
          return `<div class="ve-grp">${C.map((c, i) => `<div class="ve-cat"><div class="ve-row"><span class="ex-pos">${i + 1}</span><input class="inp ve-qt" data-gc="${i}" value="${esc(c.name)}" placeholder="${T('veCategory')} ${i + 1}"><button class="w-x" data-gdel="${i}" aria-label="${T('delete')}">×</button></div>
            <textarea class="inp" data-gt="${i}" rows="5" placeholder="${T('veOnePerLine')}">${esc(c.items.join('\n'))}</textarea></div>`).join('')}</div>
            <div class="ctl ve-next"><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="addCat">+ ${T('veCategory')}</button></div>`;
        }
        if (k === 'matrix') {
          const X = mxParse(st.text); while (X.cols.length < 2) X.cols.push(''); if (!X.rows.length) X.rows.push({ t: '', ok: [] }, { t: '', ok: [] }, { t: '', ok: [] });
          return `<div class="ve-mx"><table><thead><tr><th></th>${X.cols.map((c, j) => `<th><div class="ve-mxc"><input class="inp" data-mxc="${j}" value="${esc(c)}" placeholder="${T('veColumn')} ${j + 1}"><button class="w-x" data-mxcdel="${j}" aria-label="${T('delete')}">×</button></div></th>`).join('')}<th><button class="btn btn--ghost btn--s" data-ve="addCol" title="${T('veColumn')}">+</button></th></tr></thead>
            <tbody>${X.rows.map((r, i) => `<tr><td><input class="inp" data-mxr="${i}" value="${esc(r.t)}" placeholder="${T('veLine')} ${i + 1}"></td>${X.cols.map((_, j) => `<td class="ve-mxk"><input type="checkbox" data-mxk="${i}:${j}" ${r.ok[j] ? 'checked' : ''} aria-label="${T('veRight1')}"></td>`).join('')}<td><button class="w-x" data-mxrdel="${i}" aria-label="${T('delete')}">×</button></td></tr>`).join('')}</tbody></table></div>
            <div class="ctl ve-next"><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="addRow">+ ${T('veLine')}</button></div>`;
        }
        if (k === 'tableEdit' || k === 'tablePick') {
          const R = tblParse(st.text); if (!R.length) for (let i = 0; i < 3; i++) R.push([0, 1, 2].map(() => ({ t: '', blank: false })));
          if (k === 'tablePick') return `<div class="ve-tbl"><table>${R.map((r, i) => `<tr>${r.map((c, j) => `<td class="${i ? '' : 'is-h'}"><button class="ve-tc ${c.blank ? 'is-blank' : ''}" data-tp="${i}:${j}" ${c.t ? '' : 'disabled'}>${esc(c.t) || '&nbsp;'}</button></td>`).join('')}</tr>`).join('')}</table></div>
            <div class="ctl ve-next"><button class="btn btn--ghost btn--s" data-ve="back">← ${T('veEditTable')}</button><span class="lbl-s">${T('nGaps').replace('{n}', R.flat().filter(c => c.blank && c.t).length)}</span></div>`;
          return `<div class="ve-tbl"><table>${R.map((r, i) => `<tr>${r.map((c, j) => `<td class="${i ? '' : 'is-h'}"><input class="inp ${c.blank ? 'is-blank' : ''}" data-tc="${i}:${j}" value="${esc(c.t)}"></td>`).join('')}<td><button class="w-x" data-trdel="${i}" aria-label="${T('delete')}">×</button></td></tr>`).join('')}
            <tr>${R[0].map((_, j) => `<td><button class="w-x" data-tcdel="${j}" aria-label="${T('delete')}">×</button></td>`).join('')}<td></td></tr></table></div>
            <div class="ctl ve-next"><button class="btn btn--ghost btn--s" data-ve="addRow">+ ${T('veLine')}</button><button class="btn btn--ghost btn--s" data-ve="addCol">+ ${T('veColumn')}</button><span style="flex:1"></span><button class="btn" data-ve="next">${T('veChooseCells')} →</button></div>`;
        }
        if (k === 'qcm') {
          const Q = qcmModel();
          return `<div class="ve-qcm">${Q.map((q, i) => `<div class="ve-q" data-q="${i}"><div class="ve-row ve-qh"><span class="ex-pos">${i + 1}</span><input class="inp ve-qt" data-qq="${i}" value="${esc(q.q)}" placeholder="${T('veQuestion')} ${i + 1}"><button class="w-x" data-qdel="${i}" aria-label="${T('delete')}">×</button></div>
            <div class="ctl ve-qn"><span class="lbl-s">${T('veNbAnswers')}</span><div class="seg-s" role="group" aria-label="${T('veNbAnswers')}">${[2, 3, 4, 5, 6].map(n => `<button data-qn="${i}:${n}" aria-pressed="${q.opts.length === n}">${n}</button>`).join('')}</div></div>
            <div class="ve-opts">${q.opts.map((o, j) => `<label class="ve-opt c${j % 6} ${o.ok ? 'is-ok' : ''}"><input type="checkbox" data-qok="${i}:${j}" ${o.ok ? 'checked' : ''} title="${T('veRight1')}" aria-label="${T('veRight1')}"><input class="inp" data-qo="${i}:${j}" value="${esc(o.t)}" placeholder="${T('veAnswer')} ${j + 1}"></label>`).join('')}</div></div>`).join('')}</div>
            <div class="ctl ve-next"><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-ve="addQ">+ ${T('veQuestion')}</button></div>`;
        }
        return '';
      }
      const orderModeSeg = () => `<div class="seg-s" role="group"><button data-omode="sentence" aria-pressed="${orderIsSentence()}">${T('veSentence')}</button><button data-omode="steps" aria-pressed="${!orderIsSentence()}">${T('veSteps')}</button></div>`;
      function qcmParse(t) { return String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(bl => bl.split('\n').map(x => x.trim()).filter(Boolean)).filter(L => L.length).map(L => ({ q: L[0], opts: L.slice(1).map(x => ({ t: x.replace(/^[*+]\s*/, ''), ok: /^[*+]/.test(x) })) })); }
      const qcmText = Q => Q.map(q => [q.q, ...q.opts.map(o => (o.ok ? '*' : '') + o.t)].join('\n')).join('\n\n');
      // structure visuelle du QCM (garde les cases vides) ; st.text reste la source pour le jeu
      const qcmClean = Q => Q.map(q => ({ q: q.q.trim(), opts: q.opts.map(o => ({ t: o.t.trim(), ok: o.ok })).filter(o => o.t) })).filter(q => q.q || q.opts.length);
      const blankQ = () => ({ q: '', opts: [{ t: '', ok: true }, { t: '', ok: false }, { t: '', ok: false }, { t: '', ok: false }] });
      function qcmModel() {
        let Q = Array.isArray(st.qcm) && qcmText(qcmClean(st.qcm)) === qcmText(qcmClean(qcmParse(st.text))) ? st.qcm : qcmParse(st.text);
        Q = Q.map(q => ({ q: q.q, opts: q.opts.slice(0, 6).map(o => ({ t: o.t, ok: !!o.ok })) }));
        Q.forEach(q => { while (q.opts.length < 2) q.opts.push({ t: '', ok: false }); });
        if (!Q.length) Q.push(blankQ());
        return (st.qcm = Q);
      }
      const qcmSet = Q => { st.qcm = Q; st.text = qcmText(qcmClean(Q)); };
      // lit l'éditeur (sans redessiner, pour garder le curseur)
      function veRead() {
        const k = veStepKey(), ve = $('.ve', b); if (!ve) return;
        if (k === 'ordSteps') st.text = [...ve.querySelectorAll('[data-vr]')].map(i => i.value.trim()).join('\n');
        if (k === 'pins') { const Pn = pinsParse(st.text); ve.querySelectorAll('[data-pl]').forEach(i => { if (Pn[+i.dataset.pl]) Pn[+i.dataset.pl].t = i.value; }); st.text = pinsText(Pn); }
        if (k === 'group') { st.v_group = [...ve.querySelectorAll('[data-gc]')].map(i => ({ name: i.value, items: ve.querySelector(`[data-gt="${i.dataset.gc}"]`).value.split('\n') })); st.text = groupText(st.v_group); }
        if (k === 'matrix') { const cols = [...ve.querySelectorAll('[data-mxc]')].map(i => i.value.trim().replace(/;/g, ',')); st.text = mxText({ cols, rows: [...ve.querySelectorAll('[data-mxr]')].map(i => ({ t: i.value.trim().replace(/;/g, ','), ok: cols.map((_, j) => ve.querySelector(`[data-mxk="${i.dataset.mxr}:${j}"]`).checked) })) }); }
        if (k === 'tableEdit') { const R = tblParse(st.text), out = []; ve.querySelectorAll('[data-tc]').forEach(i => { const [r2, c] = i.dataset.tc.split(':').map(Number); (out[r2] = out[r2] || [])[c] = { t: i.value.trim().replace(/;/g, ','), blank: !!(R[r2] && R[r2][c] && R[r2][c].blank) }; }); st.text = tblText(out); }
        if (PAIRK.includes(k)) st.text = [...ve.querySelectorAll('[data-mf]')].map(i => { const r2 = ve.querySelector(`[data-mb="${i.dataset.mf}"]`).value.trim().replace(/;/g, ','), l = i.value.trim().replace(/;/g, ','); return l || r2 ? (r2 ? `${l} ; ${r2}` : l) : ''; }).filter(Boolean).join('\n');
        if (k === 'qcm') qcmSet([...ve.querySelectorAll('[data-q]')].map(qd => ({ q: qd.querySelector('[data-qq]').value, opts: [...qd.querySelectorAll('[data-qo]')].map(o => ({ t: o.value, ok: qd.querySelector(`[data-qok="${o.dataset.qo}"]`).checked })) })));
        save(); refreshStart();
      }
      function refreshStart() { const s2 = $('[data-act=start]', b); if (s2) { const n = model().n; s2.textContent = `${T('exoStart')} (${n})`; s2.disabled = n < minN(); } }
      function veClick(e) {
        const t = e.target;
        const raw = t.closest('[data-raw]'); if (raw) { if (!st.raw && $('.ve', b)) veRead(); st.raw = raw.dataset.raw === '1'; save(); edit(); return true; }
        const om = t.closest('[data-omode]'); if (om) { st.orderMode = om.dataset.omode; st.gapStep = null; const L = st.text.split(om.dataset.omode === 'sentence' ? '\n' : (st.text.includes('|') ? '|' : '\n')).map(x => x.trim()).filter(Boolean); st.text = L.join(om.dataset.omode === 'sentence' ? (L.length > 1 ? ' | ' : ' ') : '\n'); save(); edit(); return true; }
        const pd = t.closest('[data-pdel]'); if (pd) { veRead(); const Pn = pinsParse(st.text); Pn.splice(+pd.dataset.pdel, 1); st.text = pinsText(Pn); save(); edit(); return true; }
        if (t.closest('[data-ve=pimgSearch]')) { imgPicker('', im => { st.pimg = im.src; st.pcred = [im.by, im.lic].filter(Boolean).join(' · ').slice(0, 200); save(); edit(); }); return true; }
        const v = t.closest('[data-ve]');
        if (v) {
          const a = v.dataset.ve, ta = $('[data-role=vetext]', b);
          if (a === 'next' && st.kind === 'table') { veRead(); st.gapStep = 'pick'; save(); edit(); return true; }
          if (a === 'next') { if (ta) st.text = st.kind === 'order' ? ta.value.replace(/\s+/g, ' ').trim() : ta.value; if (!st.text.trim()) { ta && ta.focus(); return true; } st.gapStep = 'pick'; }
          if (a === 'back') st.gapStep = 'text';
          if (a === 'clearGaps') st.text = st.text.replace(/\*([^*\n]+)\*/g, (m, x) => x.split('/')[0]);
          if (a === 'cutAll') st.text = st.text.replace(/\s*\|\s*/g, ' ');
          if (a === 'addRow') { veRead();
            if (st.kind === 'matrix') { const X = mxParse(st.text); while (X.cols.length < 2) X.cols.push(`${T('veColumn')} ${X.cols.length + 1}`); while (X.rows.length < 3) X.rows.push({ t: '', ok: [] }); X.rows.push({ t: '', ok: [] }); st.text = mxText(X); }
            else if (st.kind === 'table') { const R = tblParse(st.text); R.push((R[0] || [0, 1, 2]).map(() => ({ t: '', blank: false }))); st.text = tblText(R); }
            else st.text += (st.text ? '\n' : '') + (PAIRK.includes(st.kind) ? ' ; ' : ' '); }
          if (a === 'addCol') { veRead();
            if (st.kind === 'matrix') { const X = mxParse(st.text); while (X.cols.length < 2) X.cols.push(`${T('veColumn')} ${X.cols.length + 1}`); X.cols.push(`${T('veColumn')} ${X.cols.length + 1}`); st.text = mxText(X); }
            else { const R = tblParse(st.text); R.forEach(r2 => r2.push({ t: '', blank: false })); st.text = tblText(R); } }
          if (a === 'addCat') { veRead(); const C = vcache(groupParse, groupText); C.push({ name: '', items: [] }); st.v_group = C; save(); edit(); const f = b.querySelector(`[data-gc="${C.length - 1}"]`); if (f) f.focus(); return true; }
          if (a === 'addQ') { veRead(); const Q = qcmModel(); Q.push(blankQ()); qcmSet(Q); save(); edit(); const f = b.querySelector(`[data-qq="${Q.length - 1}"]`); if (f) f.focus(); return true; }
          save(); edit(); return true;
        }
        const cut = t.closest('[data-cut]');
        if (cut) {
          const i = +cut.dataset.cut, words = st.text.replace(/\s*\|\s*/g, ' | ').split(/\s+/).filter(Boolean), W = [], cuts = new Set();
          words.forEach(w => { if (w === '|') { if (W.length) cuts.add(W.length - 1); } else W.push(w); });
          if (!st.text.includes('|')) W.forEach((_, j) => { if (j < W.length - 1) cuts.add(j); });
          if (cuts.has(i)) cuts.delete(i); else cuts.add(i);
          st.text = W.map((w, j) => w + (j < W.length - 1 ? (cuts.has(j) ? ' | ' : ' ') : '')).join('');
          save(); edit(); return true;
        }
        const gd = t.closest('[data-gdel]'); if (gd) { veRead(); const C = vcache(groupParse, groupText); C.splice(+gd.dataset.gdel, 1); st.v_group = C; st.text = groupText(C); save(); edit(); return true; }
        const mcd = t.closest('[data-mxcdel]'), mrd = t.closest('[data-mxrdel]');
        if (mcd || mrd) { veRead(); const X = mxParse(st.text); while (X.cols.length < 2) X.cols.push(`${T('veColumn')} ${X.cols.length + 1}`); if (mcd) { const j = +mcd.dataset.mxcdel; X.cols.splice(j, 1); X.rows.forEach(r2 => r2.ok.splice(j, 1)); } else X.rows.splice(+mrd.dataset.mxrdel, 1); st.text = mxText(X); save(); edit(); return true; }
        const trd = t.closest('[data-trdel]'), tcd = t.closest('[data-tcdel]');
        if (trd || tcd) { veRead(); const R = tblParse(st.text); if (trd) R.splice(+trd.dataset.trdel, 1); else R.forEach(r2 => r2.splice(+tcd.dataset.tcdel, 1)); st.text = tblText(R); save(); edit(); return true; }
        const tp = t.closest('[data-tp]'); if (tp) { const [i, j] = tp.dataset.tp.split(':').map(Number), R = tblParse(st.text); if (R[i] && R[i][j]) R[i][j].blank = !R[i][j].blank; st.text = tblText(R); save(); edit(); return true; }
        const del = t.closest('[data-vdel]'); if (del) { veRead(); const L = st.text.split('\n'); L.splice(+del.dataset.vdel, 1); st.text = L.join('\n'); save(); edit(); return true; }
        const qd = t.closest('[data-qdel]'); if (qd) { veRead(); const Q = qcmModel(); Q.splice(+qd.dataset.qdel, 1); qcmSet(Q); save(); edit(); return true; }
        const qn = t.closest('[data-qn]'); if (qn) { veRead(); const [i, n] = qn.dataset.qn.split(':').map(Number), Q = qcmModel(), q = Q[i]; if (q) { while (q.opts.length < n) q.opts.push({ t: '', ok: false }); q.opts.length = n; } qcmSet(Q); save(); edit(); return true; }
        const tk = t.closest('.ve-gap [data-t]');
        if (tk && !skipClick) { const T0 = gapTokens(st.text), i = +tk.dataset.t, x = T0[i];
          if (x.k === 'w') x.k = 'g'; else if (x.k === 'g') T0.splice(i, 1, ...gapTokens(x.t.split('/')[0]));
          st.text = gapText(T0); save(); edit(); return true; }
        return false;
      }
      function csvExample() {
        const H = k => T('csvH_' + k), E = {
          gap: [[H('text')], ['Hier, je *suis* allé au cinéma avec *mes* amis.'], ['Nous *avons* mangé une pizza et nous *sommes* rentrés tard.'], ["Plusieurs réponses acceptées : il *ne/n'* aime pas les épinards."]],
          order: [[H('steps')], ['Se lever'], ['Se doucher'], ['Prendre le petit-déjeuner'], ["Aller à l'école"]],
          table: [['Infinitif', 'je', 'nous'], ['être', '*suis*', '*sommes*'], ['avoir', '*ai*', '*avons*'], ['aller', '*vais*', '*allons*']],
          match: [[H('term'), H('transl')], ['le chien', 'der Hund'], ['le chat', 'die Katze'], ['la maison', 'das Haus'], ["l'école", 'die Schule']],
          group: [['Masculin', 'Féminin'], ['le livre', 'la table'], ['le stylo', 'la gomme'], ['le cahier', 'la trousse']],
          matrix: [['', 'Vrai', 'Faux'], ['Berne est la capitale de la Suisse', 'x', ''], ['Le Rhône passe à Zurich', '', 'x'], ['On parle quatre langues en Suisse', 'x', '']],
          qcm: [[H('question'), H('right'), H('wrong'), H('wrong')], ['Quelle est la capitale de la Suisse ?', 'Berne', 'Zurich', 'Genève'], ['Je ___ à Berne demain.', 'vais', 'vas', 'va']],
          quiz: [[H('question'), H('answer')], ['der Hund', 'le chien/un chien'], ['die Katze', 'le chat/un chat'], ['2 × 7', '14']],
          hangman: [[H('word'), H('clue')], ['bibliothèque', 'On y emprunte des livres'], ['soleil', 'Il brille le jour'], ['grenouille', 'Elle saute et dit « coâ »']],
          cross: [[H('word'), H('clue')], ['chien', 'der Hund'], ['maison', 'das Haus'], ['soleil', 'die Sonne'], ['école', 'die Schule'], ['livre', 'das Buch']],
          wordle: [[H('word'), H('clue')], ['aéroport', 'On y prend l’avion'], ['bibliothèque', 'On y emprunte des livres'], ['parapluie', 'Il protège de la pluie']],
          sketch: [[H('word'), H('clue')], ['un vélo', ''], ['une girafe', ''], ['la pluie', '']],
          search: [[H('word'), H('clue')], ['chien', 'der Hund'], ['chat', 'die Katze'], ['cheval', 'das Pferd'], ['lapin', 'das Kaninchen'], ['souris', 'die Maus']],
          pins: [['la tête', '50', '12'], ['le bras', '22', '40'], ['la jambe', '45', '85']],
          audio: [['https://…/piste-12.mp3'], [''], ['0:20 Qui parle ?'], ['*une cliente'], ['un vendeur'], [''], ['0:45 Que veut-elle acheter ?'], ['= du pain/une baguette']],
          video: [['https://www.youtube.com/watch?v=…'], [''], ['0:35 Où est le personnage ?'], ['*à la gare'], ['au marché'], [''], ['1:10 Quel mot entends-tu ?'], ['= bonjour/salut']]
        };
        E.memory = E.match;
        const cell = v => /[;"\n,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        const csv = '﻿' + E[st.kind].map(r2 => r2.map(cell).join(';')).join('\r\n') + '\r\n';
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = `${T('csvExFile')}-${base(T('exo_' + st.kind)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }
      function hmState(word, g) {
        const letters = new Set([...word].map(base).filter(c => /^[a-z]$/.test(c)));
        const err = [...g].filter(l => !letters.has(l)).length;
        return { letters, err, won: [...letters].every(l => g.includes(l)), lost: err >= MAXERR };
      }
      function hmGuess(l) {
        const P = st.play, M = model(); if (!P || P.i >= M.n) return; const g = P.vals[P.i] || '', w = M.words[P.ord[P.i]];
        if (g.includes(l) || P.res[P.i] !== undefined) return; P.vals[P.i] = g + l;
        const s2 = hmState(w.f, P.vals[P.i]); if (s2.won || s2.lost) P.res[P.i] = s2.won;
        save(); play(); const f = b.querySelector('.ex-hm'); if (f) f.focus();
      }
      function qzOk() {
        const P = st.play, M = model(), inp = b.querySelector('[data-qz]'); if (!P || P.i >= M.n || !inp) return;
        const v = inp.value; if (!v.trim()) { inp.focus(); return; }
        P.vals[P.i] = v; P.res[P.i] = M.pairs[P.ord[P.i]].b.split('/').some(x => norm(x) === norm(v));
        save(); play(); const f = b.querySelector('[data-act=qzNext]'); if (f) f.focus();
      }
      function grpPlace(i, c) { const P = st.play; if (c < 0) delete P.place[i]; else P.place[i] = c; P.pool = [...P.pool.filter(x => x !== i), i]; P.sel = null; P.checked = false; save(); play(); }
      // mots croisés : saisie case par case
      function cwMove(c, step) {
        const P = st.play, L = P.lay, cells = crossCells(L), x = c % L.w, dx = P.dir === 'h' ? 1 : 0;
        const n = c + step * (dx ? 1 : L.w), nx = n % L.w;
        if (n < 0 || n >= L.w * L.h || (dx && Math.abs(nx - x) !== 1) || cells[n] === undefined) return false;
        const f = b.querySelector(`[data-cc="${n}"]`); if (f) { f.focus(); f.select(); } return true;
      }
      b.addEventListener('input', e => {
        if (e.target.dataset.qz !== undefined && st.play) { st.play.vals[st.play.i] = e.target.value; save(); return; }
        const c = e.target.dataset.cc; if (c === undefined || !st.play) return;
        const v = crossWord(e.target.value).slice(-1); e.target.value = v; st.play.vals[+c] = v; st.play.checked = false;
        b.querySelectorAll('[data-cc]').forEach(x => x.classList.remove('is-ok', 'is-ko')); save(); if (v) cwMove(+c, 1);
      });
      /* mots mêlés : glisser du premier au dernier mot, ou cliquer la 1re puis la dernière lettre */
      let srA = null, srHot = [];
      const srPaint = cells => { srHot.forEach(c => { const x = b.querySelector(`[data-sc="${c}"]`); if (x) x.classList.remove('is-hot'); }); srHot = cells || []; srHot.forEach(c => { const x = b.querySelector(`[data-sc="${c}"]`); if (x) x.classList.add('is-hot'); }); };
      const srCell = e => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.dataset && el.dataset.sc !== undefined && b.contains(el) ? +el.dataset.sc : null; };
      function srTry(a, z) {
        const P = st.play, L = P.lay, cells = srLine(L.n, a, z); if (!cells) return false; const key = cells.join(','), rev = cells.slice().reverse().join(',');
        const w = L.words.find(x => !P.found.includes(x.i) && (x.cells.join(',') === key || x.cells.join(',') === rev)); if (!w) return false;
        P.found.push(w.i); if (P.found.length >= L.words.length) { P.checked = true; P.dt = Date.now() - P.t0; } return true;
      }
      b.addEventListener('pointerdown', e => { if (st.kind !== 'search' || !st.play || st.view !== 'play' || P0sol()) return; const c = e.target.dataset && e.target.dataset.sc; if (c === undefined) return; e.preventDefault(); srA = +c; srPaint([srA]);
        const mv = ev => { const z = srCell(ev); if (z !== null) srPaint(srLine(st.play.lay.n, srA, z) || [srA]); };
        const up = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); const P = st.play, z = srCell(ev), a = srA; srA = null; srPaint([]); if (z === null) return;
          if (z === a) { if (P.sel !== null && P.sel !== a) { const ok = srTry(P.sel, a); P.sel = ok ? null : a; } else P.sel = P.sel === a ? null : a; }
          else { srTry(a, z); P.sel = null; }
          save(); play(); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); });
      const P0sol = () => !!(st.play && st.play.sol);
      b.addEventListener('pointerdown', e => { const c = e.target.dataset && e.target.dataset.cc; if (c !== undefined && st.play && document.activeElement === e.target) { st.play.dir = st.play.dir === 'h' ? 'v' : 'h'; save(); } });
      b.addEventListener('keydown', e => {
        const P = st.play; if (!P || st.view !== 'play') return;
        const c = e.target.dataset.cc;
        if (c !== undefined) {
          const AR = { ArrowRight: ['h', 1], ArrowLeft: ['h', -1], ArrowDown: ['v', 1], ArrowUp: ['v', -1] }[e.key];
          if (AR) { e.preventDefault(); P.dir = AR[0]; cwMove(+c, AR[1]); return; }
          if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); if (cwMove(+c, -1)) { const f = document.activeElement; f.value = ''; P.vals[+f.dataset.cc] = ''; save(); } }
          return;
        }
        if (e.target.dataset.qz !== undefined) { P.vals[P.i] = e.target.value; if (e.key === 'Enter') { e.preventDefault(); qzOk(); } return; }
        if (st.kind === 'wordle' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.closest('.ex-wd')) {
          if (e.key === 'Enter') { e.preventDefault(); const n = b.querySelector('[data-act=hmNext]'); if (n) n.click(); else wdKey('OK'); return; }
          if (e.key === 'Backspace') { e.preventDefault(); wdKey('BS'); return; }
          const l = base(e.key); if (e.key.length === 1 && /^[a-z]$/.test(l)) { e.preventDefault(); wdKey(l.toUpperCase()); }
          return;
        }
        if (st.kind === 'hangman' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.closest('.ex-hm')) {
          if (e.key === 'Enter') { const n = b.querySelector('[data-act=hmNext]'); if (n) { e.preventDefault(); n.click(); } return; }
          const l = base(e.key); if (e.key.length === 1 && /^[a-z]$/.test(l)) { e.preventDefault(); hmGuess(l); }
        }
      });
      // ordre : saisir un élément et le lâcher à sa place (déplacement, pas échange)
      let oDrag = null, oSkip = false;
      b.addEventListener('pointerdown', e => {
        const it = e.target.closest && e.target.closest('.ex-order [data-o]'); if (!it || !st.play || st.kind !== 'order' || e.button > 0) return;
        oDrag = { i: +it.dataset.o, x: e.clientX, y: e.clientY, el: it, on: false, ghost: null, to: null, pid: e.pointerId };
        window.addEventListener('pointermove', oMove, { passive: false }); window.addEventListener('pointerup', oEnd); window.addEventListener('pointercancel', oEnd);
      });
      const oTarget = (x, y) => { const el = document.elementFromPoint(x, y), r = el && el.closest('.ex-order .ex-row'); if (!r || !b.contains(r)) return null; const it = r.querySelector('[data-o]'); return it ? +it.dataset.o : null; };
      const oMove = e => {
        const D = oDrag; if (!D || e.pointerId !== D.pid) return;
        if (!D.on) { if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 6) return;
          D.on = true; const r = D.el.getBoundingClientRect(); D.dx = D.x - r.left; D.dy = D.y - r.top;
          D.k = r.width / (D.el.offsetWidth || r.width);
          D.ghost = D.el.cloneNode(true); D.ghost.className = 'ex-item ex-ghost'; Object.assign(D.ghost.style, { width: D.el.offsetWidth + 'px', height: D.el.offsetHeight + 'px', fontSize: getComputedStyle(D.el).fontSize });
          document.body.appendChild(D.ghost); D.el.closest('.ex-row').classList.add('is-drag'); b.querySelector('.ex-order').classList.add('is-dragging'); }
        e.preventDefault();
        D.ghost.style.transform = `translate(${e.clientX - D.dx}px, ${e.clientY - D.dy}px) scale(${D.k})`;
        const t = oTarget(e.clientX, e.clientY); if (t === D.to) return; D.to = t;
        b.querySelectorAll('.ex-row.is-over, .ex-row.is-over-a').forEach(x => x.classList.remove('is-over', 'is-over-a'));
        if (t !== null && t !== D.i) { const it = b.querySelector(`[data-o="${t}"]`); if (it) it.closest('.ex-row').classList.add(t > D.i ? 'is-over-a' : 'is-over'); }
        // défilement automatique près des bords de la zone d’exercice
        const sc = b.querySelector('.ex-play'); if (sc) { const r = sc.getBoundingClientRect(); if (e.clientY < r.top + 30) sc.scrollTop -= 12; else if (e.clientY > r.bottom - 30) sc.scrollTop += 12; }
      };
      const oEnd = e => {
        const D = oDrag; if (!D || e.pointerId !== D.pid) return; oDrag = null;
        window.removeEventListener('pointermove', oMove); window.removeEventListener('pointerup', oEnd); window.removeEventListener('pointercancel', oEnd); if (!D.on) return;
        D.ghost.remove(); oSkip = true; setTimeout(() => { oSkip = false; }, 0);
        const P = st.play, t = e.type === 'pointerup' ? oTarget(e.clientX, e.clientY) : null;
        if (P && t !== null && t !== D.i) { const v = P.ord.splice(D.i, 1)[0]; P.ord.splice(t, 0, v); P.sel = null; P.checked = false; save(); }
        play();
      };
      b.addEventListener('dragstart', e => { const gi = e.target.closest && e.target.closest('[data-gi]'); if (gi) { e.dataTransfer.setData('text/plain', gi.dataset.gi); e.dataTransfer.effectAllowed = 'move'; } });
      b.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('[data-gz]') && st.kind === 'group') e.preventDefault(); });
      b.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('[data-gz]'); if (!z || !st.play || st.kind !== 'group') return; e.preventDefault(); const i = parseInt(e.dataTransfer.getData('text/plain'), 10); if (i >= 0 && i < model().items.length) grpPlace(i, +z.dataset.gz); });
      /* ---------- mot mystère ---------- */
      let wdFocus = false;
      function wdKey(k) {
        const P = st.play, M = model(); if (!P || P.i >= M.n || P.res[P.i] !== undefined) return;
        const word = wdWord(M.words[P.ord[P.i]].f);
        if (k === 'BS') P.cur = P.cur.slice(0, -1);
        else if (k === 'OK') { if (P.cur.length !== word.length) return; const rows = P.rows[P.i] = P.rows[P.i] || []; rows.push(P.cur); P.cur = '';
          if (rows[rows.length - 1] === word) P.res[P.i] = true; else if (rows.length >= WD_TRIES) P.res[P.i] = false; }
        else if (/^[A-Z]$/.test(k) && P.cur.length < word.length) P.cur += k;
        wdFocus = true; save(); play(); const f = b.querySelector('.ex-wd'); if (f) f.focus({ preventScroll: true });
      }
      /* ---------- dessine et devine ---------- */
      let skT = null, skCol = '#000000';
      const skSec = () => st.skSec === undefined ? 90 : st.skSec;
      function skStop() { clearInterval(skT); skT = null; }
      function skHint(w, done) { const P = st.play; let j = 0; return wdTok(w.f).map(x => x.k === 's' ? '<span class="ex-sk-sp"></span>' : (() => { const k2 = j++; return `<span class="ex-sk-l">${done || P.rev.includes(k2) ? esc(x.c) : '_'}</span>`; })()).join(''); }
      function skReveal() { const P = st.play, M = model(), w = M.words[P.ord[P.i]], n = wdWord(w.f).length, hid = [...Array(n).keys()].filter(k2 => !P.rev.includes(k2)); if (hid.length <= 1) return; P.rev.push(hid[Math.floor(Math.random() * hid.length)]); save(); const h = $('.ex-sk-h', b); if (h) h.innerHTML = skHint(w, false); }
      function skTick() {
        const P = st.play, M = model(), el = $('.ex-sk-time', b); if (!P || !el || P.i >= M.n || P.res[P.i] !== undefined) { skStop(); return; }
        if (!P.go) { el.textContent = ''; return; }
        const sec = skSec(), t = (Date.now() - P.go) / 1000;
        if (!sec) { el.textContent = fmtMS(t); return; }
        const left = Math.max(0, sec - t); el.textContent = fmtMS(Math.ceil(left)); el.classList.toggle('is-low', left <= 10);
        const n = wdWord(M.words[P.ord[P.i]].f).length, auto = Math.floor(n / 2), due = Math.min(auto, Math.floor(t / sec * (auto + 1)));
        while ((P.autoRev || 0) < due) { P.autoRev = (P.autoRev || 0) + 1; skReveal(); }
        if (left <= 0) { P.res[P.i] = false; P.late = true; save(); play(); }
      }
      function skMount() {
        const cv = $('.ex-sk-cv', b); if (!cv) return; const box = cv.parentElement, g = cv.getContext('2d');
        const fit = () => { const r = box.getBoundingClientRect(), k = cv.offsetWidth ? r.width / cv.offsetWidth : 1; const w = Math.round(box.clientWidth * 2), h = Math.round(box.clientHeight * 2); if (cv.width !== w || cv.height !== h) { const old = cv.width ? g.getImageData(0, 0, cv.width, cv.height) : null; cv.width = w; cv.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); if (old) g.putImageData(old, 0, 0); } return k; };
        fit(); let last = null;
        const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height]; };
        cv.onpointerdown = e => { if (e.button) return; cv.setPointerCapture(e.pointerId); last = pt(e); g.beginPath(); g.arc(last[0], last[1], (skCol === 'erase' ? 24 : 5) / 2, 0, 7); g.fillStyle = skCol === 'erase' ? '#fff' : skCol; g.fill(); };
        cv.onpointermove = e => { if (!last) return; const p = pt(e); g.strokeStyle = skCol === 'erase' ? '#fff' : skCol; g.lineWidth = skCol === 'erase' ? 24 : 5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; };
        cv.onpointerup = cv.onpointercancel = () => { last = null; };
        skStop(); skTick(); skT = setInterval(skTick, 500);
      }
      function skClick(e) {
        const P = st.play, c = e.target.closest('[data-skc]');
        if (c) { skCol = c.dataset.skc; b.querySelectorAll('[data-skc]').forEach(x => x.classList.toggle('is-on', x === c)); return true; }
        const a = e.target.closest('[data-sk]'); if (!a) return false; const k = a.dataset.sk;
        if (k === 'show') { const wv = $('.ex-sk-word', b); if (wv) wv.hidden = !wv.hidden; return true; }
        if (k === 'go') { const wv = $('.ex-sk-word', b); if (wv) wv.hidden = true; const wt = $('.ex-sk-wait', b); if (wt) wt.remove(); if (!P.go) { P.go = Date.now(); P.autoRev = 0; save(); skTick(); } return true; }
        if (k === 'clear') { const cv = $('.ex-sk-cv', b); if (cv) { const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); } return true; }
        if (k === 'hint') { skReveal(); return true; }
        if (k === 'found' || k === 'pass') { P.res[P.i] = k === 'found'; P.late = false; save(); const cv = $('.ex-sk-cv', b), img = cv && cv.width ? cv.toDataURL() : null; play(); if (img) { const c2 = $('.ex-sk-cv', b), im = new Image(); im.onload = () => { if (c2) c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height); }; im.src = img; } return true; }
        return true;
      }
      /* ---------- placer sur l'image ---------- */
      function pinPlace(i, m) {
        const P = st.play; if (!P || P.sol) return;
        if (i === null || i === undefined) { if (P.place[m] !== undefined) { P.sel = P.place[m]; delete P.place[m]; P.checked = false; save(); } play(); return; }
        Object.keys(P.place).forEach(k2 => { if (P.place[k2] === i) delete P.place[k2]; });
        P.place[m] = i; P.sel = null; P.checked = false; save(); play();
      }
      b.addEventListener('dragstart', e => { const pc = e.target.closest && e.target.closest('[data-pc]'); if (pc) { e.dataTransfer.setData('text/plain', 'pc' + pc.dataset.pc); e.dataTransfer.effectAllowed = 'move'; } });
      b.addEventListener('dragover', e => { if (st.kind === 'pins' && e.target.closest && e.target.closest('[data-pm]')) e.preventDefault(); });
      b.addEventListener('drop', e => { const pm = e.target.closest && e.target.closest('[data-pm]'); if (!pm || st.kind !== 'pins' || !st.play) return; const d = e.dataTransfer.getData('text/plain'); if (!/^pc\d+$/.test(d)) return; e.preventDefault(); pinPlace(+d.slice(2), +pm.dataset.pm); });
      // éditeur : clic sur l'image = nouveau point ; glisser un point = le déplacer
      let pDrag = null;
      b.addEventListener('pointerdown', e => {
        if (st.kind !== 'pins' || st.view === 'play' || e.button) return;
        const stg = e.target.closest('[data-pstage]'); if (!stg) return; const img = $('img', stg); if (!img) return;
        const dot = e.target.closest('[data-pdot]'); e.preventDefault();
        const at = ev => { const r = img.getBoundingClientRect(); return { x: Math.max(0, Math.min(100, (ev.clientX - r.left) / r.width * 100)), y: Math.max(0, Math.min(100, (ev.clientY - r.top) / r.height * 100)) }; };
        if (!dot) { veRead(); const Pn = pinsParse(st.text), q = at(e); Pn.push({ t: '', x: q.x, y: q.y }); st.text = pinsText(Pn); save(); edit(); const f = b.querySelector(`[data-pl="${Pn.length - 1}"]`); if (f) f.focus(); return; }
        pDrag = { i: +dot.dataset.pdot, dot, x0: e.clientX, y0: e.clientY, on: false, at };
        const mv = ev => { if (!pDrag) return; if (!pDrag.on && Math.hypot(ev.clientX - pDrag.x0, ev.clientY - pDrag.y0) < 4) return; pDrag.on = true; const q = at(ev); pDrag.q = q; dot.style.left = q.x + '%'; dot.style.top = q.y + '%'; };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); const D = pDrag; pDrag = null; if (!D) return;
          if (D.on && D.q) { veRead(); const Pn = pinsParse(st.text); if (Pn[D.i]) { Pn[D.i].x = D.q.x; Pn[D.i].y = D.q.y; } st.text = pinsText(Pn); save(); edit(); }
          else { const f = b.querySelector(`[data-pl="${D.i}"]`); if (f) f.focus(); } };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
      /* ---------- vidéo avec questions ---------- */
      let vP = null, vUrl = '', vMode = '', vTick = null;
      function vKill() { clearInterval(vTick); vTick = null; if (vP) { vP.kill(); vP = null; } vUrl = ''; vMode = ''; }
      function vModel() { const V = vidParse(st.text), c = st.v_video; if (c && vidText(c) === vidText(V)) return c; st.v_video = V; return V; }
      function vSet(V) { st.v_video = V; st.text = vidText(V); save(); }
      function vStage(mode) {
        const M = model(), url = (vidParse(st.text).url || '').trim(), stg = $('.vx-stage', b);
        if (vP && vUrl === url && vMode === mode && stg && stg.firstChild) return true;
        vKill(); if (!stg) return false; stg.innerHTML = ''; vUrl = url; vMode = mode; const src = vidSrc(url);
        if (!src || (st.kind === 'audio') !== !!src.audio) { stg.innerHTML = `<div class="big"><p class="lbl-s">${st.kind === 'audio' ? (url ? T('audBad') : T('audHint')) : url ? T('vidBad') : T('vidHint')}</p></div>`; return false; }
        vP = vidPlayer(stg, src, ev => { if (ev === 'err' || ev === 'missing') { const e2 = $('.vx-err', b); if (e2) { e2.hidden = false; e2.textContent = ev === 'missing' ? T('audMissing') : T(st.kind === 'audio' ? 'audErr' : 'vidErr'); } } if (ev === 'end' && st.view === 'play' && st.play) { st.play.ended = true; vCheckEnd(); save(); vParts(); } });
        if (mode === 'play') vTick = setInterval(vLoop, 250);
        return true;
      }
      function vLoop() {
        const P = st.play; if (!P || !vP || P.cur >= 0) return; const M = model(), t = vP.t();
        const i = M.stops.findIndex((x, k) => !P.done[k] && x.t <= t + .15);
        if (i >= 0) { vP.pause(); P.cur = i; P.fb = false; save(); vParts(); const f = b.querySelector('.vx-q input, .vx-q button'); if (f) f.focus(); }
      }
      function vCheckEnd() { const P = st.play, M = model(); if (P && !P.checked && M.stops.every((_, k) => P.done[k]) && (P.ended || !M.stops.length || true)) { P.checked = true; P.dt = Date.now() - P.t0; } }
      function vRender(mode) {
        const M = model();
        if (!(b.querySelector(`.vx[data-vm="${mode}"]`) && vP && vMode === mode && vUrl === (vidParse(st.text).url || '').trim())) {
          vKill();
          b.innerHTML = mode === 'edit' ? `<div class="vx" data-vm="edit"><div class="ctl ex-head"><button class="btn btn--ghost btn--s ex-type" data-act="pickType" title="${T('exoPickType')}"><span class="ex-gl" aria-hidden="true">${KGLYPH[st.kind]}</span> ${T('exo_' + st.kind)} ▾</button>
              <input class="inp vx-url" data-role="vurl" value="${esc(vModel().url)}" placeholder="${T(st.kind === 'audio' ? 'audUrlPh' : 'vidUrlPh')}" aria-label="${T(st.kind === 'audio' ? 'audUrlPh' : 'vidUrlPh')}"><button class="btn btn--s" data-vx="url">${T('vidLoad')}</button>${st.kind === 'audio' ? `<label class="btn btn--ghost btn--s" title="${T('audFileHint')}">${T('audFile')}<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus" data-role="afile" hidden></label>` : ''}
              <div class="seg-s full-only" role="group" aria-label="${T('exoEditor')}"><button data-raw="0" aria-pressed="true">${T('exoVisual')}</button><button data-raw="1" aria-pressed="false">${T('exoRaw')}</button></div></div>
            <div class="vx-main"><div class="vx-stage"></div><div class="vx-side"></div></div>
            <p class="lbl-s vx-err rc-err" hidden>${T(st.kind === 'audio' ? 'audErr' : 'vidErr')}</p>
            <div class="ctl"><span class="lbl-s ex-help">${T('veHelp_' + st.kind)}</span><span style="flex:1"></span><label class="chk" title="${T('exoCorrHint')}"><input type="checkbox" data-role="corr" ${st.noCorr ? '' : 'checked'}> ${T('exoCorr')}</label><button class="btn" data-act="start">${T('exoStart')} (${M.n})</button></div></div>`
            : `<div class="vx" data-vm="play"><div class="vx-main is-play"><div class="vx-stage"></div><div class="vx-q" hidden></div></div><p class="lbl-s vx-err rc-err" hidden>${T(st.kind === 'audio' ? 'audErr' : 'vidErr')}</p><div class="vx-dots"></div><div class="ctl ex-foot"></div></div>`;
          vStage(mode);
          if (mode === 'play' && vP && st.play && !st.play.done.length) vP.seek(0);
        }
        vParts();
      }
      function vParts() {
        const M = model(), vx = $('.vx', b); if (!vx) return;
        if (vx.dataset.vm === 'edit') {
          const V = vModel(), side = $('.vx-side', b), KK = ['qcm', 'text', 'info'];
          side.innerHTML = `<div class="ctl vx-add"><button class="btn btn--s" data-vx="add" ${vidSrc(V.url) ? '' : 'disabled'}>+ ${T('vidAddHere')}</button></div>
            <div class="vx-list">${V.stops.map((x, i) => `<div class="vx-stop" data-vs="${i}"><div class="ve-row"><button class="btn btn--ghost btn--s vx-time" data-vx="go:${i}" title="${T('vidGo')}">▶</button><input class="inp vx-t" data-vt="${i}" value="${fmtMS(x.t)}" aria-label="${T('vidTime')}"><button class="btn btn--ghost btn--s" data-vx="now:${i}" title="${T('vidNow')}">⏱</button><span style="flex:1"></span><button class="w-x" data-vx="del:${i}" aria-label="${T('delete')}">×</button></div>
              <input class="inp ve-qt" data-vq="${i}" value="${esc(x.q)}" placeholder="${T(x.k === 'info' ? 'vidInfoPh' : 'veQuestion')}">
              <div class="seg-s" role="group">${KK.map(k2 => `<button data-vx="k:${i}:${k2}" aria-pressed="${x.k === k2}">${T('vidK_' + k2)}</button>`).join('')}</div>
              ${x.k === 'qcm' ? `<div class="ve-opts">${x.opts.map((o, j) => `<label class="ve-opt c${j % 6} ${o.ok ? 'is-ok' : ''}"><input type="checkbox" data-vok="${i}:${j}" ${o.ok ? 'checked' : ''} aria-label="${T('veRight1')}"><input class="inp" data-vo="${i}:${j}" value="${esc(o.t)}" placeholder="${T('veAnswer')} ${j + 1}"></label>`).join('')}</div>` : ''}
              ${x.k === 'text' ? `<input class="inp" data-va="${i}" value="${esc(x.ans)}" placeholder="${T('vidAnsPh')}">` : ''}</div>`).join('') || `<p class="lbl-s">${T('vidNone')}</p>`}</div>`;
          const s2 = $('[data-act=start]', b); if (s2) { s2.textContent = `${T('exoStart')} (${M.n})`; s2.disabled = M.n < 1; }
          return;
        }
        const P = st.play; if (!P) return; const nc = !!st.noCorr, q = $('.vx-q', b);
        if (P.cur >= 0 && M.stops[P.cur]) {
          const x = M.stops[P.cur], i = P.cur, a = P.ans[i], multi = x.k === 'qcm' && x.opts.filter(o => o.ok).length > 1, fb = P.fb && !nc;
          q.hidden = false;
          q.innerHTML = `<div class="vx-card"><b class="vx-qq">${esc(x.q)}</b>
            ${x.k === 'qcm' ? `<div class="vx-opts">${x.opts.map((o, j) => { const on = (a || []).includes(j); return `<button class="vx-opt c${j % 6} ${on ? 'is-on' : ''} ${fb ? (o.ok ? 'is-ok' : on ? 'is-ko' : '') : ''}" data-vx="pick:${j}" aria-pressed="${on}" ${P.fb ? 'disabled' : ''}>${multi ? '<span class="ex-box is-sq"></span>' : ''}${esc(o.t)}</button>`; }).join('')}</div>${multi && !P.fb ? `<span class="lbl-s">${T('exoMulti')}</span>` : ''}` : ''}
            ${x.k === 'text' ? `<input class="inp vx-in ${fb ? (P.res[i] ? 'is-ok' : 'is-ko') : ''}" data-role="vans" value="${esc(a || '')}" autocomplete="off" spellcheck="false" ${P.fb ? 'readonly' : ''} aria-label="${T('veAnswer')}">` : ''}
            ${fb && vGraded(x) ? `<p class="vx-fb ${P.res[i] ? 'is-ok' : 'is-ko'}">${P.res[i] ? T('qzRight') : T('qzWrong') + (x.k === 'text' ? ' ' + T('qzAnswerWas') + ' ' + esc(x.ans.split('/')[0]) : '')}</p>` : ''}
            <div class="ctl" style="justify-content:flex-end">${x.k === 'info' || P.fb ? `<button class="btn" data-vx="cont">${T('vidContinue')} ▶</button>` : `<button class="btn" data-vx="ok">${T('qzValidate')}</button>`}</div></div>`;
        } else { q.hidden = true; q.innerHTML = ''; }
        $('.vx-dots', b).innerHTML = M.stops.map((x, k) => `<span class="vx-dot ${P.done[k] ? (vGraded(x) && !nc ? (P.res[k] ? 'is-ok' : 'is-ko') : 'is-done') : ''} ${P.cur === k ? 'is-cur' : ''}" title="${fmtMS(x.t)}">${k + 1}</span>`).join('');
        const sc = P.checked && !nc ? score() : null;
        $('.ex-foot', b).innerHTML = `${sc ? `<span class="ex-score ${sc.ok === sc.n ? 'is-full' : ''}">${sc.ok} / ${sc.n}${sc.ok === sc.n ? ' ★' : ''}</span><span class="lbl-s">${fmtDur(P.dt)}</span>` : `<span class="lbl-s">${P.checked ? T('vidDone') : T('exoHint_' + st.kind)}</span>`}
          <span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="again">${T('restart')}</button>${st.locked ? '' : `<button class="btn btn--ghost btn--s full-only" data-act="edit">${T('edit')}</button>`}`;
      }
      function vRead() {
        const vx = $('.vx[data-vm=edit]', b); if (!vx) return; const V = vModel();
        const u = $('[data-role=vurl]', b); if (u) V.url = u.value.trim();
        V.stops.forEach((x, i) => { const tq = vx.querySelector(`[data-vt="${i}"]`), qq = vx.querySelector(`[data-vq="${i}"]`), aa = vx.querySelector(`[data-va="${i}"]`);
          if (tq && isFinite(parseMS(tq.value))) x.t = parseMS(tq.value); if (qq) x.q = qq.value; if (aa) x.ans = aa.value;
          x.opts.forEach((o, j) => { const oi = vx.querySelector(`[data-vo="${i}:${j}"]`), ok = vx.querySelector(`[data-vok="${i}:${j}"]`); if (oi) o.t = oi.value; if (ok) o.ok = ok.checked; }); });
        vSet(V); const s2 = $('[data-act=start]', b); if (s2) { const n = model().n; s2.textContent = `${T('exoStart')} (${n})`; s2.disabled = n < 1; }
      }
      function vClick(e) {
        const x = e.target.closest('[data-vx]'); if (!x) return false;
        const [a, i0, j0] = x.dataset.vx.split(':'), i = +i0, P = st.play, M = model();
        if (vMode === 'edit') {
          vRead(); const V = vModel();
          if (a === 'url') { vStage('edit'); vParts(); return true; }
          if (a === 'add') { const t = vP ? Math.floor(vP.t()) : 0; if (vP) vP.pause(); V.stops.push({ t, q: '', k: 'qcm', ans: '', opts: [{ t: '', ok: true }, { t: '', ok: false }, { t: '', ok: false }] }); V.stops.sort((p, c) => p.t - c.t); vSet(V); vParts(); const k = V.stops.findIndex(s3 => s3.t === t && !s3.q); const f = b.querySelector(`[data-vq="${k}"]`); if (f) f.focus(); return true; }
          if (a === 'del') { V.stops.splice(i, 1); vSet(V); vParts(); return true; }
          if (a === 'go' && V.stops[i] && vP) { vP.seek(V.stops[i].t); vP.play(); return true; }
          if (a === 'now' && V.stops[i] && vP) { V.stops[i].t = Math.floor(vP.t()); vSet(V); vParts(); return true; }
          if (a === 'k' && V.stops[i]) { const s3 = V.stops[i]; s3.k = j0; if (j0 === 'qcm') { while (s3.opts.length < 3) s3.opts.push({ t: '', ok: !s3.opts.length }); } vSet(V); vParts(); return true; }
          return true;
        }
        if (!P || P.cur < 0) return true; const s3 = M.stops[P.cur], k = P.cur;
        if (a === 'pick' && !P.fb) { const j = +i0, multi = s3.opts.filter(o => o.ok).length > 1, cur = P.ans[k] || []; P.ans[k] = multi ? (cur.includes(j) ? cur.filter(y => y !== j) : [...cur, j]) : [j]; save(); vParts(); return true; }
        if (a === 'ok') {
          if (s3.k === 'text') { const inp = $('[data-role=vans]', b), v = inp ? inp.value : ''; if (!v.trim()) { inp && inp.focus(); return true; } P.ans[k] = v; P.res[k] = s3.ans.split('/').some(y => norm(y) === norm(v)); }
          if (s3.k === 'qcm') { const pk = P.ans[k] || []; if (!pk.length) return true; const good = s3.opts.map((o, j) => o.ok ? j : -1).filter(j => j >= 0); P.res[k] = good.length === pk.length && good.every(j => pk.includes(j)); }
          if (st.noCorr) { a2cont(); return true; }
          P.fb = true; save(); vParts(); const f = b.querySelector('[data-vx=cont]'); if (f) f.focus(); return true;
        }
        if (a === 'cont') { a2cont(); return true; }
        return true;
        function a2cont() { P.done[k] = true; P.cur = -1; P.fb = false; vCheckEnd(); save(); vParts(); if (vP && !P.ended) vP.play(); }
      }
      b.addEventListener('input', e => { if (AVK.includes(st.kind) && e.target.closest('.vx[data-vm=edit]') && e.target.dataset.role !== 'vurl' && e.target.dataset.role !== 'corr') vRead(); });
      b.addEventListener('change', async e => { if (st.kind !== 'audio' || e.target.dataset.role !== 'afile') return; const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
        if (f.size > 60e6) { alertBox(T('audTooBig')); return; }
        const id = uid(); try { await AudioDB.put({ id, blob: f }); } catch (err) { alertBox(T('storageFull')); return; }
        vRead(); const V = vModel(), old = vidSrc(V.url); if (old && old.idb && old.idb !== id) AudioDB.del(old.idb).catch(() => { });
        V.url = 'fichier:' + id + ' ' + f.name.replace(/\s+/g, ' ').slice(0, 80); vSet(V); const u = $('[data-role=vurl]', b); if (u) u.value = V.url; vStage('edit'); vParts(); toast(esc(T('audLocalNote'))); });
      b.addEventListener('change', e => { if (AVK.includes(st.kind) && e.target.dataset.vok) { vRead(); e.target.closest('.ve-opt').classList.toggle('is-ok', e.target.checked); } });
      b.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        if (e.target.dataset.role === 'vurl') { e.preventDefault(); vRead(); vStage('edit'); vParts(); }
        if (e.target.dataset.role === 'vans') { e.preventDefault(); const bt = b.querySelector('[data-vx=ok], [data-vx=cont]'); if (bt) bt.click(); }
      });
      b.addEventListener('paste', e => {
        const tc = e.target.dataset && e.target.dataset.tc; if (tc === undefined) return;
        const txt = (e.clipboardData || window.clipboardData).getData('text/plain'); if (!/[\t\n]/.test(txt.trim())) return;
        e.preventDefault(); veRead();
        const [r0, c0] = tc.split(':').map(Number), R = tblParse(st.text), L = txt.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
        while (R.length < r0 + L.length) R.push([]);
        L.forEach((row, i) => row.forEach((v, j) => { R[r0 + i][c0 + j] = { t: v.trim().replace(/;/g, ','), blank: false }; }));
        const w = Math.max(...R.map(r => r.length)); R.forEach(r => { for (let j = 0; j < w; j++) if (!r[j]) r[j] = { t: '', blank: false }; });
        st.text = tblText(R); save(); edit();
      });
      // surligner plusieurs mots → un seul trou
      let skipClick = false;
      b.addEventListener('mouseup', () => {
        const sel = window.getSelection(); skipClick = false;
        if (!sel.rangeCount || sel.isCollapsed) return;
        const box = $('.ve-gap', b); if (!box || !box.contains(sel.anchorNode) || !box.contains(sel.focusNode)) return;
        const r = sel.getRangeAt(0), all = [...box.querySelectorAll('[data-t]')].filter(el => r.intersectsNode(el)).map(el => +el.dataset.t);
        if (!all.length) return;
        const i0 = Math.min(...all), i1 = Math.max(...all), T0 = gapTokens(st.text);
        // surligneur précis : on peut ne prendre qu'une partie d'un mot (ex. « j'ai » → « ai »)
        const inTok = (n, i) => { const el = (n.nodeType === 1 ? n : n.parentElement).closest('[data-t]'); return el && +el.dataset.t === i && n.nodeType === 3 && T0[i].k === 'w'; };
        const pre = inTok(r.startContainer, i0) ? T0[i0].t.slice(0, r.startOffset) : '';
        const post = inTok(r.endContainer, i1) ? T0[i1].t.slice(r.endOffset) : '';
        if (all.length < 2 && !pre && !post) return;
        const joined = T0.slice(i0, i1 + 1).map(x => x.k === 'g' ? x.t.split('/')[0] : x.t).join('');
        let mid = joined.slice(pre.length, joined.length - post.length), a2 = pre, z2 = post;
        const lead = /^\s*/.exec(mid)[0], trail = /\s*$/.exec(mid)[0]; a2 += lead; z2 = trail + z2; mid = mid.trim().replace(/\s+/g, ' ');
        if (!mid) return;
        T0.splice(i0, i1 - i0 + 1, ...[{ k: 's', t: a2 }, { k: 'g', t: mid }, { k: 's', t: z2 }].filter(x => x.t));
        st.text = gapText(T0); sel.removeAllRanges(); skipClick = true; save(); edit();
        setTimeout(() => { skipClick = false; }, 0);
      });
      b.addEventListener('input', e => { if (e.target.closest('.ve') && !e.target.dataset.role) veRead(); });
      b.addEventListener('change', e => { if (e.target.dataset.qok) { veRead(); e.target.closest('.ve-opt').classList.toggle('is-ok', e.target.checked); } });
      function play() {
        if (AVK.includes(st.kind)) { vRender('play'); return; }
        vKill(); skStop();
        const M = model(), P = st.play, ck = P.checked, nc = !!st.noCorr, sc = ck && !(nc && st.kind === 'quiz') ? score() : null;
        let body = '';
        if (st.kind === 'gap') {
          let g = 0;
          body = `${st.bank && !P.sol ? `<div class="ex-bank">${P.bank.map((w, i) => `<button class="chip ex-w ${P.vals.some(v => norm(v) === norm(w)) ? 'is-used' : ''}" data-bw="${i}">${esc(w)}</button>`).join('')}</div>` : ''}<div class="ex-gap">${M.parts.map((p, i) => i % 2 === 0 ? esc(p).replace(/\n/g, '<br>') : (() => { const k = g++, good = M.gaps[k].some(x => norm(x) === norm(P.vals[k]));
            return P.sol ? `<span class="ex-in is-sol">${esc(M.gaps[k][0])}</span>` : `<input class="ex-in ${ck ? (good ? 'is-ok' : 'is-ko') : ''}" data-gap="${k}" value="${esc(P.vals[k])}" size="${Math.max(4, ...M.gaps[k].map(x => x.length)) + 1}" autocomplete="off" spellcheck="false" aria-label="${T('exoGap')} ${k + 1}">`; })()).join('')}</div>
`;
        }
        if (st.kind === 'match') {
          const col = i => { const k = Object.keys(P.links).indexOf(String(i)); return k < 0 ? '' : `style="background:var(--d-${PAIR[k % PAIR.length]})"`; };
          const colR = j => { const i = Object.keys(P.links).find(k => P.links[k] === j); return i === undefined ? '' : col(+i); };
          body = `<div class="ex-match"><div class="ex-col">${M.pairs.map((p, i) => `<button class="ex-card ${P.sel === i ? 'is-sel' : ''} ${ck && P.links[i] !== undefined ? (P.links[i] === i ? 'is-ok' : 'is-ko') : ''}" data-l="${i}" ${col(i)}>${esc(p.f)}</button>`).join('')}</div>
            <div class="ex-col">${P.right.map(j => `<button class="ex-card" data-r="${j}" ${colR(j)}>${esc(M.pairs[j].b)}</button>`).join('')}</div></div>`;
        }
        if (st.kind === 'order') {
          body = `<div class="ex-order ${M.words ? 'is-words' : ''}">${P.ord.map((v, i) => `<div class="ex-row ${P.sel === i ? 'is-sel' : ''} ${ck ? (M.items[v] === M.items[i] ? 'is-ok' : 'is-ko') : ''}">
            ${M.words ? '' : `<span class="ex-pos">${i + 1}</span>`}<button class="ex-item" data-o="${i}">${esc(M.items[v])}</button>
            ${M.words ? '' : `<span class="ex-mv"><button class="tb" data-up="${i}" ${i ? '' : 'disabled'} aria-label="${T('moveUp')}">↑</button><button class="tb" data-dn="${i}" ${i < P.ord.length - 1 ? '' : 'disabled'} aria-label="${T('moveDown')}">↓</button></span>`}</div>`).join('')}</div>`;
        }
        if (st.kind === 'table') {
          let g = 0;
          body = `${st.bank && !P.sol ? `<div class="ex-bank">${P.bank.map((w, i) => `<button class="chip ex-w ${P.vals.some(v => norm(v) === norm(w)) ? 'is-used' : ''}" data-bw="${i}">${esc(w)}</button>`).join('')}</div>` : ''}<div class="ex-tblw"><table class="ex-tbl">${M.rows.map((r, i) => `<tr>${r.map(c => { const tag = i ? 'td' : 'th'; if (!(c.blank && c.t)) return `<${tag}>${esc(c.t)}</${tag}>`;
            const k = g++, good = M.gaps[k].some(x => norm(x) === norm(P.vals[k]));
            return `<${tag}>${P.sol ? `<span class="ex-in is-sol">${esc(M.gaps[k][0])}</span>` : `<input class="ex-in ${ck ? (good ? 'is-ok' : 'is-ko') : ''}" data-gap="${k}" value="${esc(P.vals[k])}" size="${Math.max(4, ...M.gaps[k].map(x => x.length)) + 1}" autocomplete="off" spellcheck="false" aria-label="${T('exoGap')} ${k + 1}">`}</${tag}>`; }).join('')}</tr>`).join('')}</table></div>
`;
        }
        if (st.kind === 'group') {
          const chip = i => { const c = P.place[i], cl = ck ? (c === undefined ? '' : (M.cats[c].name === M.cats[M.items[i].c].name ? 'is-ok' : 'is-ko')) : ''; return `<button class="ex-gi ${P.sel === i ? 'is-sel' : ''} ${cl}" data-gi="${i}" draggable="true">${esc(M.items[i].t)}</button>`; };
          body = `<div class="ex-grp"><div class="ex-pool" data-gz="-1">${P.pool.filter(i => P.place[i] === undefined).map(chip).join('') || `<span class="lbl-s">${T('grpAllPlaced')}</span>`}</div>
            <div class="ex-cats" style="--n:${M.cats.length}">${M.cats.map((c, ci) => `<div class="ex-cat" data-gz="${ci}"><div class="ex-cat-h">${esc(c.name)}</div><div class="ex-cat-b">${P.pool.filter(i => P.place[i] === ci).map(chip).join('')}</div></div>`).join('')}</div></div>`;
        }
        if (st.kind === 'matrix') {
          body = `<div class="ex-mxw"><table class="ex-mx"><thead><tr><th></th>${M.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${M.rows.map((r, k) => { const multi = r.ok.filter(Boolean).length > 1;
            return `<tr><th>${esc(r.t)}${multi ? ` <span class="lbl-s">(${T('exoMulti')})</span>` : ''}</th>${M.cols.map((_, j) => { const on = (P.pick[k] || []).includes(j), cl = ck ? (on ? (r.ok[j] ? 'is-ok' : 'is-ko') : (r.ok[j] && !st.locked ? 'is-miss' : '')) : '';
              return `<td><button class="ex-mxb ${on ? 'is-on' : ''} ${cl}" data-mx="${k}:${j}" aria-pressed="${on}" aria-label="${esc(r.t)} : ${esc(M.cols[j])}"><span class="ex-box ${multi ? 'is-sq' : ''}"></span></button></td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div>`;
        }
        if (st.kind === 'wordle') {
          if (P.i < M.n) {
            const w = M.words[P.ord[P.i]], tok = wdTok(w.f), word = wdWord(w.f), rows = P.rows[P.i] || [], r = P.res[P.i], done = r !== undefined;
            if (!P.keys[P.i]) P.keys[P.i] = wdKeys(word);
            const km = {}; rows.forEach(g => wdMarks(g, word).forEach((m, j) => { const c = g[j], o = km[c]; if (m === 'g' || (m === 'y' && o !== 'g') || (m === 'x' && !o)) km[c] = m; }));
            const line = (g, marks, cls) => { let j = 0; return `<div class="ex-wd-row ${cls || ''}">${tok.map(x => { if (x.k === 's') return '<span class="ex-wd-sp"></span>'; const k2 = j++, c = g[k2] || ''; return `<span class="ex-wd-t ${marks ? 'is-' + marks[k2] : c ? 'is-in' : ''}">${esc(c)}</span>`; }).join('')}</div>`; };
            const all = rows.map(g => line(g, wdMarks(g, word)));
            if (!done) all.push(line(P.cur, null, 'is-cur'));
            while (all.length < WD_TRIES) all.push(line('', null, 'is-empty'));
            body = `<div class="ex-wd" tabindex="0" style="--n:${tok.length}"><div class="lbl-s">${P.i + 1} / ${M.n} · ${word.length} ${T('wdLetters')}</div>${w.b ? `<div class="ex-wd-clue">${esc(w.b)}</div>` : ''}
              <div class="ex-wd-g">${all.join('')}</div>
              ${done ? `<div class="ex-qz-res ${r ? 'is-ok' : 'is-ko'}">${r ? '✓ ' + T('qzRight') : `✗ ${T('qzAnswerWas')} <b>${esc(w.f)}</b>`}</div><button class="btn" data-act="hmNext">${P.i + 1 < M.n ? T('qzNext') : T('qzEnd')} →</button>`
                : `<div class="ex-wd-k">${[...P.keys[P.i]].map(c => `<button class="ex-hk ${km[c] ? 'is-' + km[c] : ''}" data-wk="${c}">${c}</button>`).join('')}<button class="ex-hk ex-wd-bk" data-wk="BS" aria-label="${T('delete')}">⌫</button><button class="ex-hk ex-wd-ok" data-wk="OK" ${P.cur.length === word.length ? '' : 'disabled'}>${T('qzValidate')}</button></div>`}</div>`;
          } else body = `<div class="ex-qz-sum">${P.ord.map((o, i) => `<div class="ex-row ${P.res[i] ? 'is-ok' : 'is-ko'}"><span class="ex-pos">${P.res[i] ? '✓' : '✗'}</span><span class="ex-qz-l"><b>${esc(M.words[o].f)}</b>${P.res[i] ? ` <span class="lbl-s">(${(P.rows[i] || []).length} / ${WD_TRIES})</span>` : ''}</span></div>`).join('')}</div>`;
        }
        if (st.kind === 'sketch') {
          if (P.i < M.n) {
            const w = M.words[P.ord[P.i]], r = P.res[P.i], done = r !== undefined;
            body = `<div class="ex-sk"><div class="ctl ex-sk-top"><span class="lbl-s">${P.i + 1} / ${M.n}</span><span class="ex-sk-h" aria-live="polite">${skHint(w, done)}</span><span style="flex:1"></span><span class="ex-sk-time"></span>
                ${done ? '' : `<button class="btn btn--ghost btn--s" data-sk="show">${T('skShow')}</button>`}</div>
              <div class="ex-sk-box"><canvas class="ex-sk-cv"></canvas><div class="ex-sk-word" hidden><span class="lbl-s">${T('skSecret')}</span><b>${esc(w.f)}</b>${w.b ? `<span class="lbl-s">${esc(w.b)}</span>` : ''}<button class="btn" data-sk="go">${T('skGo')}</button></div>
                ${P.go || done ? '' : `<div class="ex-sk-wait"><button class="btn" data-sk="show">${T('skShowFirst')}</button><span class="lbl-s">${T('skWaitHint')}</span></div>`}
                ${done ? `<div class="ex-sk-res ${r ? 'is-ok' : 'is-ko'}"><b>${esc(w.f)}</b><span>${r ? '✓ ' + T('skFound') : '✗ ' + (P.late ? T('skTimeUp') : T('skPassed'))}</span><button class="btn" data-act="hmNext">${P.i + 1 < M.n ? T('qzNext') : T('qzEnd')} →</button></div>` : ''}</div>
              <div class="ctl ex-sk-tools"><span class="ex-sk-cols">${['#000000', '#8b0045', '#29b8d8', '#8cc63f', '#f5c300', '#ef7d00'].map((c, j) => `<button class="sw ${j ? '' : 'is-on'}" data-skc="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<button class="btn btn--ghost btn--s" data-skc="erase">${T('br_eraser')}</button><button class="btn btn--ghost btn--s" data-sk="clear">${T('clear')}</button></span>
                <span style="flex:1"></span>${done ? '' : `<button class="btn btn--ghost btn--s" data-sk="hint">+ ${T('skHintBtn')}</button><button class="btn btn--ghost btn--s" data-sk="pass">${T('skPass')}</button><button class="btn" data-sk="found">✓ ${T('skFoundBtn')}</button>`}</div></div>`;
          } else body = `<div class="ex-qz-sum">${P.ord.map((o, i) => `<div class="ex-row ${P.res[i] ? 'is-ok' : 'is-ko'}"><span class="ex-pos">${P.res[i] ? '✓' : '✗'}</span><span class="ex-qz-l"><b>${esc(M.words[o].f)}</b></span></div>`).join('')}</div>`;
        }
        if (st.kind === 'pins') {
          const used = new Set(Object.values(P.place)), lab = i => M.items[i] ? M.items[i].t : '';
          body = `<div class="ex-pins">${P.sol ? '' : `<div class="pn-bank">${P.bank.filter(i => !used.has(i)).map(i => `<button class="chip ex-w pn-chip ${P.sel === i ? 'is-sel' : ''}" data-pc="${i}" draggable="true">${esc(lab(i))}</button>`).join('') || `<span class="lbl-s">${T('grpAllPlaced')}</span>`}</div>`}
            <div class="pn-wrap"><div class="pn-stage ${P.sel !== null && P.sel !== undefined ? 'is-aim' : ''}"><img src="${esc(st.pimg)}" alt="" draggable="false">${M.items.map((p, m) => { const i = P.place[m], has = i !== undefined, good = has && norm(lab(i)) === norm(p.t), side = p.x > 62 ? 'is-l' : '';
              const tag = P.sol ? `<span class="pn-tag is-sol ${side}">${esc(p.t)}</span>` : has ? `<span class="pn-tag ${side} ${ck ? (good ? 'is-ok' : 'is-ko') : ''}">${esc(lab(i))}</span>` : '';
              return `<button class="pn-dot ${has ? 'is-full' : ''} ${ck && has ? (good ? 'is-ok' : 'is-ko') : ''}" data-pm="${m}" style="left:${p.x}%;top:${p.y}%" aria-label="${T('pinSpot')} ${m + 1}${has ? ' : ' + esc(lab(i)) : ''}"></button>${tag ? `<span class="pn-tw" style="left:${p.x}%;top:${p.y}%">${tag}</span>` : ''}`; }).join('')}</div></div>
            ${st.pcred ? `<p class="lbl-s pn-cred">${esc(st.pcred)}</p>` : ''}</div>`;
        }
        if (st.kind === 'memory') {
          const n = P.cards.length, cols = Math.ceil(Math.sqrt(n * 1.5));
          body = `<div class="ex-mem" style="--c:${cols}">${P.cards.map((c, i) => { const pr = c >> 1, up = P.open.includes(i) || P.found.includes(pr), txt = c & 1 ? M.pairs[pr].b : M.pairs[pr].f;
            return `<button class="ex-mc ${up ? 'is-up' : ''} ${P.found.includes(pr) ? 'is-ok' : ''}" data-mc="${i}" ${P.found.includes(pr) ? 'disabled' : ''} aria-label="${up ? esc(txt) : T('memCard') + ' ' + (i + 1)}">${up ? `<span>${esc(txt)}</span>` : '<span class="ex-mc-back">?</span>'}</button>`; }).join('')}</div>`;
        }
        if (st.kind === 'quiz') {
          if (P.i < M.n) {
            const p = M.pairs[P.ord[P.i]], r = P.res[P.i];
            body = `<div class="ex-qz"><div class="lbl-s">${P.i + 1} / ${M.n}</div><div class="ex-qz-card">${esc(p.f)}</div>
              ${r === undefined ? `<div class="ex-qz-in"><input class="inp" data-qz value="${esc(P.vals[P.i] || '')}" autocomplete="off" spellcheck="false" aria-label="${T('veAnswer')}" placeholder="${T('veAnswer')}…"><button class="btn" data-act="qzOk">${T('qzValidate')}</button></div>`
                : nc ? `<div class="ex-qz-res">${T('qzSaved')}</div><button class="btn" data-act="qzNext">${P.i + 1 < M.n ? T('qzNext') : T('qzEnd')} →</button>`
                : `<div class="ex-qz-res ${r ? 'is-ok' : 'is-ko'}">${r ? '✓ ' + T('qzRight') : `✗ ${st.locked ? T('qzWrong') : `${T('qzAnswerWas')} <b>${esc(p.b.split('/')[0].trim())}</b>`}`}</div><button class="btn" data-act="qzNext">${P.i + 1 < M.n ? T('qzNext') : T('qzEnd')} →</button>`}</div>`;
          } else if (nc) body = `<div class="ex-qz-sum"><p class="lbl-s">${T('qzSavedAll')}</p>${P.ord.map((o, i) => `<div class="ex-row"><span class="ex-pos">${i + 1}</span><span class="ex-qz-l"><b>${esc(M.pairs[o].f)}</b> · ${esc(P.vals[i] || '–')}</span></div>`).join('')}</div>`;
          else body = `<div class="ex-qz-sum">${P.ord.map((o, i) => `<div class="ex-row ${P.res[i] ? 'is-ok' : 'is-ko'}"><span class="ex-pos">${P.res[i] ? '✓' : '✗'}</span><span class="ex-qz-l"><b>${esc(M.pairs[o].f)}</b> · ${esc(P.vals[i] || '–')}${!P.res[i] && !st.locked ? ` <span class="lbl-s">→ ${esc(M.pairs[o].b.split('/')[0].trim())}</span>` : ''}</span></div>`).join('')}</div>`;
        }
        if (st.kind === 'hangman') {
          if (P.i < M.n) {
            const w = M.words[P.ord[P.i]], g = P.vals[P.i] || '', st2 = hmState(w.f, g);
            const parts = ['<line x1="150" y1="20" x2="150" y2="45"/>', '<circle cx="150" cy="62" r="17"/>', '<line x1="150" y1="79" x2="150" y2="135"/>', '<line x1="150" y1="95" x2="125" y2="118"/>', '<line x1="150" y1="95" x2="175" y2="118"/>', '<line x1="150" y1="135" x2="128" y2="172"/>', '<line x1="150" y1="135" x2="172" y2="172"/>'];
            body = `<div class="ex-hm" tabindex="0"><svg class="ex-hm-svg" viewBox="0 0 220 200" aria-label="${st2.err} / ${MAXERR}"><g><line x1="20" y1="190" x2="120" y2="190"/><line x1="55" y1="190" x2="55" y2="20"/><line x1="55" y1="20" x2="150" y2="20"/><line x1="55" y1="55" x2="90" y2="20"/></g><g class="ex-hm-man">${parts.slice(0, st2.err).join('')}</g></svg>
              <div class="ex-hm-r"><div class="lbl-s">${P.i + 1} / ${M.n}${w.b ? ` · ${T('veHint')} : ${esc(w.b)}` : ''}</div>
              <div class="ex-hm-w">${[...w.f].map(ch => { if (!/\p{L}/u.test(ch) || !/[a-z]/.test(base(ch))) return ch === ' ' ? '<span class="ex-hm-sp"></span>' : `<span class="ex-hm-c">${esc(ch)}</span>`; const ok = g.includes(base(ch)); return `<span class="ex-hm-c ${ok ? '' : 'is-hid'} ${!ok && st2.lost ? 'is-lost' : ''}">${ok || st2.lost ? esc(ch) : ''}</span>`; }).join('')}</div>
              ${st2.won || st2.lost ? `<div class="ex-qz-res ${st2.won ? 'is-ok' : 'is-ko'}">${st2.won ? '✓ ' + T('qzRight') : '✗ ' + T('hmLost')}</div><button class="btn" data-act="hmNext">${P.i + 1 < M.n ? T('qzNext') : T('qzEnd')} →</button>`
                : `<div class="ex-hm-k">${'abcdefghijklmnopqrstuvwxyz'.split('').map(l => `<button class="ex-hk ${g.includes(l) ? (st2.letters.has(l) ? 'is-ok' : 'is-ko') : ''}" data-hl="${l}" ${g.includes(l) ? 'disabled' : ''}>${l.toUpperCase()}</button>`).join('')}</div><div class="lbl-s">${T('hmErrors')} : ${st2.err} / ${MAXERR}</div>`}</div></div>`;
          } else body = `<div class="ex-qz-sum">${P.ord.map((o, i) => `<div class="ex-row ${P.res[i] ? 'is-ok' : 'is-ko'}"><span class="ex-pos">${P.res[i] ? '✓' : '✗'}</span><span class="ex-qz-l"><b>${esc(M.words[o].f)}</b></span></div>`).join('')}</div>`;
        }
        if (st.kind === 'cross') {
          const L = P.lay, cells = crossCells(L), nums = {}; L.words.forEach(w => { nums[w.y * L.w + w.x] = w.n; });
          const clue = d => L.words.filter(w => w.d === d).map(w => `<li data-cw="${w.n}:${d}"><b>${w.n}.</b> ${esc(M.words[w.i].clue)} <span class="lbl-s">(${w.a.length})</span></li>`).join('');
          body = `<div class="ex-cw"><div class="ex-cw-g" style="--w:${L.w};--h:${L.h}">${Array.from({ length: L.w * L.h }, (_, c) => cells[c] === undefined ? '<span class="ex-cw-x"></span>'
            : `<span class="ex-cw-c">${nums[c] ? `<i>${nums[c]}</i>` : ''}<input data-cc="${c}" maxlength="1" value="${esc(P.sol ? cells[c] : P.vals[c] || '')}" class="${ck && !P.sol ? ((P.vals[c] || '').toUpperCase() === cells[c] ? 'is-ok' : 'is-ko') : ''}" ${P.sol ? 'readonly' : ''} autocomplete="off" spellcheck="false" aria-label="${T('cwCell')}"></span>`).join('')}</div>
            <div class="ex-cw-l"><b>${T('cwAcross')}</b><ol>${clue('h')}</ol><b>${T('cwDown')}</b><ol>${clue('v')}</ol>${L.words.length < M.n ? `<p class="lbl-s">${T('cwSkipped').replace('{n}', M.n - L.words.length)}</p>` : ''}</div></div>`;
        }
        if (st.kind === 'search') {
          const L = P.lay, own = {}; L.words.forEach((w, k) => { if (P.found.includes(w.i) || P.sol) w.cells.forEach(c => { own[c] = k; }); });
          body = `<div class="ex-sr"><div class="ex-sr-g" style="--n:${L.n}" data-srg="1">${[...L.g].map((ch, c) => `<span class="ex-sr-c ${own[c] !== undefined ? 'is-f sr' + (own[c] % 6) : ''} ${P.sel === c ? 'is-sel' : ''}" data-sc="${c}">${ch}</span>`).join('')}</div>
            <ul class="ex-sr-l">${L.words.map((w, k) => { const f = P.found.includes(w.i) || P.sol, x = M.words[w.i] || {}; return `<li class="${f ? 'is-f sr' + (k % 6) : ''}">${x.clue && !f ? esc(x.clue) + ` <span class="lbl-s">(${w.a.length})</span>` : esc(x.f || w.a)}</li>`; }).join('')}</ul>${L.skip ? `<p class="lbl-s">${T('cwSkipped').replace('{n}', L.skip)}</p>` : ''}</div>`;
        }
        if (st.kind === 'qcm') {
          body = `<div class="ex-qcm">${M.qs.map((q, k) => `<div class="ex-q"><div class="ex-qt"><span class="ex-pos">${k + 1}</span>${esc(q.q)}${q.multi ? ` <span class="lbl-s">(${T('exoMulti')})</span>` : ''}</div>
            <div class="ex-opts">${(P.qo[k] || []).map(i => { const o = q.opts[i], on = P.pick[k].includes(i);
              const cl = ck ? (on ? (o.ok ? 'is-ok' : 'is-ko') : (o.ok && !st.locked ? 'is-miss' : '')) : '';
              return `<button class="ex-opt ${on ? 'is-on' : ''} ${cl}" data-qk="${k}" data-qi="${i}" aria-pressed="${on}"><span class="ex-box ${q.multi ? 'is-sq' : ''}"></span>${esc(o.t)}</button>`; }).join('')}</div></div>`).join('')}</div>`;
        }
        b.innerHTML = `<div class="ex-play">${body}</div>
          <div class="ctl ex-foot">${sc ? `<span class="ex-score ${sc.ok === sc.n ? 'is-full' : ''}">${sc.ok} / ${sc.n}${sc.ok === sc.n ? ' ★' : ''}</span><span class="lbl-s">${fmtDur(P.dt)}</span>` : `<span class="lbl-s">${T('exoHint_' + st.kind)}</span>`}
            <span style="flex:1"></span>
            ${st.kind === 'memory' ? `<span class="lbl-s">${T('memTries')} : ${P.tries}</span>` : ''}
            ${CHECKK.includes(st.kind) && !nc ? `<button class="btn" data-act="check">${T('exoCheck')}</button>` : ''}
            ${(st.kind === 'gap' || st.kind === 'table') && !st.locked && !P.sol ? `<button class="btn btn--ghost btn--s full-only" data-bank="${st.bank ? 0 : 1}">${st.bank ? T('exoBankHide') : T('exoBankShow')}</button>` : ''}
            ${SOLK.includes(st.kind) && !st.locked && !nc ? `<button class="btn btn--ghost btn--s" data-act="sol">${P.sol ? T('exoHideSol') : T('exoSol')}</button>` : ''}
            <button class="btn btn--ghost btn--s" data-act="again">${T('restart')}</button>
            ${st.locked ? '' : `<button class="btn btn--ghost btn--s full-only" data-act="edit">${T('edit')}</button>`}</div>`;
        if (st.kind === 'sketch' && P.i < M.n) skMount();
        if (st.kind === 'wordle') { const f = b.querySelector('.ex-wd'); if (f && b.contains(document.activeElement) === false && wdFocus) { wdFocus = false; f.focus({ preventScroll: true }); } }
      }
      const fmtDur = ms => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
      const render = () => { if (st.locked) { if (!st.play) newPlay(); st.view = 'play'; } if (st.view === 'play' && !st.play && !st.pick && model().n >= minN()) newPlay(); return st.view === 'play' && st.play ? play() : edit(); };
      let focusGap = 0;
      b.addEventListener('focusin', e => { if (e.target.dataset.gap !== undefined) focusGap = +e.target.dataset.gap; });
      b.addEventListener('input', e => {
        if (e.target.dataset.role === 'text') { st.text = e.target.value; save(); const s = $('[data-act=start]', b); if (s) { const n = model().n; s.textContent = `${T('exoStart')} (${n})`; s.disabled = n < minN(); } }
        if (e.target.dataset.gap !== undefined) { st.play.vals[+e.target.dataset.gap] = e.target.value; e.target.classList.remove('is-ok', 'is-ko'); save(); }
      });
      b.addEventListener('change', e => {
        const r = e.target.dataset.role;
        if (r === 'bank') { st.bank = e.target.checked; save(); }
        if (r === 'corr') { st.noCorr = !e.target.checked; save(); }
        if (r === 'sdiag') { st.sdiag = e.target.checked; save(); }
        if (r === 'listId') { st.listId = e.target.value; save(); edit(); }
        if (r === 'pimg' && e.target.files[0]) shrinkImage(e.target.files[0], 1400).then(src => { const old = st.pimg, oc = st.pcred; st.pimg = src; st.pcred = ''; if (!save(true)) { st.pimg = old; st.pcred = oc; alertBox(T('storageFull')); } edit(); }).catch(() => alertBox(T('importErr')));
        if (r === 'csv' && e.target.files[0]) readTextFile(e.target.files[0]).then(text => {
          if (PAIRK.includes(st.kind)) st.text = flashFromCSV(text).join('\n');
          else if (st.kind === 'group') { const R = csvRows(text); st.text = (R[0] || []).map((nm, j) => [nm, ...R.slice(1).map(r2 => r2[j]).filter(Boolean)].join('\n')).filter(x => x.trim()).join('\n\n'); delete st.v_group; }
          else if (st.kind === 'table' || st.kind === 'matrix') st.text = csvRows(text).map(r2 => r2.map(x => (x || '').replace(/;/g, ',')).join(' ; ')).join('\n');
          else if (AVK.includes(st.kind)) st.text = csvRows(text).map(r2 => (r2[0] || '').trim()).filter(Boolean).map(l => (/^\d{1,3}:\d/.test(l) ? '\n' : '') + l).join('\n').trim();
          else if (st.kind === 'pins') st.text = csvRows(text).filter(r2 => r2.length >= 3).map(r2 => r2.slice(0, 3).map(x => (x || '').replace(/;/g, ',')).join(' ; ')).join('\n');
          else if (st.kind === 'qcm') { const R = csvRows(text); if (R.length && /^(question|frage|domanda)$/i.test((R[0][0] || '').trim())) R.shift(); st.text = R.filter(r2 => r2[0] && r2[1]).map(r2 => [r2[0], '*' + r2[1], ...r2.slice(2).filter(Boolean)].join('\n')).join('\n\n'); }
          else { const L = text.replace(/^\ufeff/, '').replace(/\r/g, '').split('\n').map(l => { l = l.trim(); const m = /^"(.*)"[;,\t]*$/.exec(l); return (m ? m[1].replace(/""/g, '"') : l.replace(/[;\t]+$/, '')).trim(); }).filter(Boolean);
            if (L.length > 1 && /^(texte|text|testo|etapes|schritte|steps|tappe)$/.test(base(L[0]).replace(/[^a-z]/g, ''))) L.shift();
            st.text = st.kind === 'order' && L.length === 1 ? L[0] : L.join('\n'); }
          st.listId = ''; save(); edit();
        });
      });
      b.addEventListener('click', e => {
        const bk = e.target.closest('[data-bank]'); if (bk) { st.bank = bk.dataset.bank === '1'; save(); render(); return; }
        const ws = e.target.closest('[data-wside]'); if (ws) { st.wside = ws.dataset.wside; save(); edit(); return; }
        const sks = e.target.closest('[data-sksec]'); if (sks) { st.skSec = +sks.dataset.sksec; save(); edit(); return; }
        const k = e.target.closest('[data-kind]'); if (k) { vKill(); st.pick = false; st.texts[st.kind] = st.text; st.kind = k.dataset.kind; st.text = st.texts[st.kind] || ''; st.play = null; st.gapStep = null; save(); edit(); return; }
        if (veClick(e)) return;
        const P = st.play;
        const wk = e.target.closest('[data-wk]'); if (wk && P && st.kind === 'wordle') { wdKey(wk.dataset.wk); return; }
        if (st.kind === 'sketch' && P && skClick(e)) return;
        const bw = e.target.closest('[data-bw]');
        if (bw && P) { const w = P.bank[+bw.dataset.bw]; let i = P.vals[focusGap] ? P.vals.findIndex(v => !v) : focusGap; if (i < 0) i = focusGap; P.vals[i] = w; P.checked = false; const nx = P.vals.findIndex(v => !v); focusGap = nx < 0 ? i : nx; save(); play(); const f = b.querySelector(`[data-gap="${focusGap}"]`); if (f) f.focus(); return; }
        const l = e.target.closest('[data-l]'); if (l && P) { P.sel = +l.dataset.l; P.checked = false; play(); return; }
        const r = e.target.closest('[data-r]');
        if (r && P && P.sel !== null && st.kind === 'match') { const j = +r.dataset.r; Object.keys(P.links).forEach(x => { if (P.links[x] === j) delete P.links[x]; }); delete P.links[P.sel]; P.links[P.sel] = j; P.sel = null; save(); play(); return; }
        const o = e.target.closest('[data-o]');
        if (o && oSkip) return;
        if (o && P) { const i = +o.dataset.o; if (P.sel === null || P.sel === i) P.sel = P.sel === i ? null : i; else { [P.ord[P.sel], P.ord[i]] = [P.ord[i], P.ord[P.sel]]; P.sel = null; save(); } P.checked = false; play(); return; }
        const qo = e.target.closest('[data-qk]');
        if (qo && P) { const k = +qo.dataset.qk, i = +qo.dataset.qi, q = model().qs[k], cur = P.pick[k];
          P.pick[k] = q.multi ? (cur.includes(i) ? cur.filter(x => x !== i) : [...cur, i]) : (cur.includes(i) ? [] : [i]); P.checked = false; save(); play(); return; }
        const up = e.target.closest('[data-up]'), dn = e.target.closest('[data-dn]');
        if ((up || dn) && P) { const i = +(up || dn).dataset[up ? 'up' : 'dn'], j = up ? i - 1 : i + 1; [P.ord[i], P.ord[j]] = [P.ord[j], P.ord[i]]; P.sel = null; P.checked = false; save(); play(); return; }
        const gi = e.target.closest('[data-gi]'), gz = e.target.closest('[data-gz]');
        if (gi && P && st.kind === 'group') { const i = +gi.dataset.gi; if (P.sel !== null && P.sel !== i && gz && P.place[i] !== undefined) grpPlace(P.sel, +gz.dataset.gz); else { P.sel = P.sel === i ? null : i; play(); } return; }
        if (gz && P && st.kind === 'group' && P.sel !== null) { grpPlace(P.sel, +gz.dataset.gz); return; }
        const mx = e.target.closest('[data-mx]');
        if (mx && P) { const [k, j] = mx.dataset.mx.split(':').map(Number), r = model().rows[k], cur = P.pick[k] || []; P.pick[k] = r.ok.filter(Boolean).length > 1 ? (cur.includes(j) ? cur.filter(x => x !== j) : [...cur, j]) : (cur.includes(j) ? [] : [j]); P.checked = false; save(); play(); return; }
        const mc = e.target.closest('[data-mc]');
        if (mc && P) {
          const i = +mc.dataset.mc; if (P.open.length >= 2 || P.open.includes(i) || P.checked) return; P.open.push(i);
          if (P.open.length === 2) { P.tries++; const [x, y] = P.open.map(o => P.cards[o]);
            if (x >> 1 === y >> 1) { P.found.push(x >> 1); P.open = []; if (P.found.length * 2 === P.cards.length) { P.checked = true; P.dt = Date.now() - P.t0; } }
            else { const P0 = P; setTimeout(() => { if (st.play === P0 && mounted.has(wd.id)) { P0.open = []; save(); if (st.view === 'play') play(); } }, 1300); } }
          save(); play(); return;
        }
        const pc = e.target.closest('[data-pc]'); if (pc && P && st.kind === 'pins') { const i = +pc.dataset.pc; P.sel = P.sel === i ? null : i; play(); return; }
        const pm = e.target.closest('[data-pm]'); if (pm && P && st.kind === 'pins') { pinPlace(P.sel, +pm.dataset.pm); return; }
        if (AVK.includes(st.kind) && vClick(e)) return;
        const hl = e.target.closest('[data-hl]'); if (hl && P) { hmGuess(hl.dataset.hl); return; }
        const cw = e.target.closest('[data-cw]');
        if (cw && P) { const [n, d] = cw.dataset.cw.split(':'), w = P.lay.words.find(x => String(x.n) === n && x.d === d); if (w) { P.dir = d; const f = b.querySelector(`[data-cc="${w.y * P.lay.w + w.x}"]`); if (f) f.focus(); } return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        const act = a.dataset.act;
        if (act === 'csvEx') { csvExample(); return; }
        if (act === 'pickType') { st.pick = true; save(); edit(); return; }
        if (act === 'exoLib') {
          if ($('.ve', b)) veRead();
          openDlg(`<h2>${T('exlMine')}</h2><div class="exl-dlg"></div><div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button></div>`, body => {
            exoLibrary($('.exl-dlg', body), { mode: 'pick',
              onSave: (title, tags) => { const it = exoSaveNew(st, title, tags); if (it) { closeDlg(); toast(esc(T('exlSaved'))); } },
              onPick: it => { closeDlg(); vKill(); skStop(); Object.keys(st).forEach(k2 => delete st[k2]); Object.assign(st, exoClone(it.state)); save(); render(); } });
          }, true);
          return;
        }
        if (act === 'pickCancel') { st.pick = false; save(); edit(); return; }
        if (act === 'qzOk' && P) { qzOk(); return; }
        if ((act === 'qzNext' || act === 'hmNext') && P) {
          P.i++; if (st.kind === 'hangman') P.vals[P.i] = P.vals[P.i] || ''; if (st.kind === 'sketch') { P.rev = []; P.go = 0; P.autoRev = 0; P.late = false; } if (st.kind === 'wordle') { P.cur = ''; wdFocus = true; }
          if (P.i >= model().n) { P.checked = true; P.dt = Date.now() - P.t0; }
          save(); play(); const f = b.querySelector('[data-qz], .ex-hm'); if (f) f.focus(); return;
        }
        if (act === 'start' && $('.ve', b)) { const ta = $('[data-role=vetext]', b); if (ta && ta.value.trim()) st.text = st.kind === 'order' ? ta.value.replace(/\s+/g, ' ').trim() : ta.value; else veRead(); }
        if (act === 'start' && AVK.includes(st.kind)) vRead();
        if (act === 'start' || act === 'again') { if (!model().n) { save(); edit(); return; } newPlay(); st.view = 'play'; if (AVK.includes(st.kind) && vP && vMode === 'play') { vP.pause(); vP.seek(0); } }
        if (act === 'edit' && !st.locked) st.view = 'edit';
        if (act === 'check' && P && !st.noCorr) { P.checked = true; P.sol = false; P.dt = Date.now() - P.t0; }
        if (act === 'sol' && P && !st.noCorr) { P.sol = !P.sol; P.checked = false; }
        save(); render();
        if (act === 'start' || act === 'again') { const f = b.querySelector('.ex-hm, .ex-wd, [data-qz]'); if (f) f.focus(); }
      });
      render();
      return () => { vKill(); skStop(); };
    }
  },

  /* ----- Mind map : sujet au centre, branches colorées, nœuds déplaçables ----- */
  mind: {
    glyph: '◎', w: 760, h: 500, big: true, init: () => ({ nodes: [{ id: 'r', t: '', x: .5, y: .5, p: null, c: 'rot' }], sel: 'r' }),
    mount(b, wd) {
      const st = wd.state; if (!Array.isArray(st.nodes) || !st.nodes.length) st.nodes = [{ id: 'r', t: '', x: .5, y: .5, p: null, c: 'rot' }];
      const MCOLS = ['blau', 'gruen', 'gelb', 'orange', 'pink', 'rot'];
      const byId = id => st.nodes.find(n => n.id === id), root = () => st.nodes.find(n => !n.p) || st.nodes[0];
      const rootOf = n => { let x = n, d = 0; while (x && x.p && byId(x.p) && d < 20) { x = byId(x.p); d++; } return x || root(); };
      // nouveau noyau : un autre sujet central, placé là où il y a le plus de place
      function addCore() {
        const C = [[.2, .2], [.8, .2], [.2, .8], [.8, .8], [.5, .15], [.5, .85], [.15, .5], [.85, .5]];
        const far = ([x, y]) => Math.min(...st.nodes.map(n => Math.hypot(n.x - x, (n.y - y) * .7)));
        const [x, y] = C.reduce((a, c) => far(c) > far(a) ? c : a, C[0]);
        const n = { id: uid(), t: '', x, y, p: null, c: 'rot' }; st.nodes.push(n); st.sel = n.id; save(); render(); edit(n.id);
      }
      const depth = n => { let d = 0, x = n; while (x && x.p && d < 20) { x = byId(x.p); d++; } return d; };
      const branchCol = n => { let x = n; while (x && x.p && byId(x.p) && byId(x.p).p) x = byId(x.p); return x && x.p ? x.c || 'blau' : 'rot'; };
      b.innerHTML = `<div class="ctl mm-bar"><button class="btn btn--s" data-act="add" title="Tab">+ ${T('mmBranch')}</button><button class="btn btn--ghost btn--s" data-act="sib" title="Enter">+ ${T('mmSibling')}</button><button class="btn btn--ghost btn--s" data-act="core" title="${T('mmCoreHint')}">+ ${T('mmCore')}</button>
          <span class="mm-cols" role="group" aria-label="${T('wColor')}">${MCOLS.map(c => `<button class="sw" data-mc="${c}" style="background:var(--d-${c})" aria-label="${T('bg_' + c)}"></button>`).join('')}</span>
          <button class="btn btn--ghost btn--s" data-act="del">${T('delete')}</button><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="png">PNG</button></div>
        <div class="mm" title="${T('mmHint')}"><span class="mm-hint lbl-s">${T('mmHint')}</span><svg class="mm-svg" aria-hidden="true"></svg><div class="mm-nodes"></div></div>`;
      const area = $('.mm', b), svg = $('.mm-svg', b), box = $('.mm-nodes', b);
      let editing = null;
      function draw() {
        const r = area.getBoundingClientRect(), W = r.width || 1, H = r.height || 1;
        const sb = $('[data-act=sib]', b), sn = byId(st.sel); if (sb) sb.disabled = !sn || !sn.p; // le sujet central n'a pas d'idée voisine
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        svg.innerHTML = st.nodes.filter(n => n.p && byId(n.p)).map(n => { const p = byId(n.p), x1 = p.x * W, y1 = p.y * H, x2 = n.x * W, y2 = n.y * H, mx = (x1 + x2) / 2;
          return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" stroke="var(--d-${branchCol(n)})" stroke-width="${depth(n) === 1 ? 6 : 3}" fill="none" stroke-linecap="round"/>`; }).join('');
      }
      function render() {
        box.innerHTML = st.nodes.map(n => { const d = depth(n), c = branchCol(n);
          return `<div class="mm-n mm-d${Math.min(d, 2)} ${st.sel === n.id ? 'is-sel' : ''}" data-n="${n.id}" style="left:${n.x * 100}%;top:${n.y * 100}%;--c:var(--d-${c});--tc:${d === 1 && c === 'rot' || d === 0 ? '#fff' : '#000'}" tabindex="0">${esc(n.t) || `<span class="mm-ph">${d ? T('mmIdea') : T('mmTopic')}</span>`}</div>`; }).join('');
        draw();
      }
      const ro = new ResizeObserver(draw); ro.observe(area);
      /* téléphone (écran en portrait) : la carte garde les proportions de la page ordinateur et est réduite d'un bloc,
         au lieu d'être écrasée en largeur (les positions des idées sont en % de la zone) */
      function phoneFit() {
        if (!b.closest('.board.phone')) { area.style.cssText = ''; return; }
        const dw = Math.max(320, wd.w - 12), dh = Math.max(200, wd.h - 120), bar = $('.mm-bar', b);
        const aw = b.clientWidth, ah = b.clientHeight - (bar ? bar.offsetHeight : 0); if (aw < 50 || ah < 50) return;
        const k = Math.min(1, aw / dw, ah / dh);
        area.style.cssText = `flex:none;width:${dw}px;height:${dh}px;zoom:${k.toFixed(3)};margin:0 auto`;
      }
      const ro2 = new ResizeObserver(() => { phoneFit(); draw(); }); ro2.observe(b); requestAnimationFrame(phoneFit);
      const clamp = v => Math.min(.94, Math.max(.06, v));
      function addChild(pid) {
        const p = byId(pid) || root(), R = rootOf(p), kids = st.nodes.filter(n => n.p === p.id).length, multi = st.nodes.filter(n => !n.p).length > 1; let x, y;
        if (!p.p) { const A = [0, 180, 300, 120, 240, 60, 330, 150, 210, 30][kids % 10] * Math.PI / 180; x = p.x + Math.cos(A) * (multi ? .2 : .3); y = p.y + Math.sin(A) * (multi ? .22 : .32); }
        else { const dx = p.x - R.x || .01, dy = p.y - R.y, L = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx) + ((kids % 2 ? 1 : -1) * Math.ceil(kids / 2) * .45); x = p.x + Math.cos(a) * .17; y = p.y + Math.sin(a) * .2; }
        const used = st.nodes.filter(n => depth(n) === 1 && rootOf(n) === R).map(n => n.c);
        const n = { id: uid(), t: '', x: clamp(x), y: clamp(y), p: p.id, c: !p.p ? (MCOLS.find(c => !used.includes(c)) || MCOLS[kids % MCOLS.length]) : p.c };
        st.nodes.push(n); st.sel = n.id; save(); render(); edit(n.id);
      }
      function edit(id) {
        const el = box.querySelector(`[data-n="${id}"]`), n = byId(id); if (!el || !n) return;
        editing = id; el.textContent = n.t; el.contentEditable = 'true'; el.classList.add('is-edit'); el.focus();
        const rg = document.createRange(); rg.selectNodeContents(el); const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(rg);
      }
      function stopEdit() { if (!editing) return; const el = box.querySelector(`[data-n="${editing}"]`), n = byId(editing); if (el && n) n.t = el.textContent.replace(/\s+/g, ' ').trim().slice(0, 120); editing = null; save(); render(); }
      function del(id) { const n = byId(id); if (!n || (!n.p && st.nodes.filter(x => !x.p).length < 2)) return; const kill = new Set([id]); let more = true; while (more) { more = false; st.nodes.forEach(x => { if (x.p && kill.has(x.p) && !kill.has(x.id)) { kill.add(x.id); more = true; } }); } st.nodes = st.nodes.filter(x => !kill.has(x.id)); st.sel = n.p || root().id; save(); render(); }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'), mc = e.target.closest('[data-mc]');
        if (mc) { let n = byId(st.sel); while (n && n.p && byId(n.p) && byId(n.p).p) n = byId(n.p); if (n && n.p) { n.c = mc.dataset.mc; save(); render(); } return; }
        if (!a) return; stopEdit();
        if (a.dataset.act === 'add') addChild(st.sel);
        if (a.dataset.act === 'sib') { const n = byId(st.sel); addChild(n && n.p ? n.p : (n || root()).id); }
        if (a.dataset.act === 'del') del(st.sel);
        if (a.dataset.act === 'core') { stopEdit(); addCore(); }
        if (a.dataset.act === 'png') png();
      });
      box.addEventListener('dblclick', e => { const el = e.target.closest('[data-n]'); if (el) edit(el.dataset.n); });
      area.addEventListener('dblclick', e => { if (!e.target.closest('[data-n]')) { const r = area.getBoundingClientRect(); stopEdit(); const p = byId(st.sel) || root(); addChild(p.id); const n = st.nodes[st.nodes.length - 1]; n.x = clamp((e.clientX - r.left) / r.width); n.y = clamp((e.clientY - r.top) / r.height); save(); render(); edit(n.id); } });
      box.addEventListener('keydown', e => {
        const el = e.target.closest('[data-n]'); if (!el) return;
        if (editing) { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); stopEdit(); const f = box.querySelector(`[data-n="${st.sel}"]`); if (f) f.focus(); } else if (e.key === 'Tab') { e.preventDefault(); stopEdit(); addChild(st.sel); } return; }
        if (e.key === 'Tab') { e.preventDefault(); addChild(el.dataset.n); }
        else if (e.key === 'Enter') { e.preventDefault(); const n = byId(el.dataset.n); addChild(n && n.p ? n.p : (n || root()).id); }
        else if (e.key === 'F2' || e.key === ' ') { e.preventDefault(); edit(el.dataset.n); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(el.dataset.n); }
      });
      box.addEventListener('focusout', e => { if (editing && e.target.closest && e.target.closest('[data-n]') && e.target.dataset.n === editing) setTimeout(stopEdit, 0); });
      // glisser un nœud
      box.addEventListener('pointerdown', e => {
        const el = e.target.closest('[data-n]'); if (!el || editing === el.dataset.n || e.button !== 0) return;
        const n = byId(el.dataset.n); if (st.sel !== n.id) { st.sel = n.id; box.querySelectorAll('.mm-n').forEach(x => x.classList.toggle('is-sel', x === el)); const sb = $('[data-act=sib]', b); if (sb) sb.disabled = !n.p; }
        const r = area.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, x0 = n.x, y0 = n.y; let moved = false;
        el.setPointerCapture(e.pointerId);
        const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; n.x = clamp(x0 + dx / r.width); n.y = clamp(y0 + dy / r.height); el.style.left = n.x * 100 + '%'; el.style.top = n.y * 100 + '%'; draw(); };
        const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); save(); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
      function png() {
        const r = area.getBoundingClientRect(), k = 2, cv = document.createElement('canvas'); cv.width = r.width * k; cv.height = r.height * k;
        const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = c => css.getPropertyValue('--d-' + c).trim() || '#000';
        g.scale(k, k); g.fillStyle = '#fff'; g.fillRect(0, 0, r.width, r.height); g.lineCap = 'round';
        st.nodes.filter(n => n.p && byId(n.p)).forEach(n => { const p = byId(n.p), x1 = p.x * r.width, y1 = p.y * r.height, x2 = n.x * r.width, y2 = n.y * r.height, mx = (x1 + x2) / 2; g.strokeStyle = col(branchCol(n)); g.lineWidth = depth(n) === 1 ? 6 : 3; g.beginPath(); g.moveTo(x1, y1); g.bezierCurveTo(mx, y1, mx, y2, x2, y2); g.stroke(); });
        box.querySelectorAll('[data-n]').forEach(el => { const n = byId(el.dataset.n), q = el.getBoundingClientRect(), x = q.left - r.left, y = q.top - r.top, d = depth(n), c = col(branchCol(n)), cs = getComputedStyle(el);
          g.fillStyle = d === 0 ? col('rot') : d === 1 ? c : '#fff'; g.strokeStyle = d === 0 ? col('rot') : c; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, q.width, q.height, 10); g.fill(); g.stroke();
          g.fillStyle = cs.color; g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.t || '', x + q.width / 2, y + q.height / 2, q.width - 8); });
        const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = (root().t || 'mindmap').replace(/[^\w-]+/g, '_') + '.png'; a.click();
      }
      render();
      return () => ro.disconnect();
    }
  },

  /* ----- Liste de classe : toute la classe sur la page (absents, cases à cocher) ----- */
  roster: {
    glyph: '☰', w: 560, h: 420, sets: true, init: () => ({ classId: null, mode: 'abs', label: '', checked: {} }),
    mount(b, wd) {
      const st = wd.state; if (!st.checked || typeof st.checked !== 'object') st.checked = {};
      function render() {
        if (!classById(st.classId)) st.classId = S.classes[0] ? S.classes[0].id : null;
        const cls = classById(st.classId);
        if (!cls) { b.innerHTML = `<div class="ctl">${classSelect(null)}</div>`; return; }
        const L = [...cls.students].sort((a, c) => a.name.localeCompare(c.name, locale())), ck = st.checked[cls.id] || [];
        const nAbs = L.filter(s => isAbsent(cls.id, s.id)).length, nLate = L.filter(s => isLate(cls.id, s.id)).length, pen = ['P', 'L', 'A'].includes(st.pen) ? st.pen : 'A', nCk = L.filter(s => ck.includes(s.id)).length;
        b.innerHTML = `<div class="ctl rs-bar w-set">${classSelect(cls.id)}<div class="seg-s" role="group">${['abs', 'check'].map(m => `<button data-mode="${m}" aria-pressed="${st.mode === m}">${T('rs_' + m)}</button>`).join('')}</div>
            ${st.mode === 'abs' ? `<div class="seg-s rs-pen" role="group" aria-label="${T('rsPen')}">${['P', 'L', 'A'].map(k => `<button class="rs-pen-${k}" data-pen="${k}" aria-pressed="${pen === k}">${T('rsPen' + k)}</button>`).join('')}</div>` : ''}
            ${st.mode === 'check' ? `<input class="inp rs-lab" data-role="label" value="${esc(st.label)}" placeholder="${T('rsLabelPh')}" aria-label="${T('rsLabelPh')}"><button class="btn btn--ghost btn--s" data-act="clear">${T('rsClear')}</button>` : ''}</div>
          <div class="rs-sum">${st.mode === 'check' ? `${st.label ? `<b>${esc(st.label)}</b> · ` : ''}${nCk} / ${L.length} ✓` : `${T('presentCount').replace('{n}', L.length - nAbs - nLate)} · ${nLate} ${T('rsLate')} · ${nAbs} ${T('rsAbsent')}`}</div>
          <div class="rs-grid${st.mode === 'abs' ? ' rs-grid--pres' : ''}" style="--n:${L.length}">${L.map(s => { const ps = presStatus(cls.id, s.id), abs = ps === 'A', on = ck.includes(s.id);
            return `<button class="rs-n ${abs ? 'is-abs' : ''} ${ps === 'L' ? 'is-late' : ''} ${st.mode === 'check' && on ? 'is-on' : ''}" data-s="${s.id}" aria-pressed="${st.mode === 'check' ? on : ps !== 'P'}" ${st.mode === 'abs' ? `title="${T('rsPen' + ps)}"` : ''}>${st.mode === 'check' ? `<span class="rs-box">${on ? '✓' : ''}</span>` : ''}${esc(s.name)}</button>`; }).join('')}</div>`;
      }
      b.addEventListener('click', e => {
        const m = e.target.closest('[data-mode]'); if (m) { st.mode = m.dataset.mode; save(); render(); return; }
        const pn = e.target.closest('[data-pen]'); if (pn) { st.pen = pn.dataset.pen; save(); render(); return; }
        const s = e.target.closest('[data-s]');
        if (s) { const id = s.dataset.s; if (st.mode === 'check') { const L = st.checked[st.classId] = st.checked[st.classId] || []; const i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.push(id); save(); } else { const pen = ['P', 'L', 'A'].includes(st.pen) ? st.pen : 'A'; setPresence(st.classId, id, presStatus(st.classId, id) === pen ? 'P' : pen); } render(); return; }
        const a = e.target.closest('[data-act=clear]'); if (a) { st.checked[st.classId] = []; save(); render(); }
      });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'cls') { st.classId = e.target.value; save(); render(); } });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'label') { st.label = e.target.value.slice(0, 60); save(); const sm = $('.rs-sum b', b); if (sm) sm.textContent = st.label; } });
      render();
    }
  },

  /* ----- Calculatrice ----- */
  calc: {
    glyph: '+−×÷', w: 520, h: 460, compact: true, compactW: 340, compactH: 400, init: () => ({ expr: '', hist: [], deg: true, compact: false }),
    mount(b, wd) { return mountCalc(b, wd.state, save); }
  },

  /* ----- Dessin vectoriel : pinceaux, formes, sélection (déplacer, pivoter, redimensionner) ----- */
  draw: {
    icon: 'paint-palette', w: 680, h: 460, big: true, sets: true, init: () => ({ objs: [], base: '', img: '', color: '#000000', size: 6, tool: 'brush', brush: 'pen', shape: 'rect', fill: false }),
    mount(b, wd) {
      const st = wd.state;
      // reprise des anciens dessins (image seule) et des anciens réglages
      if (!Array.isArray(st.objs)) { st.objs = []; if (st.img && !st.base) st.base = st.img; }
      if (st.color === 'eraser') { st.color = '#000000'; st.tool = 'brush'; st.brush = 'eraser'; }
      if (DR_SHAPES.includes(st.tool)) { st.shape = st.tool; st.tool = 'shape'; }
      if (!['select', 'brush', 'shape'].includes(st.tool)) st.tool = 'brush';
      if (!DR_BRUSHES.includes(st.brush)) st.brush = 'pen';
      if (!DR_SHAPES.includes(st.shape)) st.shape = 'rect';
      const COLORS = ['#000000', '#88004A', '#575757', '#29B8D8', '#8CC63F', '#F5C300', '#F07D00', '#E8507A', '#FFFFFF'];
      const SIZES = [2, 4, 6, 10, 16, 24, 40];
      b.innerHTML = `<div class="dr-tools">
          <button class="tb dr-tool" data-tool="select" title="${T('drSelect')}" aria-label="${T('drSelect')}">${DR_ARROW}</button>
          <span class="dr-dd"><button class="tb dr-tool" data-tool="brush" title="${T('drBrush')}"><canvas class="dr-prev" width="44" height="22" data-pv="brush"></canvas></button><button class="tb dr-arr" data-pop="brush" aria-expanded="false" title="${T('drBrushes')}" aria-label="${T('drBrushes')}">▾</button></span>
          <span class="dr-dd"><button class="tb dr-tool" data-tool="shape" title="${T('shapes')}"><span data-pv="shape"></span></button><button class="tb dr-arr" data-pop="shape" aria-expanded="false" title="${T('shapes')}" aria-label="${T('shapes')}">▾</button></span>
          <span class="dock-sep" style="margin:2px"></span>
          <span class="dr-cols">${COLORS.map(c => `<button class="sw" style="background:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}<label class="sw dr-own" title="${T('drOwnColor')}"><input type="color" data-role="own" value="${/^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#000000'}" aria-label="${T('drOwnColor')}"></label></span>
          <select class="inp dr-size" data-role="size" aria-label="${T('thickness')}">${SIZES.map(s => `<option value="${s}" ${s === st.size ? 'selected' : ''}>${s} px</option>`).join('')}</select>
          <span class="w-set w-set--in"><label class="chk" title="${T('fillShape')}"><input type="checkbox" data-role="fill" ${st.fill ? 'checked' : ''}> ${T('fill')}</label>
            <button class="btn btn--s btn--ghost" data-act="clear">${T('clear')}</button>
            <button class="btn btn--s btn--ghost" data-act="png">PNG</button></span>
          <span class="sp" style="flex:1"></span>
          <button class="tb" data-act="undo" title="${T('undo')}" aria-label="${T('undo')}">↶</button><button class="tb" data-act="redo" title="${T('redo')}" aria-label="${T('redo')}">↷</button>
        </div>
        <div class="dr-pop" data-for="brush" hidden>${DR_BRUSHES.map(k => `<button class="dr-pi" data-brush="${k}"><canvas class="dr-prev" width="64" height="26" data-pb="${k}"></canvas><span>${T('br_' + k)}</span></button>`).join('')}</div>
        <div class="dr-pop" data-for="shape" hidden>${DR_SHAPES.map(k => `<button class="dr-pi" data-shape="${k}">${DR_SG[k]}<span>${T('sh_' + k)}</span></button>`).join('')}</div>
        <div class="dr-canvas" tabindex="0"><canvas></canvas>
          <div class="dr-selbar" hidden><button class="tb" data-act="dup" title="${T('duplicate')}" aria-label="${T('duplicate')}">⧉</button><button class="tb" data-act="front" title="${T('drFront')}" aria-label="${T('drFront')}">⤒</button><button class="tb" data-act="back" title="${T('drBack')}" aria-label="${T('drBack')}">⤓</button><button class="tb" data-act="del" title="${T('delete')}" aria-label="${T('delete')}">🗑︎</button></div></div>`;
      const wrap = $('.dr-canvas', b), cv = $('canvas', wrap), g = cv.getContext('2d'), selbar = $('.dr-selbar', b);
      let base = null, sel = [], act = null, cur = null, cache = null, saveTimer = null;
      const undo = [], redo = [];
      if (st.base) { const im = new Image(); im.onload = () => { base = im; render(); }; im.src = st.base; }
      /* ---- géométrie ---- */
      const BB = new WeakMap();
      function lbox(o) { // boîte locale (avant rotation / échelle)
        let r = BB.get(o); if (r) return r;
        const p = o.p, pad = (o.t === 's' ? DR_PAD[o.b] || 1 : 1) * o.w / 2 + 1; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
        r = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; BB.set(o, r); return r;
      }
      const tr = o => o.tr || (o.tr = [0, 0, 0, 1]);
      const ctr = o => { const r = lbox(o), t = tr(o); return [r.cx + t[0], r.cy + t[1]]; };
      function toW(o, x, y) { const r = lbox(o), t = tr(o), c = Math.cos(t[2]), s = Math.sin(t[2]), dx = (x - r.cx) * t[3], dy = (y - r.cy) * t[3]; return [r.cx + t[0] + dx * c - dy * s, r.cy + t[1] + dx * s + dy * c]; }
      function toL(o, X, Y) { const r = lbox(o), t = tr(o), c = Math.cos(-t[2]), s = Math.sin(-t[2]), dx = X - r.cx - t[0], dy = Y - r.cy - t[1]; return [r.cx + (dx * c - dy * s) / t[3], r.cy + (dx * s + dy * c) / t[3]]; }
      const corners = o => { const r = lbox(o); return [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y]) => toW(o, x, y)); };
      const segD = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy, u = l ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l)) : 0; return Math.hypot(px - ax - u * vx, py - ay - u * vy); };
      function hit(o, X, Y) {
        if (o.t === 's' && o.b === 'eraser') return false;
        const [x, y] = toL(o, X, Y), r = lbox(o), tol = 7 / tr(o)[3];
        if (x < r.x0 - tol || x > r.x1 + tol || y < r.y0 - tol || y > r.y1 + tol) return false;
        if (o.t === 'sh' && !['line', 'arrow'].includes(o.k)) return true;
        const p = o.p, lim = (o.t === 's' ? (DR_PAD[o.b] || 1) : 1) * o.w / 2 + tol;
        if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) < lim;
        for (let i = 0; i + 3 < p.length; i += 2) if (segD(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) < lim) return true;
        return false;
      }
      function selFrame() { // cadre de la sélection : orienté pour un seul objet
        if (!sel.length) return null;
        if (sel.length === 1) { const k = corners(sel[0]); return { k, rot: tr(sel[0])[2] }; }
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        sel.forEach(o => corners(o).forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
        return { k: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], rot: 0 };
      }
      const rotHandle = F => { const [a, b2] = [F.k[0], F.k[1]], mx = (a[0] + b2[0]) / 2, my = (a[1] + b2[1]) / 2, ang = F.rot - Math.PI / 2; return [mx + Math.cos(ang) * 26, my + Math.sin(ang) * 26]; };
      /* ---- rendu ---- */
      const W = () => wrap.clientWidth || 1, H = () => wrap.clientHeight || 1;
      function fit() {
        const r = wrap.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cache = null; }
        render();
      }
      const ro = new ResizeObserver(fit); ro.observe(wrap);
      const k = () => cv.width / W();
      function paint(ctx, list, scale) {
        if (base) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(base, 0, 0); }
        list.forEach(o => drObj(ctx, o, scale, lbox(o)));
      }
      function render(withCache) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        const s = k();
        if (withCache && cache) { g.drawImage(cache, 0, 0); (withCache === 'sel' ? sel : []).forEach(o => drObj(g, o, s, lbox(o))); }
        else paint(g, st.objs, s);
        if (cur) drObj(g, cur, s, lbox(cur));
        if (act && act.kind === 'band') { g.setTransform(s, 0, 0, s, 0, 0); g.setLineDash([5, 4]); g.strokeStyle = '#88004A'; g.lineWidth = 1.5; g.fillStyle = 'rgba(136,0,74,.06)'; const [x0, y0, x1, y1] = act.r; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]); }
        const F = selFrame(); selbar.hidden = !F || !!act;
        if (F) {
          g.setTransform(s, 0, 0, s, 0, 0); g.strokeStyle = '#88004A'; g.lineWidth = 1.5; g.setLineDash([6, 4]);
          g.beginPath(); F.k.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); g.setLineDash([]);
          const rh = rotHandle(F), tm = [(F.k[0][0] + F.k[1][0]) / 2, (F.k[0][1] + F.k[1][1]) / 2];
          g.beginPath(); g.moveTo(tm[0], tm[1]); g.lineTo(rh[0], rh[1]); g.stroke();
          g.fillStyle = '#fff'; F.k.forEach(([x, y]) => { g.fillRect(x - 6, y - 6, 12, 12); g.strokeRect(x - 6, y - 6, 12, 12); });
          g.beginPath(); g.arc(rh[0], rh[1], 7, 0, Math.PI * 2); g.fillStyle = '#88004A'; g.fill();
          if (!act) { const ys = F.k.map(p => p[1]), xs = F.k.map(p => p[0]), top = Math.min(...ys), bot = Math.max(...ys), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            const y = top > 80 ? top - 76 : bot + 12; selbar.style.left = Math.max(4, Math.min(W() - 150, cx - 72)) + 'px'; selbar.style.top = Math.max(4, Math.min(H() - 36, y)) + 'px'; }
        }
      }
      function mkCache(skipSel) {
        cache = document.createElement('canvas'); cache.width = cv.width; cache.height = cv.height;
        paint(cache.getContext('2d'), skipSel ? st.objs.filter(o => !sel.includes(o)) : st.objs, k());
      }
      /* ---- historique et sauvegarde ---- */
      const snap = () => JSON.stringify(st.objs);
      function remember() { undo.push(snap()); if (undo.length > 60) undo.shift(); redo.length = 0; }
      function commit() {
        cache = null; render(); clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          // image complète (aperçus, exports) sur fond blanc
          const c2 = document.createElement('canvas'), m = Math.min(1, 1600 / Math.max(cv.width, cv.height)); c2.width = Math.round(cv.width * m); c2.height = Math.round(cv.height * m);
          const x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c2.width, c2.height); const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; paint(tmp.getContext('2d'), st.objs, k()); x.drawImage(tmp, 0, 0, c2.width, c2.height);
          st.img = st.objs.length || base ? c2.toDataURL('image/png') : ''; save();
        }, 500);
      }
      function restore(json) { st.objs = JSON.parse(json); sel = []; commit(); }
      /* ---- interface ---- */
      function ui() {
        b.querySelectorAll('.dr-tool').forEach(x => x.setAttribute('aria-pressed', x.dataset.tool === st.tool));
        b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c.toLowerCase() === String(st.color).toLowerCase()));
        b.querySelectorAll('[data-brush]').forEach(x => x.setAttribute('aria-pressed', x.dataset.brush === st.brush));
        b.querySelectorAll('[data-shape]').forEach(x => x.setAttribute('aria-pressed', x.dataset.shape === st.shape));
        const pv = $('[data-pv=brush]', b); drPreview(pv, st.brush, st.brush === 'eraser' ? '#575757' : st.color);
        $('[data-pv=shape]', b).innerHTML = DR_SG[st.shape];
        b.querySelectorAll('[data-pb]').forEach(c => drPreview(c, c.dataset.pb, c.dataset.pb === 'eraser' ? '#575757' : st.color));
        wrap.dataset.mode = st.tool;
      }
      function pop(which) { b.querySelectorAll('.dr-pop').forEach(p => { const on = p.dataset.for === which && p.hidden; p.hidden = !on; if (on) { const a = $(`[data-pop=${which}]`, b), r = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), z = rb.width / (b.offsetWidth || rb.width); p.style.left = Math.max(4, (r.left - rb.left) / z - 40) + 'px'; p.style.top = (r.bottom - rb.top) / z + 4 + 'px'; } }); b.querySelectorAll('[data-pop]').forEach(a => a.setAttribute('aria-expanded', !$(`.dr-pop[data-for=${a.dataset.pop}]`, b).hidden)); }
      const setSel = list => { sel = list; render(); };
      function editSel(f) { if (!sel.length) return false; remember(); sel.forEach(f); sel.forEach(o => BB.delete(o)); commit(); return true; }
      /* ---- pointeur ---- */
      const pos = e => { const r = wrap.getBoundingClientRect(); return [(e.clientX - r.left) * W() / r.width, (e.clientY - r.top) * H() / r.height]; };
      const r1 = v => Math.round(v * 10) / 10;
      wrap.addEventListener('pointerdown', e => {
        if (e.button > 0 || e.target.closest('.dr-selbar')) return; wrap.focus({ preventScroll: true }); pop(''); const [x, y] = pos(e); wrap.setPointerCapture(e.pointerId);
        if (st.tool === 'select') {
          const F = selFrame();
          if (F) {
            const rh = rotHandle(F); const c = F.k.findIndex(([cx, cy]) => Math.hypot(cx - x, cy - y) < 12);
            const orig = sel.map(o => tr(o).slice()), cs = sel.map(ctr);
            const gx = (F.k[0][0] + F.k[2][0]) / 2, gy = (F.k[0][1] + F.k[2][1]) / 2;
            if (Math.hypot(rh[0] - x, rh[1] - y) < 13) { act = { kind: 'rot', g: [gx, gy], a0: Math.atan2(y - gy, x - gx), orig, cs }; remember(); mkCache(true); return; }
            if (c >= 0) { const A = F.k[(c + 2) % 4]; act = { kind: 'scale', A, d0: Math.hypot(x - A[0], y - A[1]) || 1, orig, cs }; remember(); mkCache(true); return; }
          }
          let o = null; for (let i = st.objs.length - 1; i >= 0; i--) if (hit(st.objs[i], x, y)) { o = st.objs[i]; break; }
          const inFrame = F && sel.length > 1 && x >= F.k[0][0] && x <= F.k[2][0] && y >= F.k[0][1] && y <= F.k[2][1];
          if (o || inFrame) {
            if (o && !sel.includes(o)) sel = e.shiftKey ? [...sel, o] : [o];
            act = { kind: 'move', p0: [x, y], orig: sel.map(o2 => tr(o2).slice()), moved: false }; mkCache(true); render('sel'); return;
          }
          if (!e.shiftKey) sel = []; act = { kind: 'band', p0: [x, y], r: [x, y, x, y], add: sel.slice() }; render(); return;
        }
        sel = [];
        if (st.tool === 'brush') cur = { t: 's', b: st.brush, c: st.color, w: st.size, p: [r1(x), r1(y)], sd: Math.floor(Math.random() * 1e6) };
        else cur = { t: 'sh', k: st.shape, c: st.color, w: st.size, f: !!st.fill && !['line', 'arrow'].includes(st.shape), p: [r1(x), r1(y), r1(x), r1(y)] };
        act = { kind: 'draw', p0: [x, y] }; mkCache(false); render(true);
      });
      wrap.addEventListener('pointermove', e => {
        if (!act) return; const [x, y] = pos(e);
        if (act.kind === 'draw') {
          const p = cur.p;
          if (cur.t === 's') { const lx = p[p.length - 2], ly = p[p.length - 1]; if (Math.hypot(x - lx, y - ly) < 1.5) return; p.push(r1(x), r1(y)); }
          else { let [x0, y0] = act.p0, x1 = x, y1 = y; if (e.shiftKey) { if (['line', 'arrow'].includes(cur.k)) { const a = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) * Math.PI / 4, d = Math.hypot(x1 - x0, y1 - y0); x1 = x0 + d * Math.cos(a); y1 = y0 + d * Math.sin(a); } else { const d = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); x1 = x0 + Math.sign(x1 - x0 || 1) * d; y1 = y0 + Math.sign(y1 - y0 || 1) * d; } } cur.p = [r1(x0), r1(y0), r1(x1), r1(y1)]; }
          BB.delete(cur); render(true); return;
        }
        if (act.kind === 'band') { const [x0, y0] = act.p0; act.r = [Math.min(x0, x), Math.min(y0, y), Math.max(x0, x), Math.max(y0, y)]; const [a, c, d, f] = act.r;
          sel = [...act.add, ...st.objs.filter(o => !act.add.includes(o) && !(o.t === 's' && o.b === 'eraser') && (() => { const q = corners(o), xs = q.map(v => v[0]), ys = q.map(v => v[1]); return Math.min(...xs) < d && Math.max(...xs) > a && Math.min(...ys) < f && Math.max(...ys) > c; })())]; render(); return; }
        if (act.kind === 'move') { const dx = x - act.p0[0], dy = y - act.p0[1]; if (!act.moved && Math.hypot(dx, dy) < 3) return; if (!act.moved) { act.moved = true; remember(); } sel.forEach((o, i) => { const t = tr(o); t[0] = act.orig[i][0] + dx; t[1] = act.orig[i][1] + dy; }); render('sel'); return; }
        if (act.kind === 'rot') { let da = Math.atan2(y - act.g[1], x - act.g[0]) - act.a0; if (e.shiftKey) da = Math.round(da / (Math.PI / 12)) * Math.PI / 12; const c = Math.cos(da), s = Math.sin(da);
          sel.forEach((o, i) => { const t = tr(o), [cx, cy] = act.cs[i], vx = cx - act.g[0], vy = cy - act.g[1]; t[2] = act.orig[i][2] + da; t[0] = act.orig[i][0] + (act.g[0] + vx * c - vy * s - cx); t[1] = act.orig[i][1] + (act.g[1] + vx * s + vy * c - cy); }); render('sel'); return; }
        if (act.kind === 'scale') { const f = Math.max(0.05, Math.hypot(x - act.A[0], y - act.A[1]) / act.d0);
          sel.forEach((o, i) => { const t = tr(o), [cx, cy] = act.cs[i]; t[3] = Math.max(0.05, Math.min(40, act.orig[i][3] * f)); t[0] = act.orig[i][0] + (act.A[0] + (cx - act.A[0]) * f - cx); t[1] = act.orig[i][1] + (act.A[1] + (cy - act.A[1]) * f - cy); }); render('sel'); }
      });
      const end = () => {
        if (!act) return; const a = act; act = null;
        if (a.kind === 'draw' && cur) { const o = cur; cur = null; const tiny = o.t === 'sh' && Math.hypot(o.p[2] - o.p[0], o.p[3] - o.p[1]) < 3; if (!tiny) { remember(); st.objs.push(o); if (st.objs.length > 2000) st.objs.shift(); } commit(); return; }
        if (a.kind === 'band') { render(); return; }
        if (a.kind === 'move' && !a.moved) { cache = null; render(); return; }
        sel.forEach(o => { const t = tr(o); t[0] = r1(t[0]); t[1] = r1(t[1]); t[2] = Math.round(t[2] * 1e4) / 1e4; t[3] = Math.round(t[3] * 1e4) / 1e4; });
        commit();
      };
      wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
      wrap.addEventListener('keydown', e => {
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); b.querySelector(e.shiftKey ? '[data-act=redo]' : '[data-act=undo]').click(); return; }
        if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); b.querySelector('[data-act=redo]').click(); return; }
        if (!sel.length) { if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); st.tool = 'select'; ui(); setSel(st.objs.filter(o => !(o.t === 's' && o.b === 'eraser'))); } return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); b.querySelector('[data-act=del]').click(); return; }
        if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); b.querySelector('[data-act=dup]').click(); return; }
        if (e.key === 'Escape') { setSel([]); return; }
        const AR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (AR) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; editSel(o => { const t = tr(o); t[0] += AR[0] * n; t[1] += AR[1] * n; }); }
      });
      b.addEventListener('click', e => {
        const pp = e.target.closest('[data-pop]'); if (pp) { pop(pp.dataset.pop); return; }
        const tl = e.target.closest('[data-tool]'); if (tl) { st.tool = tl.dataset.tool; if (st.tool !== 'select') sel = []; pop(''); save(); ui(); render(); return; }
        const br = e.target.closest('[data-brush]'); if (br) { st.brush = br.dataset.brush; st.tool = 'brush'; sel = []; pop(''); save(); ui(); render(); return; }
        const sh = e.target.closest('[data-shape]'); if (sh) { st.shape = sh.dataset.shape; st.tool = 'shape'; sel = []; pop(''); save(); ui(); render(); return; }
        const c = e.target.closest('[data-c]');
        if (c) { st.color = c.dataset.c; if (st.tool === 'brush' && st.brush === 'eraser') st.brush = 'pen'; save(); editSel(o => { if (!(o.t === 's' && o.b === 'eraser')) o.c = st.color; }); ui(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        const A = a.dataset.act;
        if (A === 'undo' && undo.length) { redo.push(snap()); restore(undo.pop()); }
        if (A === 'redo' && redo.length) { undo.push(snap()); restore(redo.pop()); }
        if (A === 'del' && sel.length) { remember(); st.objs = st.objs.filter(o => !sel.includes(o)); sel = []; commit(); }
        if (A === 'dup' && sel.length) { remember(); const cp = sel.map(o => { const n = JSON.parse(JSON.stringify(o)); const t = tr(n); t[0] += 16; t[1] += 16; return n; }); st.objs.push(...cp); sel = cp; commit(); }
        if (A === 'front' && sel.length) { remember(); st.objs = [...st.objs.filter(o => !sel.includes(o)), ...st.objs.filter(o => sel.includes(o))]; commit(); }
        if (A === 'back' && sel.length) { remember(); st.objs = [...st.objs.filter(o => sel.includes(o)), ...st.objs.filter(o => !sel.includes(o))]; commit(); }
        if (A === 'clear') { if (!st.objs.length && !base) return; remember(); st.objs = []; sel = []; base = null; st.base = ''; commit(); }
        if (A === 'png') { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c2.width, c2.height); const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; paint(tmp.getContext('2d'), st.objs, k()); x.drawImage(tmp, 0, 0);
          const l = document.createElement('a'); l.download = `${T('drawing')}-${todayISO()}.png`; l.href = c2.toDataURL('image/png'); l.click(); }
      });
      const outside = e => { if (!e.target.closest || !e.target.closest('.dr-pop, [data-pop]') || !b.contains(e.target)) pop(''); };
      document.addEventListener('pointerdown', outside, true);
      b.addEventListener('change', e => {
        const r = e.target.dataset.role;
        if (r === 'size') { st.size = +e.target.value; save(); editSel(o => { o.w = st.size; }); ui(); }
        if (r === 'fill') { st.fill = e.target.checked; save(); editSel(o => { if (o.t === 'sh' && !['line', 'arrow'].includes(o.k)) o.f = st.fill; }); }
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'own') { st.color = e.target.value; if (st.brush === 'eraser') st.brush = 'pen'; save(); editSel(o => { if (!(o.t === 's' && o.b === 'eraser')) o.c = st.color; }); ui(); } });
      ui(); fit();
      return () => { ro.disconnect(); clearTimeout(saveTimer); document.removeEventListener('pointerdown', outside, true); };
    }
  },

  /* ----- Planning de la leçon (icônes Didac, liste ou checklist) ----- */
  plan: {
    icon: 'task-list', w: 400, h: 400, init: () => ({ title: '', items: [], mode: 'check' }),
    mount(b, wd) {
      const st = wd.state; st.mode = st.mode || 'check';
      let editing = !st.items.length, draft = null;
      function render() {
        if (editing) {
          draft = draft || st.items.map(i => ({ ...i }));
          if (!draft.length) draft.push({ t: '', d: false, icon: '' });
          b.innerHTML = `<div class="panel-sub" style="padding:10px;gap:8px">
            <label class="field"><span>${T('planTitle')}</span><input class="inp" data-role="title" value="${esc(st.title)}" placeholder="${T('w_plan')}"></label>
            <div class="row"><span class="lbl-s">${T('display')}</span><div class="seg-s" role="group">${['check', 'list', 'crit'].map(m => `<button data-mode="${m}" aria-pressed="${st.mode === m}">${T('plan_' + m)}</button>`).join('')}</div></div>
            <div class="plan-edit">${draft.map((it, i) => `<div class="plan-erow">
              <button class="ic-btn" data-pick="${i}" title="${T('chooseIcon')}" aria-label="${T('chooseIcon')}">${it.icon ? ICON(it.icon) : '<span>+</span>'}</button>
              <input class="inp" data-t="${i}" value="${esc(it.t)}" placeholder="${st.mode === 'crit' ? T('criterion') : T('activity')} ${i + 1}">
              <button class="w-x" data-up="${i}" aria-label="↑" title="↑">↑</button><button class="w-x" data-del="${i}" aria-label="${T('delete')}" title="${T('delete')}">×</button></div>`).join('')}</div>
            <div class="row"><button class="btn btn--s btn--ghost" data-act="addrow">+ ${st.mode === 'crit' ? T('addCriterion') : T('addActivity')}</button><span style="flex:1"></span><button class="btn" data-act="ok">OK</button></div></div>`;
          return;
        }
        const CR = ['crNot', 'crPart', 'crOk'], ok = st.items.filter(it => it.s === 2).length;
        b.innerHTML = `${st.title || st.mode === 'crit' ? `<div class="plan-title">${esc(st.title || T('critTitle'))}</div>` : ''}<div class="plan-list">${st.items.map((it, i) => {
          const lead = it.icon ? `<span class="plan-ic">${ICON(it.icon)}</span>` : `<span class="plan-n">${i + 1}</span>`;
          if (st.mode === 'crit') { const v = it.s || 0; return `<button class="plan-item plan-cr cr-${v}" data-cr="${i}" title="${T('crHint')}">${lead}<span class="plan-t">${esc(it.t)}</span><span class="cr-st"><span class="cr-dot" aria-hidden="true">${['', '◐', '✓'][v]}</span><span class="cr-l">${T(CR[v])}</span></span></button>`; }
          return st.mode === 'check'
            ? `<label class="plan-item ${it.d ? 'is-done' : ''}">${lead}<span class="plan-t">${esc(it.t)}</span><input type="checkbox" data-i="${i}" ${it.d ? 'checked' : ''}></label>`
            : `<div class="plan-item">${lead}<span class="plan-t">${esc(it.t)}</span></div>`;
        }).join('')}</div>
          <div class="ctl">${st.mode === 'crit' && st.items.length ? `<span class="cr-sum"><b>${ok} / ${st.items.length}</b> ${T('crOk')}</span><span style="flex:1"></span>` : ''}<button class="btn btn--s btn--ghost" data-act="edit">${T('edit')}</button>${st.mode !== 'list' ? `<button class="btn btn--s btn--ghost" data-act="uncheck">${T('uncheckAll')}</button>` : ''}</div>`;
      }
      const readDraft = () => { b.querySelectorAll('[data-t]').forEach(inp => { draft[+inp.dataset.t].t = inp.value; }); const ti = $('[data-role=title]', b); if (ti) st.title = ti.value.trim(); };
      b.addEventListener('change', e => { if (e.target.dataset.i !== undefined) { st.items[+e.target.dataset.i].d = e.target.checked; save(); render(); } });
      b.addEventListener('click', e => {
        const md = e.target.closest('[data-mode]'); if (md) { readDraft(); st.mode = md.dataset.mode; save(); render(); return; }
        const cr = e.target.closest('[data-cr]'); if (cr) { const it = st.items[+cr.dataset.cr]; it.s = ((it.s || 0) + 1) % 3; save(); render(); const f = b.querySelector(`[data-cr="${cr.dataset.cr}"]`); if (f) f.focus(); return; }
        const pk = e.target.closest('[data-pick]');
        if (pk) { readDraft(); const i = +pk.dataset.pick; iconPicker(draft[i].icon, ic => { draft[i].icon = ic; render(); }); return; }
        const up = e.target.closest('[data-up]'); if (up) { readDraft(); const i = +up.dataset.up; if (i > 0) [draft[i - 1], draft[i]] = [draft[i], draft[i - 1]]; render(); return; }
        const del = e.target.closest('[data-del]'); if (del) { readDraft(); draft.splice(+del.dataset.del, 1); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'addrow') { readDraft(); draft.push({ t: '', d: false, icon: '' }); render(); const ins = b.querySelectorAll('[data-t]'); ins[ins.length - 1].focus(); }
        if (a.dataset.act === 'edit') { editing = true; draft = null; render(); }
        if (a.dataset.act === 'uncheck') { st.items.forEach(i => { i.d = false; i.s = 0; }); save(); render(); }
        if (a.dataset.act === 'ok') { readDraft(); st.items = draft.map(i => ({ ...i, t: i.t.trim() })).filter(i => i.t || i.icon); draft = null; editing = !st.items.length; save(); render(); }
      });
      b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.t !== undefined) { e.preventDefault(); $('[data-act=addrow]', b).click(); } });
      render();
    }
  },

  /* ----- Tableau des scores : équipes, points ----- */
  score: {
    icon: 'trophy', w: 520, h: 300, sets: true, init: () => ({ teams: [{ n: '', p: 0 }, { n: '', p: 0 }], step: 1 }),
    mount(b, wd) {
      const st = wd.state; if (!Array.isArray(st.teams) || !st.teams.length) st.teams = [{ n: '', p: 0 }, { n: '', p: 0 }];
      const TC = ['rot', 'blau', 'gruen', 'orange', 'pink', 'gelb'];
      const nm = (t, i) => t.n || `${T('team')} ${i + 1}`;
      function render() {
        const max = Math.max(...st.teams.map(t => t.p)), lead = st.teams.filter(t => t.p === max).length === 1 && max > 0;
        b.innerHTML = `<div class="sc-grid" style="--n:${st.teams.length}">${st.teams.map((t, i) => `<div class="sc-team sc-${TC[i % 6]}${lead && t.p === max ? ' is-lead' : ''}">
            <input class="sc-name" data-n="${i}" value="${esc(t.n)}" placeholder="${esc(nm(t, i))}" aria-label="${T('team')} ${i + 1}" maxlength="30">
            <button class="sc-pts digits" data-add="${i}" title="+${st.step}" aria-label="${esc(nm(t, i))} : ${t.p} · +${st.step}">${t.p}</button>
            <div class="sc-pm"><button class="tb" data-sub="${i}" aria-label="−${st.step}">−</button><button class="tb" data-add="${i}" aria-label="+${st.step}">+</button></div></div>`).join('')}</div>
          <div class="ctl w-set"><span class="lbl-s">${T('scTeams')}</span><button class="tb" data-act="tminus" aria-label="−">−</button><b>${st.teams.length}</b><button class="tb" data-act="tplus" aria-label="+">+</button>
            <span class="lbl-s">${T('scStep')}</span><select class="inp" data-role="step">${[1, 2, 5, 10].map(s => `<option ${s === st.step ? 'selected' : ''}>${s}</option>`).join('')}</select>
            <button class="btn btn--s btn--ghost" data-act="zero">${T('scZero')}</button></div>`;
      }
      b.addEventListener('click', e => {
        const ad = e.target.closest('[data-add]'), sb = e.target.closest('[data-sub]');
        if (ad || sb) { const i = +(ad || sb).dataset[ad ? 'add' : 'sub']; st.teams[i].p = Math.max(-999, Math.min(9999, st.teams[i].p + (ad ? 1 : -1) * st.step)); save(); render();
          const f = b.querySelector(`.sc-pts[data-add="${i}"]`); if (f && ad) { f.classList.add('is-bump'); } return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'tplus' && st.teams.length < 6) st.teams.push({ n: '', p: 0 });
        if (a.dataset.act === 'tminus' && st.teams.length > 1) st.teams.pop();
        if (a.dataset.act === 'zero') st.teams.forEach(t => { t.p = 0; });
        save(); render();
      });
      b.addEventListener('input', e => { if (e.target.dataset.n !== undefined) { st.teams[+e.target.dataset.n].n = e.target.value.slice(0, 30); save(); } });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'step') { st.step = +e.target.value || 1; save(); render(); } });
      render();
    }
  },

  /* ----- Parking à questions ----- */
  parking: {
    icon: 'chat-bubble-square-question', w: 420, h: 380, init: () => ({ qs: [] }),
    mount(b, wd) {
      const st = wd.state; if (!Array.isArray(st.qs)) st.qs = [];
      const PC = ['gelb', 'blau', 'gruen', 'pink', 'orange'];
      function render(focus) {
        const open = st.qs.filter(q => !q.ok).length;
        b.innerHTML = `<form class="pk-add"><input class="inp" data-role="q" maxlength="200" placeholder="${T('pkPh')}" aria-label="${T('pkPh')}"><button class="btn btn--s">+</button></form>
          <div class="pk-list">${st.qs.length ? st.qs.map((q, i) => `<div class="pk-q pk-${PC[i % 5]}${q.ok ? ' is-ok' : ''}"><button class="pk-ck" data-ok="${i}" aria-pressed="${!!q.ok}" title="${T('pkDone')}" aria-label="${T('pkDone')}">${q.ok ? '✓' : ''}</button><span class="pk-t">${esc(q.t)}</span><button class="w-x" data-del="${i}" title="${T('delete')}" aria-label="${T('delete')}">×</button></div>`).join('') : `<p class="lbl-s pk-empty">${T('pkEmpty')}</p>`}</div>
          ${st.qs.length ? `<div class="ctl"><span class="lbl-s">${open} ${T('pkOpen')}</span><span style="flex:1"></span>${st.qs.some(q => q.ok) ? `<button class="btn btn--s btn--ghost" data-act="clean">${T('pkClean')}</button>` : ''}</div>` : ''}`;
        if (focus) { const f = $('[data-role=q]', b); if (f) f.focus(); }
      }
      b.addEventListener('submit', e => { e.preventDefault(); const f = $('[data-role=q]', b), v = f.value.trim(); if (!v) return; st.qs.push({ t: v.slice(0, 200), ok: false }); if (st.qs.length > 60) st.qs.shift(); save(); render(true); const L = $('.pk-list', b); if (L) L.scrollTop = L.scrollHeight; });
      b.addEventListener('click', e => {
        const ok = e.target.closest('[data-ok]'); if (ok) { const q = st.qs[+ok.dataset.ok]; q.ok = !q.ok; save(); render(); return; }
        const d = e.target.closest('[data-del]'); if (d) { st.qs.splice(+d.dataset.del, 1); save(); render(); return; }
        if (e.target.closest('[data-act=clean]')) { st.qs = st.qs.filter(q => !q.ok); save(); render(); }
      });
      render();
    }
  },

  /* ----- Petit bac : une lettre au hasard, des catégories, un minuteur ----- */
  bac: {
    glyph: 'A?', w: 620, h: 400, sets: true, init: () => ({ cats: '', letter: '', used: [], sec: 120, excl: 'KQWXYZ', endAt: null, left: null }),
    mount(b, wd) {
      const st = wd.state; let tick = null, spin = null;
      const cats = () => (st.cats.trim() ? st.cats : T('bacDefault')).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 16);
      const pool = () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(c => !String(st.excl || '').toUpperCase().includes(c));
      const left = () => st.endAt ? Math.max(0, (st.endAt - Date.now()) / 1000) : (st.left !== null && st.left !== undefined ? st.left : st.sec);
      function render() {
        const C = cats(), L = left(), run = !!st.endAt;
        b.innerHTML = `<div class="bac"><div class="bac-l"><div class="bac-letter ${st.letter ? '' : 'is-empty'}" aria-live="polite">${esc(st.letter || '?')}</div>
            <button class="btn" data-act="draw">${T('bacDraw')}</button>
            ${st.sec ? `<div class="bac-time ${run ? 'is-run' : ''} ${L <= 0 ? 'is-stop' : ''}"><span>${L <= 0 ? T('bacStop') : fmtMS(Math.ceil(L))}</span><button class="tb" data-act="go" aria-label="${run ? T('pause') : T('start')}">${run ? '⏸' : '▶'}</button><button class="tb" data-act="reset" aria-label="${T('restart')}">↺</button></div>` : ''}</div>
          <ol class="bac-cats ${st.play ? 'is-play' : ''}" style="--n:${C.length}">${C.map((c, i) => { const r = st.res && st.res[i], a = (st.ans || {})[i] || '';
            return `<li class="${r ? 'is-' + r : ''}"><b>${esc(c)}</b>${st.play ? `<span class="bac-inw"><input class="inp bac-in" data-ans="${i}" value="${esc(a)}" ${st.letter ? '' : 'disabled'} autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" aria-label="${esc(c)}" placeholder="${st.letter ? esc(st.letter) + '…' : ''}">${r ? `<i class="bac-r" title="${T('bacR_' + r)}">${{ ok: '✓', unk: '?', bad: '✗' }[r]}</i>` : ''}</span>` : `<span>${st.letter ? esc(st.letter) + '…' : ''}</span>`}</li>`; }).join('')}</ol></div>
          ${st.play && st.letter ? `<div class="ctl bac-chk"><button class="btn" data-act="check" ${st.checking ? 'disabled' : ''}>${st.checking ? '…' : T('bacCheck')}</button>${st.res ? `<span class="ex-score">${Object.values(st.res).filter(x => x === 'ok').length} / ${C.length}</span><span class="lbl-s">✓ ${T('bacR_ok')} · ? ${T('bacR_unk')} · ✗ ${T('bacR_bad')}</span>` : `<span class="lbl-s">${T('bacCheckHint')}</span>`}${st.netErr ? `<span class="lbl-s rc-err">${T('bacNet')}</span>` : ''}</div>` : ''}
          <div class="ctl w-set"><label class="field bac-f"><span>${T('bacCats')}</span><textarea class="inp" rows="4" data-role="cats" placeholder="${esc(T('bacDefault'))}">${esc(st.cats)}</textarea></label>
            <label class="field"><span>${T('skTime')}</span><select class="inp" data-role="sec">${[60, 90, 120, 180, 300, 0].map(x => `<option value="${x}" ${x === st.sec ? 'selected' : ''}>${x ? fmtMS(x) : '∞'}</option>`).join('')}</select></label>
            <label class="field"><span>${T('bacExcl')}</span><input class="inp" data-role="excl" value="${esc(st.excl)}" maxlength="26" style="width:8em"></label>
            <div class="seg-s" role="group"><button data-bmode="0" aria-pressed="${!st.play}">${T('bacBoard')}</button><button data-bmode="1" aria-pressed="${!!st.play}">${T('bacPlay')}</button></div>
            ${st.play ? `<label class="field"><span>${T('bacLang')}</span><select class="inp" data-role="blang">${['fr', 'de', 'it', 'en'].map(l => `<option value="${l}" ${l === (st.lang || S.lang || 'fr') ? 'selected' : ''}>${l.toUpperCase()}</option>`).join('')}</select></label>` : ''}
            <span class="lbl-s">${T('bacUsed')} : ${esc((st.used || []).join(' ')) || '–'}</span></div>`;
      }
      function upd() { const el = $('.bac-time span', b); if (!el) return; const L = left(); if (st.endAt && L <= 0) { st.endAt = null; st.left = 0; save(); render(); return; } el.textContent = L <= 0 ? T('bacStop') : fmtMS(Math.ceil(L)); el.parentElement.classList.toggle('is-low', L <= 10 && L > 0); }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
        if (k === 'draw') {
          let P = pool().filter(c => !(st.used || []).includes(c)); if (!P.length) { st.used = []; P = pool(); } if (!P.length) return;
          const fin = P[Math.floor(Math.random() * P.length)]; let n = 0; clearInterval(spin); const el = $('.bac-letter', b); el.classList.remove('is-empty'); el.classList.add('is-spin');
          st.ans = {}; st.res = null; st.netErr = false;
          spin = setInterval(() => { el.textContent = P[Math.floor(Math.random() * P.length)]; if (++n > 12) { clearInterval(spin); st.letter = fin; st.used = [...(st.used || []), fin]; st.left = null; st.endAt = st.sec ? Date.now() + st.sec * 1000 : null; save(); render(); } }, 70);
          return;
        }
        if (k === 'go') { if (st.endAt) { st.left = left(); st.endAt = null; } else { const L = left(); st.endAt = Date.now() + (L > 0 ? L : st.sec) * 1000; st.left = null; } save(); render(); }
        if (k === 'reset') { st.endAt = null; st.left = null; save(); render(); }
        if (k === 'check') bacCheck();
      });
      b.addEventListener('click', e => { const m = e.target.closest('[data-bmode]'); if (m) { st.play = m.dataset.bmode === '1'; save(); render(); } });
      b.addEventListener('input', e => { if (e.target.dataset.ans !== undefined) { st.ans = st.ans || {}; st.ans[e.target.dataset.ans] = e.target.value.slice(0, 60); if (st.res) { delete st.res[e.target.dataset.ans]; const li = e.target.closest('li'); li.className = ''; const r = li.querySelector('.bac-r'); if (r) r.remove(); } save(); } });
      b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.ans !== undefined) { e.preventDefault(); const n = b.querySelector(`[data-ans="${+e.target.dataset.ans + 1}"]`); if (n) n.focus(); else e.target.blur(); } });
      // vérification : 1re lettre (sans article) + existence du mot dans le Wiktionnaire de la langue choisie (seuls les mots partent vers Wikimedia)
      const ART = /^(l['’]|le |la |les |un |une |des |der |die |das |den |dem |ein |eine |einen |il |lo |gli |i |le |una |uno |un['’]|the |a |an )/i;
      async function bacCheck() {
        const C = cats(), lang = st.lang || S.lang || 'fr', res = {}, words = {};
        C.forEach((_, i) => { const raw = String((st.ans || {})[i] || '').trim(), w = raw.replace(ART, '').trim(); if (!w) { res[i] = 'bad'; return; }
          if (base(w.charAt(0)).toUpperCase() !== st.letter) { res[i] = 'bad'; return; } words[i] = w; });
        st.checking = true; st.netErr = false; render();
        try { const found = await wikFind(lang, Object.values(words)); Object.entries(words).forEach(([i, w]) => { res[i] = found.has(w) ? 'ok' : 'unk'; }); }
        catch (err) { st.netErr = true; Object.keys(words).forEach(i => { res[i] = 'unk'; }); }
        st.checking = false; st.res = res; save(); render();
      }
      const base = ch => String(ch).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      b.addEventListener('change', e => { const r = e.target.dataset.role; if (!['blang', 'cats', 'sec', 'excl'].includes(r)) return; if (r === 'blang') { st.lang = e.target.value; st.res = null; save(); render(); return; } if (r === 'cats') st.cats = e.target.value.slice(0, 1000); if (r === 'sec') { st.sec = +e.target.value; st.endAt = null; st.left = null; } if (r === 'excl') st.excl = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); save(); render(); });
      tick = setInterval(upd, 250); render();
      return () => { clearInterval(tick); clearInterval(spin); };
    }
  },

  /* ----- Dés à histoires : images tirées au hasard pour inventer une histoire ----- */
  story: {
    glyph: '🎲', w: 640, h: 380, sets: true, init: () => ({ n: 6, src: 'ready', faces: [], vals: [] }),
    mount(b, wd) {
      const st = wd.state; if (!Array.isArray(st.faces)) st.faces = []; if (!Array.isArray(st.vals)) st.vals = [];
      const READY = ['🏠', '🔑', '🌳', '🌙', '☀️', '⭐', '🌧️', '⚡', '🔥', '🌊', '⛰️', '🏝️', '🏰', '🚀', '✈️', '🚲', '🚂', '⛵', '🐉', '🐱', '🐶', '🐦', '🐟', '🦊', '🐢', '🦋', '🍎', '🎂', '🍕', '☕', '🎁', '🎈', '📱', '📷', '💡', '⏰', '🧭', '🗺️', '📚', '✉️', '🎸', '⚽', '👑', '💎', '🪄', '🧳', '🔍', '🕷️', '👻', '🤖', '🧙', '🏥', '🌈', '❓'];
      const bank = () => st.src === 'own' && st.faces.length ? st.faces.map(f => ({ own: f })) : READY.map(e => ({ e }));
      // mode « Mots par dé » : chaque dé a sa liste (un mot par ligne, ou séparés par virgules / points-virgules)
      if (!Array.isArray(st.dw)) st.dw = [];
      const dieWords = i => String(st.dw[i] || '').split(/\n|[;,]/).map(x => x.trim()).filter(Boolean).slice(0, 30);
      const perDie = () => st.src === 'dice';
      const faceHTML = f => f.e ? `<span class="sd-e">${f.e}</span>` : f.own.src ? `<img src="${esc(f.own.src)}" alt="${esc(f.own.w || '')}" referrerpolicy="no-referrer" draggable="false">` : `<span class="sd-w">${esc(f.own.w || '')}</span>`;
      function roll() { if (perDie()) { st.vals = Array.from({ length: st.n }, (_, i) => { const W = dieWords(i); return W.length ? Math.floor(Math.random() * W.length) : -1; }); return; } const B = bank(), a = [...B.keys()]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } st.vals = a.slice(0, Math.min(st.n, B.length)); }
      function render(anim) {
        const B = bank(), pd = perDie();
        if (pd ? st.vals.length !== st.n || st.vals.some((v, i) => v >= dieWords(i).length) : !st.vals.length || st.vals.some(v => !B[v])) roll();
        const face = (v, i) => pd ? (v >= 0 ? `<span class="sd-w">${esc(dieWords(i)[v])}</span>` : `<span class="sd-w lbl-s">${i + 1}</span>`) : faceHTML(B[v]);
        b.innerHTML = `<div class="sd" style="--n:${st.vals.length};--rows:${Math.ceil(st.vals.length / 5)}">${st.vals.map((v, i) => `<button class="sd-die ${anim ? 'is-roll' : ''}" data-one="${i}" title="${T('sdOne')}" style="animation-delay:${i * 60}ms">${face(v, i)}</button>`).join('')}</div>
          <div class="ctl"><span class="w-set w-set--in"><label class="lbl-s">${T('sdCount')} <select class="inp" data-role="n">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => `<option ${x === st.n ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
            <span class="seg-s" role="group"><button data-src="ready" aria-pressed="${st.src !== 'own' && st.src !== 'dice'}">${T('sdReady')}</button><button data-src="own" aria-pressed="${st.src === 'own'}">${T('sdOwn')} (${st.faces.length})</button><button data-src="dice" aria-pressed="${st.src === 'dice'}">${T('sdPerDie')}</button></span></span>
            <span style="flex:1"></span><button class="btn" data-act="roll">${T('roll')}</button></div>
          ${st.src === 'own' ? `<div class="w-set sd-own"><div class="sd-faces">${st.faces.map((f, i) => `<span class="sd-face">${faceHTML({ own: f })}<button class="w-x" data-fdel="${i}" aria-label="${T('delete')}">×</button></span>`).join('') || `<span class="lbl-s">${T('sdOwnHint')}</span>`}</div>
            <form class="row sd-add"><input class="inp" data-role="w" maxlength="40" placeholder="${T('sdWordPh')}"><button class="btn btn--s btn--ghost">+ ${T('sdWord')}</button><button type="button" class="btn btn--s btn--ghost" data-act="img">+ ${T('sdImg')}</button></form></div>` : ''}
          ${pd ? `<div class="w-set sd-pd"><p class="lbl-s">${T('sdPerDieHint')}</p><div class="sd-pdg">${Array.from({ length: st.n }, (_, i) => `<label class="field"><span>${T('sdDie')} ${i + 1} (${dieWords(i).length})</span><textarea class="inp" rows="6" data-dw="${i}" placeholder="${T('sdPerDiePh')}">${esc(st.dw[i] || '')}</textarea></label>`).join('')}</div></div>` : ''}`;
      }
      b.addEventListener('click', e => {
        const one = e.target.closest('[data-one]'); if (one && perDie()) { const i = +one.dataset.one, W = dieWords(i); if (W.length) { let v = Math.floor(Math.random() * W.length); if (W.length > 1 && v === st.vals[i]) v = (v + 1) % W.length; st.vals[i] = v; save(); render(); const d = b.querySelector(`[data-one="${i}"]`); if (d) d.classList.add('is-roll'); } return; }
        if (one) { const i = +one.dataset.one, B = bank(), free = [...B.keys()].filter(k => !st.vals.includes(k)); if (free.length) { st.vals[i] = free[Math.floor(Math.random() * free.length)]; save(); render(); const d = b.querySelector(`[data-one="${i}"]`); if (d) d.classList.add('is-roll'); } return; }
        const sr = e.target.closest('[data-src]'); if (sr) { st.src = sr.dataset.src; st.vals = []; save(); render(); return; }
        const fd = e.target.closest('[data-fdel]'); if (fd) { st.faces.splice(+fd.dataset.fdel, 1); st.vals = []; save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'roll') { roll(); save(); render(true); }
        if (a.dataset.act === 'img') imgPicker('', im => { st.faces.push({ src: im.src, by: im.by || '', lic: im.lic || '' }); st.vals = []; if (!save(true)) { st.faces.pop(); alertBox(T('storageFull')); } render(); });
      });
      b.addEventListener('submit', e => { e.preventDefault(); const f = $('[data-role=w]', b), v = f.value.trim(); if (!v) return; st.faces.push({ w: v.slice(0, 40) }); st.vals = []; save(); render(); const f2 = $('[data-role=w]', b); if (f2) f2.focus(); });
      b.addEventListener('change', e => {
        if (e.target.dataset.role === 'n') { st.n = +e.target.value; roll(); save(); render(true); }
        if (e.target.dataset.dw !== undefined) { st.dw[+e.target.dataset.dw] = e.target.value.slice(0, 2000); save(); roll(); render(); }
      });
      // coller plusieurs blocs (séparés par une ligne vide) dans une case = remplir les dés suivants
      b.addEventListener('paste', e => {
        const ta = e.target.closest && e.target.closest('[data-dw]'); if (!ta) return;
        const txt = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r/g, ''); const B2 = txt.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean); if (B2.length < 2) return;
        e.preventDefault(); const i0 = +ta.dataset.dw; B2.slice(0, 9 - i0).forEach((x, k) => { st.dw[i0 + k] = x.slice(0, 2000); }); st.n = Math.max(st.n, Math.min(9, i0 + B2.length)); roll(); save(); render(true);
      });
      render();
    }
  },

  /* ----- L'imposteur (façon Undercover) : chacun voit son mot en secret, l'imposteur a un mot voisin, Mr White n'en a pas ----- */
  spy: {
    glyph: '🕵', w: 720, h: 460, sets: true, init: () => ({ text: '', listId: '', classId: '', n: 6, nImp: 1, white: false, dist: 'pass', used: [], g: null }),
    mount(b, wd) {
      const st = wd.state;
      const pairs = () => listCards(listById(st.listId) ? listById(st.listId).text : st.text).filter(p => p.f && p.b);
      const ROLE = { c: 'spyCivil', i: 'spyImp', w: 'spyWhite' };
      function deal() {
        const P = pairs(); if (!P.length) return;
        let free = P.map((_, i) => i).filter(i => !(st.used || []).includes(i)); if (!free.length) { st.used = []; free = P.map((_, i) => i); }
        const k = free[Math.floor(Math.random() * free.length)], pr = [P[k].f, P[k].b]; st.used = [...(st.used || []), k];
        const cls = st.classId && classById(st.classId), names = cls ? presentStudents(cls).map(x => x.name) : Array.from({ length: st.n }, (_, i) => `${T('spyPlayer')} ${i + 1}`);
        const n = names.length, nImp = Math.max(1, Math.min(st.nImp, Math.floor((n - 1) / 2))), white = st.white && n >= 4;
        const roles = shuffleCopy([...Array(nImp).fill('i'), ...(white ? ['w'] : []), ...Array(Math.max(0, n - nImp - (white ? 1 : 0))).fill('c')]);
        const order = shuffleCopy(names.map((_, i) => i)); if (roles[order[0]] === 'w' && order.length > 1) order.push(order.shift()); // Mr White ne commence jamais
        st.g = { pl: names.map((nm, i) => ({ n: nm, r: roles[i] })), w: pr, step: 'deal', d: 0, show: false, order, out: [], win: null, guess: false, all: false };
        if (st.dist === 'print') { st.g.step = 'play'; printSpy(st.g); }
      }
      const wordOf = (g, p) => p.r === 'w' ? null : p.r === 'i' ? g.w[1] : g.w[0];
      const secret = (g, i) => secretURL({ t: 'w', n: g.pl[i].n, w: wordOf(g, g.pl[i]), l: S.lang, z: uid().slice(0, 4) });
      function printSpy(g) {
        printCards(`<div class="pc">${g.pl.map(p => `<div><span class="n">${esc(p.n)}</span><span class="s">${T('spyPrintFold')}</span><span class="fold">✂ · · · · · · · · · · · · · ·</span>${wordOf(g, p) ? `<span class="s">${T('spyYourWord')}</span><span class="w">${esc(wordOf(g, p))}</span>` : `<span class="w">${T('spyWhite')}</span><span class="s">${T('spyNoWord')}</span>`}</div>`).join('')}</div>`, T('w_spy'));
      }
      function fillQR() { b.querySelectorAll('[data-qr]').forEach(x => { const g = st.g; if (!g || !g.pl[+x.dataset.qr]) return; qrSVG(secret(g, +x.dataset.qr)).then(v => { x.innerHTML = v; }).catch(() => { x.textContent = T('qrFail'); }); }); }
      const alive = g => g.pl.map((_, i) => i).filter(i => !g.out.includes(i));
      function checkWin(g) {
        const A = alive(g), bad = A.filter(i => g.pl[i].r !== 'c').length, good = A.length - bad;
        if (!bad) g.win = 'c'; else if (good <= 1 || bad >= good) g.win = 'i';
        if (g.win) g.step = 'end';
      }
      function render() {
        const g = st.g, P = pairs(), lists = S.lists || [];
        if (!g) {
          b.innerHTML = `<div class="spy-setup"><div class="spy-intro"><b>${T('w_spy')}</b><p class="lbl-s">${T('spyRules')}</p></div>
            <div class="row spy-row"><select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
              <label class="btn btn--ghost btn--s">CSV<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden data-role="csv"></label><button class="btn btn--ghost btn--s" data-act="csvEx">${T('csvEx')}</button></div>
            ${listById(st.listId) ? '' : `<textarea class="inp spy-ta" data-role="text" placeholder="${T('spyPh')}">${esc(st.text)}</textarea>`}
            <div class="row spy-row"><label class="field"><span>${T('spyPlayers')}</span><select class="inp" data-role="classId"><option value="">${T('spyNumbers')}</option>${S.classes.map(c => `<option value="${c.id}" ${c.id === st.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
              ${st.classId ? '' : `<label class="field"><span>${T('spyHowMany')}</span><input class="inp" type="number" min="3" max="30" value="${st.n}" data-role="n" style="width:5em"></label>`}
              <label class="field"><span>${T('spyImps')}</span><select class="inp" data-role="nImp">${[1, 2, 3].map(x => `<option ${x === st.nImp ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
              <label class="chk" title="${T('spyWhiteHint')}"><input type="checkbox" data-role="white" ${st.white ? 'checked' : ''}> ${T('spyWhite')}</label></div>
            <div class="row spy-row"><span class="lbl-s">${T('spyDist')}</span><div class="seg-s" role="group" aria-label="${T('spyDist')}">${['pass', 'qr', 'print'].map(k => `<button data-dist="${k}" aria-pressed="${(st.dist || 'pass') === k}" title="${T('spyDistH_' + k)}">${T('spyDist_' + k)}</button>`).join('')}</div>
              <span style="flex:1"></span><button class="btn" data-act="deal" ${P.length ? '' : 'disabled'}>${T('spyStart')} (${P.length})</button></div></div>`;
          return;
        }
        if (g.step === 'deal' && st.dist === 'qr') {
          if (g.all) { b.innerHTML = `<div class="spy-qrs"><div class="spy-qgrid">${g.pl.map((p, i) => `<figure><div class="spy-qr" data-qr="${i}"></div><figcaption>${esc(p.n)}</figcaption></figure>`).join('')}</div>
            <div class="ctl"><span class="lbl-s">${T('spyQrAll')}</span><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="qrOne">${T('spyQrOne')}</button><button class="btn" data-act="qrDone">${T('spyQrDone')} →</button></div></div>`; fillQR(); return; }
          const p = g.pl[g.d];
          b.innerHTML = `<div class="spy-deal is-qr"><span class="lbl-s">${g.d + 1} / ${g.pl.length}</span><b class="spy-name">${esc(p.n)}</b><div class="spy-qr is-big" data-qr="${g.d}"></div><span class="lbl-s">${T('spyQrScan')}</span>
            <div class="ctl"><button class="btn btn--ghost btn--s" data-act="qrAll">${T('spyQrGrid')}</button><span style="flex:1"></span><button class="btn" data-act="hide">${g.d + 1 < g.pl.length ? T('spyNext') + ' →' : T('spyQrDone') + ' →'}</button></div></div>`;
          fillQR(); return;
        }
        if (g.step === 'deal') {
          const p = g.pl[g.d], word = wordOf(g, p);
          b.innerHTML = `<div class="spy-deal"><span class="lbl-s">${g.d + 1} / ${g.pl.length}</span><b class="spy-name">${esc(p.n)}</b>
            ${g.show ? `<div class="spy-card is-up">${word ? `<span class="lbl-s">${T('spyYourWord')}</span><b>${esc(word)}</b>` : `<b>${T('spyWhite')}</b><span class="lbl-s">${T('spyNoWord')}</span>`}</div><button class="btn" data-act="hide">${T('spyHide')} →</button>`
              : `<button class="spy-card" data-act="show"><span>👁</span><span>${T('spyTap')}</span></button><span class="lbl-s">${T('spyPass')}</span>`}</div>`;
          return;
        }
        const A = alive(g);
        b.innerHTML = `<div class="spy-play">${g.step === 'end' ? `<div class="spy-win ${g.win === 'c' ? 'is-c' : 'is-i'}"><b>${g.win === 'c' ? T('spyWinC') : g.win === 'w' ? T('spyWinW') : T('spyWinI')}</b><span>${T('spyWords')} : <b>${esc(g.w[0])}</b> · ${T('spyImp')} : <b>${esc(g.w[1])}</b></span></div>`
            : `<p class="lbl-s spy-help">${g.guess ? T('spyGuessQ') : T('spyRound')}</p>`}
          ${g.guess ? `<div class="row spy-guess"><b>${T('spyWhite')}</b><button class="btn" data-act="wRight">${T('spyGuessOk')}</button><button class="btn btn--ghost" data-act="wWrong">${T('spyGuessNo')}</button></div>` : ''}
          <ol class="spy-list">${g.order.map((i, k) => { const p = g.pl[i], out = g.out.includes(i), showR = out || g.step === 'end';
            return `<li class="${out ? 'is-out' : ''} ${showR ? 'r-' + p.r : ''}"><span class="spy-k">${k + 1}</span><span class="spy-n">${esc(p.n)}</span>${showR ? `<span class="spy-r">${T(ROLE[p.r])}</span>` : ''}${!out && g.step !== 'end' && !g.guess ? `<button class="btn btn--ghost btn--s" data-out="${i}">${T('spyVote')}</button>` : ''}</li>`; }).join('')}</ol>
          <div class="ctl"><span class="lbl-s">${A.length} ${T('spyAlive')}</span><span style="flex:1"></span>${g.step !== 'end' && st.dist === 'qr' ? `<button class="btn btn--ghost btn--s" data-act="qrAll">QR</button>` : ''}${g.step !== 'end' && st.dist === 'print' ? `<button class="btn btn--ghost btn--s" data-act="reprint">${T('spyReprint')}</button>` : ''}${g.step === 'end' ? `<button class="btn" data-act="deal">${T('spyAgain')}</button>` : ''}<button class="btn btn--ghost btn--s" data-act="setup">${T('spySetup')}</button></div></div>`;
      }
      b.addEventListener('click', e => {
        const o = e.target.closest('[data-out]'), g = st.g, ds = e.target.closest('[data-dist]');
        if (ds) { st.dist = ds.dataset.dist; save(); render(); return; }
        if (o && g) { const i = +o.dataset.out; g.out.push(i); if (g.pl[i].r === 'w') g.guess = true; else checkWin(g); save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
        if (k === 'csvEx') { const csv = '﻿' + [[T('spyCivil'), T('spyImp')], ['chat', 'chien'], ['plage', 'piscine'], ['café', 'thé'], ['train', 'bus'], ['pomme', 'poire']].map(r => r.join(';')).join('\r\n') + '\r\n'; const x = document.createElement('a'); x.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); x.download = 'imposteur-exemple.csv'; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(x.href); x.remove(); }, 1000); return; }
        if (k === 'deal') { deal(); save(); render(); return; }
        if (k === 'show' && g) { g.show = true; save(); render(); return; }
        if (k === 'hide' && g) { g.show = false; g.d++; if (g.d >= g.pl.length) g.step = 'play'; save(); render(); return; }
        if (k === 'wRight' && g) { g.guess = false; g.win = 'w'; g.step = 'end'; save(); render(); return; }
        if (k === 'wWrong' && g) { g.guess = false; checkWin(g); save(); render(); return; }
        if (k === 'setup') { st.g = null; save(); render(); }
        if (k === 'qrAll' && g) { g.step = 'deal'; g.all = true; save(); render(); }
        if (k === 'qrOne' && g) { g.all = false; save(); render(); }
        if (k === 'qrDone' && g) { g.all = false; g.step = 'play'; save(); render(); }
        if (k === 'reprint' && g) printSpy(g);
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'text') { st.text = e.target.value.slice(0, 20000); save(); const d = $('[data-act=deal]', b); if (d) { const n = pairs().length; d.textContent = `${T('spyStart')} (${n})`; d.disabled = !n; } } });
      b.addEventListener('change', e => {
        const r = e.target.dataset.role; if (!r || r === 'text') return;
        if (r === 'csv' && e.target.files[0]) { readTextFile(e.target.files[0]).then(t => { const R = csvRows(t).filter(x => x[0] && x[1]); if (R.length && /civil|imposteur|zivil|impost|word/i.test(R[0].join(' '))) R.shift(); st.text = R.map(x => `${x[0].trim()} ; ${x[1].trim()}`).join('\n'); st.listId = ''; save(); render(); }); return; }
        if (r === 'white') st.white = e.target.checked; else if (r === 'n') st.n = Math.max(3, Math.min(30, +e.target.value || 6)); else if (r === 'nImp') st.nImp = +e.target.value; else st[r] = e.target.value;
        save(); render();
      });
      render();
    }
  },

  /* ----- Quiz Jeopardy : catégories × points, équipes ----- */
  jeo: {
    glyph: '?$', w: 900, h: 560, big: true, sets: true, init: () => ({ text: '', teams: 2, step: 100, sc: [0, 0], done: {}, cur: null, rev: false, turn: 0 }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = false;
      const TC = ['blau', 'gelb', 'gruen', 'orange', 'pink', 'gris2'];
      const parse = () => { // blocs « Catégorie » + lignes « question ; réponse », ou lignes « catégorie ; question ; réponse »
        const cats = [], by = new Map(), add = (c, q, a) => { c = c.trim() || '?'; if (!by.has(c)) { by.set(c, { name: c, qs: [] }); cats.push(by.get(c)); } if (q.trim()) by.get(c).qs.push({ q: q.trim(), a: (a || '').trim() }); };
        String(st.text || '').replace(/\r/g, '').split(/\n\s*\n/).forEach(bl => { const L = bl.split('\n').map(x => x.trim()).filter(Boolean); let cur = null;
          L.forEach(l => { const f = l.split(/\s*[;\t]\s*/); if (f.length >= 3) add(f[0], f[1], f.slice(2).join(' ; ')); else if (f.length === 2) add(cur || '?', f[0], f[1]); else { cur = l; if (!by.has(l)) add(l, ''); } }); });
        return cats.filter(c => c.qs.length).slice(0, 6).map(c => ({ name: c.name, qs: c.qs.slice(0, 6) }));
      };
      const fix = () => { st.teams = Math.max(1, Math.min(6, +st.teams || 2)); st.sc = Array.from({ length: st.teams }, (_, i) => +(st.sc || [])[i] || 0); st.done = st.done || {}; };
      function render() {
        fix(); const C = parse(), rows = Math.max(0, ...C.map(c => c.qs.length)), pts = r => (r + 1) * (+st.step || 100);
        if (editing || !C.length) {
          b.innerHTML = `<div class="jeo-edit"><p class="lbl-s">${T('jeoHelp')}</p><textarea class="inp jeo-ta" data-role="text" placeholder="${T('jeoPh')}" spellcheck="false">${esc(st.text)}</textarea>
            <div class="row"><label class="btn btn--ghost btn--s">CSV<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden data-role="csv"></label><button class="btn btn--ghost btn--s" data-act="csvEx">${T('csvEx')}</button>
              <label class="field"><span>${T('scTeams')}</span><select class="inp" data-role="teams">${[1, 2, 3, 4, 5, 6].map(x => `<option ${x === st.teams ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
              <label class="field"><span>${T('jeoStep')}</span><select class="inp" data-role="step">${[1, 10, 100].map(x => `<option ${x === +st.step ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
              <span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="reset">${T('scZero')}</button><button class="btn" data-act="ok" ${C.length ? '' : 'disabled'}>${T('jeoPlay')} (${C.length} × ${rows})</button></div></div>`;
          return;
        }
        const teams = st.sc.map((v, i) => `<div class="jeo-team jc-${TC[i]} ${st.turn === i ? 'is-turn' : ''}"><button class="jeo-tn" data-turn="${i}" title="${T('jeoTurn')}">${T('team')} ${i + 1}</button><b>${v}</b><button class="jeo-adj" data-adj="${i}:-1" aria-label="−">−</button><button class="jeo-adj" data-adj="${i}:1" aria-label="+">+</button></div>`).join('');
        if (st.cur) {
          const [ci, qi] = st.cur, c = C[ci], x = c && c.qs[qi]; if (!x) { st.cur = null; render(); return; }
          b.innerHTML = `<div class="jeo-q"><div class="jeo-qh"><span>${esc(c.name)}</span><b>${pts(qi)}</b></div><div class="jeo-qt">${esc(x.q)}</div>
            ${st.rev ? `<div class="jeo-qa">${esc(x.a || '—')}</div><div class="jeo-win">${st.sc.map((_, i) => `<button class="btn jeo-give jc-${TC[i]}" data-give="${i}">${T('team')} ${i + 1} +${pts(qi)}</button>`).join('')}<button class="btn btn--ghost" data-give="-1">${T('jeoNobody')}</button></div>`
              : `<div class="jeo-win"><button class="btn btn--ghost btn--s" data-act="back">← ${T('jeoBack')}</button><button class="btn" data-act="rev">${T('jeoShow')}</button></div>`}
            <div class="jeo-teams">${teams}</div></div>`;
          return;
        }
        b.innerHTML = `<div class="jeo"><div class="jeo-grid" style="--cols:${C.length};--rows:${rows}">${C.map((c, ci) => `<div class="jeo-cat jc-${['blau', 'gelb', 'gruen', 'orange', 'pink', 'gris2'][ci]}">${esc(c.name)}</div>`).join('')}
          ${Array.from({ length: rows }, (_, r) => C.map((c, ci) => { const k = ci + '-' + r, d = st.done[k]; if (!c.qs[r]) return '<span></span>';
            return d === undefined ? `<button class="jeo-tile" data-q="${ci}:${r}">${pts(r)}</button>` : `<button class="jeo-tile is-done" data-q="${ci}:${r}" title="${T('jeoAgain')}">${d >= 0 ? `<span class="jeo-dot jc-${TC[d]}">${d + 1}</span>` : '·'}</button>`; }).join('')).join('')}</div>
          <div class="jeo-teams">${teams}</div></div>`;
      }
      ctx.onSets = () => { editing = !editing; render(); };
      b.addEventListener('click', e => {
        const t = e.target, q = t.closest('[data-q]'), gv = t.closest('[data-give]'), adj = t.closest('[data-adj]'), tu = t.closest('[data-turn]'), a = t.closest('[data-act]');
        if (q) { const [ci, r] = q.dataset.q.split(':').map(Number); const k = ci + '-' + r; if (st.done[k] !== undefined) { const d = st.done[k]; if (d >= 0) st.sc[d] -= (r + 1) * (+st.step || 100); delete st.done[k]; save(); render(); return; } st.cur = [ci, r]; st.rev = false; save(); render(); return; }
        if (gv && st.cur) { const i = +gv.dataset.give, [ci, r] = st.cur; if (i >= 0) { st.sc[i] += (r + 1) * (+st.step || 100); st.turn = i; } else st.turn = (st.turn + 1) % st.teams; st.done[ci + '-' + r] = i; st.cur = null; st.rev = false; save(); render(); return; }
        if (adj) { const [i, sg] = adj.dataset.adj.split(':').map(Number); st.sc[i] += sg * (+st.step || 100); save(); render(); return; }
        if (tu) { st.turn = +tu.dataset.turn; save(); render(); return; }
        if (!a) return; const k = a.dataset.act;
        if (k === 'rev') { st.rev = true; save(); render(); }
        if (k === 'back') { st.cur = null; save(); render(); }
        if (k === 'ok') { editing = false; render(); }
        if (k === 'reset') confirmBox(T('jeoResetQ'), () => { st.sc = st.sc.map(() => 0); st.done = {}; st.cur = null; st.turn = 0; save(); render(); });
        if (k === 'csvEx') { const csv = '﻿' + [[T('jeoCat'), T('veQuestion'), T('veAnswer')], ['Vocabulaire', 'Le contraire de « grand »', 'petit'], ['Vocabulaire', 'Un fruit jaune et long', 'la banane'], ['Grammaire', 'Le passé composé de « aller » (je)', 'je suis allé(e)'], ['Grammaire', 'Le pluriel de « un cheval »', 'des chevaux'], ['Culture', 'La capitale de la Suisse', 'Berne'], ['Culture', 'Combien de langues nationales en Suisse ?', '4']].map(r => r.join(';')).join('\r\n') + '\r\n'; const x = document.createElement('a'); x.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); x.download = 'jeopardy-exemple.csv'; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(x.href); x.remove(); }, 1000); }
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'text') { st.text = e.target.value.slice(0, 20000); save(); const C = parse(), ok = $('[data-act=ok]', b); if (ok) { ok.disabled = !C.length; ok.textContent = `${T('jeoPlay')} (${C.length} × ${Math.max(0, ...C.map(c => c.qs.length))})`; } } });
      b.addEventListener('change', e => { const r = e.target.dataset.role;
        if (r === 'csv' && e.target.files[0]) { readTextFile(e.target.files[0]).then(t => { const R = csvRows(t).filter(x => x[0] && x[1]); if (R.length && /cat|kateg|question|frage/i.test(R[0].join(' '))) R.shift(); st.text = R.map(x => x.map(y => String(y).trim()).join(' ; ')).join('\n'); save(); render(); }); }
        if (r === 'teams') { st.teams = +e.target.value; fix(); save(); render(); }
        if (r === 'step') { st.step = +e.target.value; save(); render(); } });
      render();
    }
  },

  /* ----- Devine le mot : Tabou, Time's Up (3 manches), Devine-tête (chaise chaude) ----- */
  guess: {
    glyph: '🙊', w: 720, h: 480, sets: true, init: () => ({ text: '', listId: '', mode: 'tabou', sec: 60, teams: 2, sc: [0, 0], g: null }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = false, tick = null;
      const TC = ['blau', 'gelb', 'gruen', 'orange', 'pink', 'gris2'];
      const cards = () => { const l = listById(st.listId); return (l ? listCards(l.text).map(c => ({ w: c.f, x: c.b ? c.b.split(/\s*[,/]\s*/).filter(Boolean) : [] }))
        : String(st.text || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const [w, ...r] = x.split(/\s*[;\t]\s*/); return { w, x: r.join(',').split(/\s*,\s*/).map(y => y.trim()).filter(Boolean) }; })).filter(c => c.w).slice(0, 300); };
      const ROUNDS = ['guR1', 'guR2', 'guR3'];
      const left = () => { const g = st.g; if (!g) return 0; return g.endAt ? Math.max(0, (g.endAt - Date.now()) / 1000) : g.left; };
      function newGame() { const C = cards(); st.sc = Array.from({ length: st.teams }, () => 0); st.g = { pile: shuffleCopy(C.map((_, i) => i)), all: C.length, round: 0, turn: 0, step: 'ready', endAt: null, left: st.sec, got: [], cur: null }; }
      function draw(g) { g.cur = g.pile.length ? g.pile.shift() : null; }
      function endTurn(g) { g.endAt = null; clearInterval(tick); tick = null; if (g.cur !== null) { g.pile.push(g.cur); g.cur = null; } g.step = 'sum'; }
      function nextTurn(g) {
        g.turn = (g.turn + 1) % st.teams; g.got = []; g.left = st.sec;
        if (!g.pile.length) { if (st.mode === 'timesup' && g.round < 2) { g.round++; g.pile = shuffleCopy(cards().map((_, i) => i)); g.step = 'round'; return; } g.step = 'end'; return; }
        g.step = 'ready';
      }
      function render() {
        clearInterval(tick); tick = null;
        const C = cards(), g = st.g, lists = S.lists || [];
        if (editing || !C.length || !g) {
          b.innerHTML = `<div class="gu-edit"><div class="seg-s" role="group" aria-label="${T('guMode')}">${['tabou', 'timesup', 'heads'].map(k => `<button data-mode="${k}" aria-pressed="${st.mode === k}" title="${T('guModeH_' + k)}">${T('guMode_' + k)}</button>`).join('')}</div>
            <p class="lbl-s">${T('guModeH_' + st.mode)}</p>
            <div class="row"><select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
            ${listById(st.listId) ? `<p class="lbl-s">${T('guListHint')}</p>` : `<textarea class="inp gu-ta" data-role="text" placeholder="${T(st.mode === 'tabou' ? 'guPhTabou' : 'guPh')}" spellcheck="false">${esc(st.text)}</textarea>`}
            <div class="row"><label class="field"><span>${T('scTeams')}</span><select class="inp" data-role="teams">${[1, 2, 3, 4].map(x => `<option ${x === st.teams ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
              <label class="field"><span>${T('guSec')}</span><select class="inp" data-role="sec">${[30, 45, 60, 90, 120].map(x => `<option ${x === +st.sec ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
              <span style="flex:1"></span><button class="btn" data-act="new" ${C.length ? '' : 'disabled'}>${T('guNew')} (${C.length})</button></div></div>`;
          return;
        }
        const team = i => `<span class="gu-chip jc-${TC[i]}">${T('team')} ${i + 1}</span>`;
        const scores = `<div class="jeo-teams">${st.sc.map((v, i) => `<div class="jeo-team jc-${TC[i]} ${g.turn === i && g.step !== 'end' ? 'is-turn' : ''}"><span class="jeo-tn">${T('team')} ${i + 1}</span><b>${v}</b></div>`).join('')}</div>`;
        const roundLbl = st.mode === 'timesup' ? `<span class="gu-round">${T('guRound')} ${g.round + 1} / 3 · ${T(ROUNDS[g.round])}</span>` : '';
        if (g.step === 'ready' || g.step === 'round') {
          b.innerHTML = `<div class="gu-mid">${g.step === 'round' ? `<b class="gu-big">${T('guRound')} ${g.round + 1}</b><p>${T(ROUNDS[g.round] + 'H')}</p>` : roundLbl}
            <p class="gu-who">${team(g.turn)} ${T('guReady')}</p><p class="lbl-s">${T('guHot_' + st.mode)}</p><span class="lbl-s">${g.pile.length} ${T('guLeft')}</span>
            <button class="btn gu-go" data-act="go">▶ ${T('guGo')} (${fmtMS(st.sec)})</button>${scores}<div class="ctl"><span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="stop">${T('guStop')}</button></div></div>`;
          return;
        }
        if (g.step === 'play') {
          const c = C[g.cur]; if (!c) { endTurn(g); save(); render(); return; }
          b.innerHTML = `<div class="gu-play ${st.mode === 'heads' ? 'is-heads' : ''}"><div class="gu-top">${team(g.turn)}${roundLbl}<span style="flex:1"></span><b class="gu-time">${fmtMS(Math.ceil(left()))}</b></div>
            <div class="gu-card"><b class="gu-word">${esc(c.w)}</b>${st.mode === 'tabou' && c.x.length ? `<ul class="gu-x">${c.x.slice(0, 6).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
            <div class="gu-btns"><button class="btn gu-ok" data-act="ok">✓ ${T('guOk')}</button><button class="btn btn--ghost" data-act="pass">⟳ ${T('guPass')}</button>${st.mode === 'tabou' ? `<button class="btn gu-ko" data-act="taboo">✗ ${T('guTaboo')}</button>` : ''}<button class="btn btn--ghost btn--s" data-act="pause" title="${T('pause')}">${g.endAt ? '❚❚' : '▶'}</button></div></div>`;
          if (g.endAt) tick = setInterval(() => { const L = left(), el = $('.gu-time', b); if (el) { el.textContent = fmtMS(Math.ceil(L)); el.classList.toggle('is-low', L <= 10); } if (L <= 0) { beep(2); endTurn(st.g); save(); render(); } }, 250);
          return;
        }
        if (g.step === 'sum') {
          b.innerHTML = `<div class="gu-mid"><b class="gu-big">${team(g.turn)} +${g.got.length}</b><div class="gu-got">${g.got.map(i => `<span>${esc((C[i] || {}).w || '')}</span>`).join('') || `<span class="lbl-s">—</span>`}</div>${scores}
            <button class="btn" data-act="next">${T('guNext')} →</button></div>`;
          return;
        }
        const best = Math.max(...st.sc), win = st.sc.map((v, i) => v === best ? i : -1).filter(i => i >= 0);
        b.innerHTML = `<div class="gu-mid"><b class="gu-big">🏆 ${win.map(team).join(' ')}</b>${scores}<div class="ctl"><button class="btn" data-act="new">${T('guAgain')}</button><button class="btn btn--ghost btn--s" data-act="stop">${T('guStop')}</button></div></div>`;
      }
      ctx.onSets = () => { editing = !editing; render(); };
      b.addEventListener('click', e => {
        const m = e.target.closest('[data-mode]'); if (m) { st.mode = m.dataset.mode; save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act, g = st.g;
        if (k === 'new') { newGame(); editing = false; save(); render(); return; }
        if (k === 'stop') { st.g = null; save(); render(); return; }
        if (!g) return;
        if (k === 'go') { g.step = 'play'; g.left = st.sec; g.endAt = Date.now() + st.sec * 1000; g.got = []; draw(g); save(); render(); return; }
        if (k === 'ok') { st.sc[g.turn] = (st.sc[g.turn] || 0) + 1; g.got.push(g.cur); g.cur = null; draw(g); if (g.cur === null) endTurn(g); save(); render(); return; }
        if (k === 'pass') { if (g.pile.length) { g.pile.push(g.cur); draw(g); } save(); render(); return; }
        if (k === 'taboo') { g.cur = null; draw(g); if (g.cur === null) endTurn(g); save(); render(); return; }
        if (k === 'pause') { if (g.endAt) { g.left = left(); g.endAt = null; } else g.endAt = Date.now() + g.left * 1000; save(); render(); return; }
        if (k === 'next') { nextTurn(g); save(); render(); }
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'text') { st.text = e.target.value.slice(0, 20000); save(); const n = cards().length, bt = $('[data-act=new]', b); if (bt) { bt.disabled = !n; bt.textContent = `${T('guNew')} (${n})`; } } });
      b.addEventListener('change', e => { const r = e.target.dataset.role; if (!r || r === 'text') return; st[r] = r === 'listId' ? e.target.value : +e.target.value; if (r === 'teams') st.sc = Array.from({ length: st.teams }, (_, i) => st.sc[i] || 0); save(); render(); });
      render();
      return () => clearInterval(tick);
    }
  },

  /* ----- Bingo : cartes par QR code ou imprimées, le prof tire les mots (ou leurs définitions) ----- */
  bingo: {
    glyph: '▦★', w: 760, h: 480, sets: true, init: () => ({ text: '', listId: '', title: '', call: 'word', size: 4, n: 24, seed: '', drawn: [], cur: null, view: 'call' }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = false, check = '';
      const items = () => { const l = listById(st.listId), seen = new Set(); return (l ? listCards(l.text).map(c => ({ w: c.f, d: c.b || '' }))
        : String(st.text || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const [w, ...r] = x.split(/\s*[;\t]\s*/); return { w: (w || '').trim(), d: r.join(' ; ').trim() }; }))
        .filter(x => x.w && !seen.has(x.w.toLowerCase()) && seen.add(x.w.toLowerCase())).slice(0, 200); };
      const need = () => st.size * st.size - (st.size % 2 ? 1 : 0);
      const rng = k => { let a = 0; for (const ch of st.seed + ':' + k) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) >>> 0); return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
      function card(k) { // carte n° k : toujours la même pour une partie (graine)
        const I = items(), r = rng(k), idx = I.map((_, i) => i);
        for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        const pick = idx.slice(0, need()).map(i => I[i].w); if (st.size % 2) pick.splice(Math.floor(pick.length / 2), 0, '★'); return pick;
      }
      const secret = k => secretURL({ t: 'b', w: card(k), c: k, title: st.title || T('w_bingo'), id: st.seed + '-' + k, l: S.lang });
      function render() {
        const I = items(), ok = I.length >= need();
        if (editing || !st.seed || !ok) {
          const lists = S.lists || [];
          b.innerHTML = `<div class="gu-edit"><p class="lbl-s">${T('bgHelp')}</p>
            <div class="row"><input class="inp" data-role="title" value="${esc(st.title)}" placeholder="${T('bgTitle')}" maxlength="60" style="flex:1"><select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
            ${listById(st.listId) ? '' : `<textarea class="inp gu-ta" data-role="text" placeholder="${T('bgPh')}" spellcheck="false">${esc(st.text)}</textarea>`}
            <div class="row"><label class="field"><span>${T('bgSize')}</span><select class="inp" data-role="size">${[3, 4, 5].map(x => `<option value="${x}" ${x === st.size ? 'selected' : ''}>${x} × ${x}</option>`).join('')}</select></label>
              <label class="field"><span>${T('bgCall')}</span><select class="inp" data-role="call"><option value="word" ${st.call === 'word' ? 'selected' : ''}>${T('bgCallWord')}</option><option value="def" ${st.call === 'def' ? 'selected' : ''}>${T('bgCallDef')}</option></select></label>
              <label class="field"><span>${T('bgCards')}</span><input class="inp" type="number" min="1" max="40" value="${st.n}" data-role="n" style="width:4.5em"></label>
              <span style="flex:1"></span><span class="lbl-s">${I.length} / ${need()}+</span><button class="btn" data-act="new" ${ok ? '' : 'disabled'}>${T('bgNew')}</button></div></div>`;
          return;
        }
        const tabs = `<div class="seg-s" role="group">${['call', 'qr', 'check'].map(k => `<button data-view="${k}" aria-pressed="${st.view === k}">${T('bgV_' + k)}</button>`).join('')}</div>`;
        if (st.view === 'qr') {
          b.innerHTML = `<div class="spy-qrs"><div class="ctl">${tabs}<span style="flex:1"></span><button class="btn btn--ghost btn--s" data-act="print">${T('bgPrint')}</button></div><div class="spy-qgrid">${Array.from({ length: st.n }, (_, i) => `<figure><div class="spy-qr" data-qr="${i + 1}"></div><figcaption>${T('bgCard')} ${i + 1}</figcaption></figure>`).join('')}</div><p class="lbl-s">${T('bgQrHint')}</p></div>`;
          b.querySelectorAll('[data-qr]').forEach(x => qrSVG(secret(+x.dataset.qr)).then(v => { x.innerHTML = v; }).catch(() => { x.textContent = T('qrFail'); }));
          return;
        }
        if (st.view === 'check') {
          const k = Math.max(0, Math.min(st.n, +check || 0)), c = k ? card(k) : null, D = new Set(st.drawn.map(i => (I[i] || {}).w));
          b.innerHTML = `<div class="bg-check"><div class="ctl">${tabs}<span style="flex:1"></span><label class="field"><span>${T('bgCard')}</span><input class="inp" type="number" min="1" max="${st.n}" value="${k || ''}" data-role="check" style="width:4.5em"></label></div>
            ${c ? `<div class="bg-grid" style="--n:${st.size}">${c.map(w => `<span class="${w === '★' || D.has(w) ? 'is-on' : ''}">${esc(w)}</span>`).join('')}</div>` : `<p class="lbl-s">${T('bgCheckHint')}</p>`}</div>`;
          return;
        }
        const cur = st.cur !== null && I[st.cur], left = I.length - st.drawn.length;
        b.innerHTML = `<div class="bg-call"><div class="ctl">${tabs}<span style="flex:1"></span><span class="lbl-s">${st.drawn.length} / ${I.length}</span></div>
          <div class="gu-card bg-cur">${cur ? `<b class="gu-word">${esc(st.call === 'def' && cur.d ? cur.d : cur.w)}</b>${st.call === 'def' && cur.d && st.rev ? `<span class="bg-ans">${esc(cur.w)}</span>` : ''}` : `<span class="lbl-s">${T('bgStart')}</span>`}</div>
          <div class="gu-btns">${st.call === 'def' && cur && cur.d ? `<button class="btn btn--ghost" data-act="rev">${st.rev ? T('bgHide') : T('bgShowWord')}</button>` : ''}<button class="btn" data-act="draw" ${left ? '' : 'disabled'}>${T('bgDraw')}</button></div>
          <div class="bg-hist">${st.drawn.slice().reverse().map(i => `<span>${esc((I[i] || {}).w || '')}</span>`).join('')}</div></div>`;
      }
      ctx.onSets = () => { editing = !editing; render(); };
      b.addEventListener('click', e => {
        const v = e.target.closest('[data-view]'); if (v) { st.view = v.dataset.view; save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act, I = items();
        if (k === 'new') { st.seed = uid().slice(0, 6); st.drawn = []; st.cur = null; st.rev = false; st.view = 'qr'; editing = false; save(); render(); }
        if (k === 'draw') { const free = I.map((_, i) => i).filter(i => !st.drawn.includes(i)); if (!free.length) return; st.cur = free[Math.floor(Math.random() * free.length)]; st.drawn.push(st.cur); st.rev = false; save(); render(); }
        if (k === 'rev') { st.rev = !st.rev; save(); render(); }
        if (k === 'print') printCards(`<div class="pc">${Array.from({ length: st.n }, (_, i) => `<div><span class="n">${esc(st.title || T('w_bingo'))} · ${T('bgCard')} ${i + 1}</span><table class="bg"><tbody>${(c => Array.from({ length: st.size }, (_, r) => `<tr>${c.slice(r * st.size, r * st.size + st.size).map(w => `<td>${esc(w)}</td>`).join('')}</tr>`).join(''))(card(i + 1))}</tbody></table></div>`).join('')}</div>`, st.title || T('w_bingo'),
          `.pc{grid-template-columns:repeat(2,1fr)}.pc>div{min-height:auto;padding:4mm}table.bg{border-collapse:collapse;width:100%;table-layout:fixed}table.bg td{border:1.5px solid #000;height:${st.size > 4 ? 13 : 16}mm;text-align:center;font-size:${st.size > 4 ? 8.5 : 10}pt;padding:1mm;overflow-wrap:anywhere}`);
      });
      b.addEventListener('input', e => { const r = e.target.dataset.role;
        if (r === 'text') { st.text = e.target.value.slice(0, 20000); save(); const bt = $('[data-act=new]', b), n = items().length; if (bt) bt.disabled = n < need(); const c = bt && bt.previousElementSibling; if (c) c.textContent = `${n} / ${need()}+`; }
        if (r === 'title') { st.title = e.target.value.slice(0, 60); save(); }
        if (r === 'check') { check = e.target.value; render(); const f = $('[data-role=check]', b); if (f) { f.focus(); const L = f.value.length; try { f.setSelectionRange(L, L); } catch (err) { } } } });
      b.addEventListener('change', e => { const r = e.target.dataset.role; if (!r || r === 'text' || r === 'title' || r === 'check') return;
        if (r === 'listId' || r === 'call') st[r] = e.target.value; else if (r === 'n') st.n = Math.max(1, Math.min(40, +e.target.value || 24)); else st[r] = +e.target.value; save(); render(); });
      render();
    }
  },

  /* ----- Noms de code : 5 × 5 mots, deux équipes, clé des chefs par QR code ou papier ----- */
  codes: {
    glyph: '▦?', w: 820, h: 560, big: true, sets: true, init: () => ({ text: '', listId: '', g: null }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = false, keyOn = false;
      const words = () => { const l = listById(st.listId), seen = new Set(); return (l ? listCards(l.text).map(c => c.f) : String(st.text || '').split(/[\n;,]+/)).map(x => String(x).trim()).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 400); };
      const TEAM = { r: 'orange', b: 'blau' };
      function newGame() {
        const W = shuffleCopy(words()).slice(0, 25), f = Math.random() < .5 ? 'r' : 'b', o = f === 'r' ? 'b' : 'r';
        const k = shuffleCopy([...Array(9).fill(f), ...Array(8).fill(o), ...Array(7).fill('n'), 'x']).join('');
        st.g = { w: W, k, f, open: [], turn: f, win: null };
      }
      const left = (g, c) => [...g.k].filter((x, i) => x === c && !g.open.includes(i)).length;
      const keyURL = g => secretURL({ t: 'k', g: g.k, w: g.w, f: g.f, l: S.lang });
      const tname = c => `<span class="gu-chip jc-${TEAM[c]}">${T('cn_' + c)}</span>`;
      function render() {
        const W = words(), g = st.g;
        if (editing || !g) {
          const lists = S.lists || [];
          b.innerHTML = `<div class="gu-edit"><p class="lbl-s">${T('cnHelp')}</p><div class="row"><select class="inp" data-role="listId" aria-label="${T('myLists')}"><option value="">${T('listHere')}</option>${lists.map(l => `<option value="${l.id}" ${l.id === st.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
            ${listById(st.listId) ? '' : `<textarea class="inp gu-ta" data-role="text" placeholder="${T('cnPh')}" spellcheck="false">${esc(st.text)}</textarea>`}
            <div class="row"><span class="lbl-s">${W.length} / 25+</span><span style="flex:1"></span><button class="btn" data-act="new" ${W.length >= 25 ? '' : 'disabled'}>${T('cnNew')}</button></div></div>`;
          return;
        }
        if (keyOn) {
          b.innerHTML = `<div class="gu-mid"><b>${T('cnKey')}</b><div class="spy-qr is-big" data-qr="1"></div><p class="lbl-s">${T('cnKeyHint')}</p><div class="ctl"><button class="btn btn--ghost btn--s" data-act="print">${T('cnPrint')}</button><button class="btn" data-act="keyOff">${T('cnKeyDone')} →</button></div></div>`;
          qrSVG(keyURL(g)).then(v => { const x = $('[data-qr]', b); if (x) x.innerHTML = v; }).catch(() => { const x = $('[data-qr]', b); if (x) x.textContent = T('qrFail'); });
          return;
        }
        b.innerHTML = `<div class="cn"><div class="cn-top">${g.win ? `<b class="cn-win">🏆 ${tname(g.win)}</b>` : `<span>${T('cnTurn')} ${tname(g.turn)}</span><button class="btn btn--ghost btn--s" data-act="pass">${T('cnEnd')}</button>`}
            <span style="flex:1"></span><span class="cn-left jc-orange">${left(g, 'r')}</span><span class="cn-left jc-blau">${left(g, 'b')}</span><button class="btn btn--ghost btn--s" data-act="key">${T('cnKeyBtn')}</button></div>
          <div class="cn-grid">${g.w.map((w, i) => { const o = g.open.includes(i) || !!g.win, c = g.k[i]; return `<button class="cn-c ${o ? 'is-open k-' + c : ''} ${g.open.includes(i) ? 'is-picked' : ''}" data-c="${i}" ${o ? 'disabled' : ''}>${esc(w)}</button>`; }).join('')}</div></div>`;
      }
      ctx.onSets = () => { editing = !editing; keyOn = false; render(); };
      b.addEventListener('click', e => {
        const c = e.target.closest('[data-c]'), g = st.g;
        if (c && g && !g.win) { const i = +c.dataset.c, k = g.k[i], o = g.turn === 'r' ? 'b' : 'r'; g.open.push(i);
          if (k === 'x') g.win = o; else if (!left(g, 'r')) g.win = 'r'; else if (!left(g, 'b')) g.win = 'b'; else if (k !== g.turn) g.turn = o;
          if (g.win) beep(1); save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return; const k = a.dataset.act;
        if (k === 'new') { newGame(); editing = false; keyOn = true; save(); render(); }
        if (k === 'pass' && g) { g.turn = g.turn === 'r' ? 'b' : 'r'; save(); render(); }
        if (k === 'key') { keyOn = true; render(); }
        if (k === 'keyOff') { keyOn = false; render(); }
        if (k === 'print' && g) printCards(`<div class="cnk"><p>${T('cnFirst')} : <b>${T('cn_' + g.f)}</b></p><table>${Array.from({ length: 5 }, (_, r) => `<tr>${g.w.slice(r * 5, r * 5 + 5).map((w, j) => `<td class="k-${g.k[r * 5 + j]}">${esc(w)}</td>`).join('')}</tr>`).join('')}</table></div>`.repeat(2), T('cnKey'),
          `.cnk{margin-bottom:12mm;break-inside:avoid}.cnk table{border-collapse:separate;border-spacing:2mm;width:100%;table-layout:fixed}.cnk td{height:16mm;text-align:center;font-weight:700;font-size:10pt;border-radius:2mm;border:1px solid #999;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}.k-r{background:#F07D00}.k-b{background:#29B8D8}.k-n{background:#F1E6CC}.k-x{background:#000;color:#fff}`);
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'text') { st.text = e.target.value.slice(0, 20000); save(); const n = words().length, bt = $('[data-act=new]', b); if (bt) { bt.disabled = n < 25; const l = bt.parentElement.querySelector('.lbl-s'); if (l) l.textContent = `${n} / 25+`; } } });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'listId') { st.listId = e.target.value; save(); render(); } });
      render();
    }
  },

  /* ----- Kanban : À faire / En cours / Fait ----- */
  kanban: {
    icon: 'check-square', w: 760, h: 420, big: true, sets: true, init: () => ({ cols: null }),
    mount(b, wd) {
      const st = wd.state;
      if (!Array.isArray(st.cols) || !st.cols.length) st.cols = [{ t: T('kbTodo'), it: [] }, { t: T('kbDoing'), it: [] }, { t: T('kbDone'), it: [] }];
      const KC = ['orange', 'blau', 'gruen', 'pink', 'gelb', 'gris1'];
      let drag = null;
      function render(focusCol) {
        b.innerHTML = `<div class="kb" style="--n:${st.cols.length}">${st.cols.map((c, ci) => `<section class="kb-col kb-${KC[ci % KC.length]}" data-kc="${ci}">
            <header class="kb-h"><input class="kb-t" data-role="ct" data-ci="${ci}" value="${esc(c.t)}" aria-label="${T('kbColumn')} ${ci + 1}"><span class="kb-n">${c.it.length}</span>${st.cols.length > 1 ? `<button class="w-x w-set" data-kdelc="${ci}" aria-label="${T('delete')}">×</button>` : ''}</header>
            <div class="kb-list" data-kl="${ci}">${c.it.map((it, ii) => `<div class="kb-card" draggable="true" data-kk="${ci}:${ii}"><span class="kb-tx" data-kedit="${ci}:${ii}">${esc(it.t)}</span>
              <span class="kb-mv">${ci > 0 ? `<button class="tb" data-kmv="${ci}:${ii}:-1" aria-label="←">‹</button>` : ''}${ci < st.cols.length - 1 ? `<button class="tb" data-kmv="${ci}:${ii}:1" aria-label="→">›</button>` : ''}<button class="tb" data-kdel="${ci}:${ii}" aria-label="${T('delete')}">×</button></span></div>`).join('')}</div>
            <form class="kb-add" data-ka="${ci}"><input class="inp" maxlength="160" placeholder="+ ${T('kbAdd')}" aria-label="${T('kbAdd')}"></form></section>`).join('')}</div>
          <div class="ctl w-set"><button class="btn btn--s btn--ghost" data-act="addCol" ${st.cols.length >= 6 ? 'disabled' : ''}>+ ${T('kbColumn')}</button><span style="flex:1"></span><button class="btn btn--s btn--ghost" data-act="clearDone">${T('kbClearLast')}</button></div>`;
        if (focusCol !== undefined) { const f = b.querySelector(`[data-ka="${focusCol}"] input`); if (f) f.focus(); }
      }
      const at = k => k.split(':').map(Number);
      b.addEventListener('submit', e => { const f = e.target.closest('[data-ka]'); if (!f) return; e.preventDefault(); const v = f.querySelector('input').value.trim(); if (!v) return; const ci = +f.dataset.ka; st.cols[ci].it.push({ t: v.slice(0, 160) }); save(); render(ci); });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'ct') { st.cols[+e.target.dataset.ci].t = e.target.value.slice(0, 40); save(); } });
      b.addEventListener('click', e => {
        const mv = e.target.closest('[data-kmv]'); if (mv) { const [ci, ii, d] = at(mv.dataset.kmv), x = st.cols[ci].it.splice(ii, 1)[0]; st.cols[ci + d].it.push(x); save(); render(); return; }
        const dl = e.target.closest('[data-kdel]'); if (dl) { const [ci, ii] = at(dl.dataset.kdel); st.cols[ci].it.splice(ii, 1); save(); render(); return; }
        const dc = e.target.closest('[data-kdelc]'); if (dc) { const ci = +dc.dataset.kdelc; if (st.cols[ci].it.length && !confirmSoft(dc)) return; st.cols.splice(ci, 1); save(); render(); return; }
        const ed = e.target.closest('[data-kedit]'); if (ed && !ed.isContentEditable) { ed.contentEditable = 'true'; ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(r);
          const done = () => { ed.contentEditable = 'false'; const [ci, ii] = at(ed.dataset.kedit), v = ed.textContent.trim().slice(0, 160); if (v) st.cols[ci].it[ii].t = v; else st.cols[ci].it.splice(ii, 1); save(); render(); };
          ed.addEventListener('blur', done, { once: true }); ed.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ed.blur(); } if (ev.key === 'Escape') { ed.textContent = st.cols[at(ed.dataset.kedit)[0]].it[at(ed.dataset.kedit)[1]].t; ed.blur(); } }); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'addCol' && st.cols.length < 6) { st.cols.push({ t: `${T('kbColumn')} ${st.cols.length + 1}`, it: [] }); save(); render(); }
        if (a.dataset.act === 'clearDone') { st.cols[st.cols.length - 1].it = []; save(); render(); }
      });
      // glisser une carte vers une autre colonne (ou une autre place)
      b.addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('[data-kk]'); if (!c || e.target.closest('[contenteditable=true]')) return; drag = at(c.dataset.kk); e.dataTransfer.setData('text/plain', 'kb'); e.dataTransfer.effectAllowed = 'move'; c.classList.add('is-drag'); });
      b.addEventListener('dragend', () => { drag = null; b.querySelectorAll('.is-drag, .is-over').forEach(x => x.classList.remove('is-drag', 'is-over')); });
      b.addEventListener('dragover', e => { const col = drag && e.target.closest && e.target.closest('[data-kc]'); if (!col) return; e.preventDefault(); b.querySelectorAll('.kb-col.is-over').forEach(x => x !== col && x.classList.remove('is-over')); col.classList.add('is-over'); });
      b.addEventListener('drop', e => {
        const col = drag && e.target.closest && e.target.closest('[data-kc]'); if (!col) return; e.preventDefault();
        const [ci, ii] = drag, to = +col.dataset.kc, card = e.target.closest('[data-kk]'); let pos = st.cols[to].it.length;
        if (card) { const [, ti] = at(card.dataset.kk), r = card.getBoundingClientRect(); pos = ti + (e.clientY > r.top + r.height / 2 ? 1 : 0); }
        const x = st.cols[ci].it.splice(ii, 1)[0]; if (to === ci && pos > ii) pos--; st.cols[to].it.splice(pos, 0, x); drag = null; save(); render();
      });
      const confirmSoft = btn => { if (btn.dataset.sure) return true; btn.dataset.sure = '1'; btn.textContent = '?'; setTimeout(() => { delete btn.dataset.sure; btn.textContent = '×'; }, 2500); return false; };
      render();
    }
  },

  /* ----- QR code : un lien à ouvrir sur le téléphone ----- */
  qr: {
    glyph: '▦', w: 360, h: 400, sets: true, init: () => ({ url: '', label: '' }),
    mount(b, wd, ctx) {
      const st = wd.state; let editing = !st.url;
      const okUrl = u => /^https?:\/\/[^\s<>"]{3,}$/i.test(u);
      function render() {
        if (editing || !okUrl(st.url)) {
          const here = location.origin + location.pathname.replace(/index\.html$/, '');
          b.innerHTML = `<div class="panel-sub qr-edit"><label class="field"><span>${T('qrUrl')}</span><input class="inp" data-role="url" value="${esc(st.url)}" placeholder="https://…"></label>
            <label class="field"><span>${T('qrLabel')}</span><input class="inp" data-role="lbl" value="${esc(st.label)}" maxlength="60"></label>
            <div class="row"><button class="btn btn--s btn--ghost" data-act="student">${T('qrStudent')}</button><span style="flex:1"></span><button class="btn" data-act="ok">OK</button></div>
            <p class="lbl-s">${T('qrHint')}</p></div>`;
          $('[data-act=student]', b).dataset.u = here + 'eleve/';
          return;
        }
        b.innerHTML = `<div class="qr-box"><div class="qr-img" role="img" aria-label="QR : ${esc(st.url)}"></div>${st.label ? `<b class="qr-lbl">${esc(st.label)}</b>` : ''}<a class="qr-url" href="${esc(st.url)}" target="_blank" rel="noopener">${esc(st.url.replace(/^https?:\/\//, ''))}</a></div>`;
        loadVendor('qrcode.js', 'qrcode').then(QR => {
          const box = $('.qr-img', b); if (!box) return; const q = QR(0, 'M'); q.addData(unescape(encodeURIComponent(st.url))); q.make();
          const n = q.getModuleCount(), m = 2; let d = '';
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
          box.innerHTML = `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
        }).catch(() => { const box = $('.qr-img', b); if (box) box.textContent = T('qrFail'); });
      }
      ctx.onSets = () => { editing = !editing || !okUrl(st.url); render(); };
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'student') { const f = $('[data-role=url]', b); f.value = a.dataset.u; f.focus(); }
        if (a.dataset.act === 'ok') { const u = $('[data-role=url]', b).value.trim(), l = $('[data-role=lbl]', b).value.trim(); if (!okUrl(u)) { $('[data-role=url]', b).classList.add('is-bad'); return; } st.url = u.slice(0, 600); st.label = l.slice(0, 60); editing = false; save(); render(); }
      });
      b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.qr-edit input')) { e.preventDefault(); const ok = $('[data-act=ok]', b); if (ok) ok.click(); } });
      render();
    }
  },

  /* ----- Ticket de sortie : où j'en suis + ce que je retiens ----- */
  exit: {
    icon: 'like-1', w: 520, h: 360, sets: true, init: () => ({ counts: [0, 0, 0], hide: true, prompts: '' }),
    mount(b, wd) {
      const st = wd.state; if (!Array.isArray(st.counts) || st.counts.length !== 3) st.counts = [0, 0, 0];
      let reveal = !st.hide;
      const OPTS = [['happy-face', 'exGot', 'gruen'], ['help-question-1', 'exAlmost', 'gelb'], ['sad-face', 'exAgain', 'pink']];
      const prompts = () => (st.prompts || T('exPrompts')).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 4);
      function render() {
        const tot = st.counts.reduce((a, c) => a + c, 0);
        b.innerHTML = `<div class="ex2"><div class="ex2-opts">${OPTS.map(([ic, k, c], i) => `<button class="ex2-o ex2-${c}" data-v="${i}"><span class="ex2-ic">${ICON(ic)}</span><span class="ex2-l">${T(k)}</span>${reveal ? `<b class="ex2-n">${st.counts[i]}</b><span class="ex2-bar"><i style="width:${tot ? Math.round(st.counts[i] / tot * 100) : 0}%"></i></span>` : ''}</button>`).join('')}</div>
          <ul class="ex2-p">${prompts().map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
          <div class="ctl"><span class="lbl-s">${tot} ${T('exVotes')}</span><span style="flex:1"></span><button class="btn btn--s btn--ghost" data-act="reveal">${reveal ? T('exHide') : T('exShow')}</button>
            <button class="btn btn--s btn--ghost w-set" data-act="zero">${T('scZero')}</button></div>
          <div class="w-set ex2-set"><label class="field"><span>${T('exPromptsLbl')}</span><textarea class="inp" data-role="pr" rows="3">${esc(st.prompts || T('exPrompts'))}</textarea></label></div>`;
      }
      b.addEventListener('click', e => {
        const v = e.target.closest('[data-v]'); if (v) { st.counts[+v.dataset.v]++; save(); render(); const n = b.querySelector(`[data-v="${v.dataset.v}"]`); if (n) n.classList.add('is-bump'); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'reveal') { reveal = !reveal; render(); }
        if (a.dataset.act === 'zero') { st.counts = [0, 0, 0]; reveal = false; save(); render(); }
      });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'pr') { st.prompts = e.target.value.slice(0, 400); save(); } });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'pr') render(); });
      render();
    }
  },

  /* ----- Webcam / visualiseur : l'image reste sur l'ordinateur ----- */
  cam: {
    icon: 'camera-video', w: 560, h: 420, big: true, sets: true, init: () => ({ mirror: false, dev: '' }),
    mount(b, wd) {
      const st = wd.state; let stream = null, frozen = false, devs = [];
      b.innerHTML = `<div class="cam-box"><video playsinline muted></video><canvas class="cam-still" hidden></canvas>
          <div class="cam-off"><button class="btn" data-act="on">${T('camOn')}</button><p class="lbl-s">${T('camHint')}</p></div></div>
        <div class="ctl"><button class="btn btn--s btn--ghost" data-act="freeze" disabled>${T('camFreeze')}</button>
          <span class="w-set w-set--in"><button class="btn btn--s btn--ghost" data-act="mirror" aria-pressed="${!!st.mirror}">${T('camMirror')}</button><select class="inp" data-role="dev" aria-label="${T('camDevice')}" hidden></select>
          <button class="btn btn--s btn--ghost" data-act="off" disabled>${T('camOff')}</button></span></div>`;
      const v = $('video', b), still = $('.cam-still', b), off = $('.cam-off', b), fz = $('[data-act=freeze]', b), sel = $('[data-role=dev]', b);
      const mir = () => { v.classList.toggle('is-mirror', !!st.mirror); still.classList.toggle('is-mirror', !!st.mirror); };
      function stop() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; v.srcObject = null; frozen = false; still.hidden = true; off.hidden = false; fz.disabled = true; $('[data-act=off]', b).disabled = true; fz.textContent = T('camFreeze'); }
      async function start() {
        stop(); off.hidden = true;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: st.dev ? { deviceId: { exact: st.dev }, width: { ideal: 1920 } } : { width: { ideal: 1920 } }, audio: false });
          v.srcObject = stream; await v.play().catch(() => {}); fz.disabled = false; $('[data-act=off]', b).disabled = false;
          devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
          sel.hidden = devs.length < 2; const curId = (stream.getVideoTracks()[0].getSettings() || {}).deviceId;
          sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === curId ? 'selected' : ''}>${esc(d.label || T('camDevice') + ' ' + (i + 1))}</option>`).join('');
        } catch (e) { stream = null; off.hidden = false; $('.lbl-s', off).textContent = T('camErr'); }
      }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'on') start();
        if (a.dataset.act === 'off') stop();
        if (a.dataset.act === 'mirror') { st.mirror = !st.mirror; a.setAttribute('aria-pressed', st.mirror); save(); mir(); }
        if (a.dataset.act === 'freeze' && stream) {
          frozen = !frozen;
          if (frozen) { still.width = v.videoWidth || 1280; still.height = v.videoHeight || 720; still.getContext('2d').drawImage(v, 0, 0, still.width, still.height); still.hidden = false; }
          else still.hidden = true;
          a.textContent = frozen ? T('camLive') : T('camFreeze'); a.setAttribute('aria-pressed', frozen);
        }
      });
      b.addEventListener('change', e => { if (e.target.dataset.role === 'dev') { st.dev = e.target.value; save(); start(); } });
      mir();
      return () => stop();
    }
  },

  /* ----- Sticker (icône Didac posée sur la page) ----- */
  sticker: {
    icon: 'star-1', w: 180, h: 200, cls: 'w--sticker', init: () => ({ icon: '', label: '' }),
    mount(b, wd) {
      const st = wd.state;
      function render() {
        if (!st.icon) { b.innerHTML = `<div class="big"><button class="btn btn--s" data-act="pick">${T('chooseIcon')}</button></div>`; return; }
        b.innerHTML = `<button class="stk" data-act="pick" title="${T('changeIcon')}">${ICON(st.icon)}</button>
          <input class="stk-lbl" data-role="lbl" value="${esc(st.label)}" placeholder="${T('stickerLabel')}" aria-label="${T('stickerLabel')}">`;
      }
      b.addEventListener('click', e => { if (e.target.closest('[data-act=pick]')) iconPicker(st.icon, ic => { st.icon = ic; save(); render(); }); });
      b.addEventListener('input', e => { if (e.target.dataset.role === 'lbl') { st.label = e.target.value; save(); } });
      render();
      if (!st.icon) setTimeout(() => iconPicker('', ic => { st.icon = ic; save(); render(); }), 50);
    }
  },

  /* ----- Symboles de travail : volume, forme sociale, activité (icônes Didac) ----- */
  work: {
    icon: 'chat-two-bubbles-oval', w: 560, h: 300, compact: true, sets: true, init: () => ({ vol: 0, soc: 0, act: null, compact: false }),
    mount(b, wd) {
      const st = wd.state; let pick = null;
      const CATS = [
        ['vol', T('wkVolume'), [['ear-hearing', 'wk_silence'], ['chat-bubble-oval', 'wk_whisper'], ['chat-two-bubbles-oval', 'wk_talk']]],
        ['soc', T('wkSocial'), [['user-single-neutral-male', 'wk_alone'], ['user-multiple-group', 'wk_pairs'], ['collaborations-idea', 'wk_group'], ['class-lesson', 'wk_plenum']]],
        ['act', T('wkActivity'), [['ear-hearing', 'wk_listen'], ['book-reading', 'wk_read'], ['pencil', 'wk_write'], ['politics-speech', 'wk_speak'], ['magnifying-glass', 'wk_search'], ['computer-pc-desktop', 'wk_computer'], ['help-question-1', 'wk_ask']]]];
      function render() {
        const pc = pick && CATS.find(x => x[0] === pick);
        if (pc) { const [k, name, L] = pc;
          b.innerHTML = `<div class="wk-one"><div class="wk-one-h"><b>${name}</b><button class="w-x" data-act="pickx" title="${T('close')}" aria-label="${T('close')}">×</button></div>
            <div class="wk-one-g">${L.map(([ic, lb], i) => `<button class="wk-opt wk-opt--big" data-set="${k}|${i}" aria-pressed="${st[k] === i}">${ICON(ic)}<span>${T(lb)}</span></button>`).join('')}
            <button class="wk-opt wk-opt--big" data-set="${k}|" aria-pressed="false"><span class="wk-none">—</span><span>${T('wkHide')}</span></button></div></div>`; return; }
        const shown = CATS.filter(([k]) => st[k] !== null && st[k] !== undefined);
        b.innerHTML = `<div class="wk-tiles">${shown.length ? shown.map(([k, , L]) => { const [ic, lb] = L[st[k]] || L[0];
            return `<button class="wk-tile" data-cycle="${k}" title="${T('wkPick')}">${ICON(ic)}<span>${T(lb)}</span></button>`; }).join('') : `<p class="lbl-s">${T('wkNone')}</p>`}</div>
          <div class="wk-pick full-only w-set">${CATS.map(([k, name, L]) => `<div class="wk-row"><span class="lbl-s">${name}</span>
            <button class="wk-opt" data-set="${k}|" aria-pressed="${st[k] === null}">—</button>${L.map(([ic, lb], i) => `<button class="wk-opt" data-set="${k}|${i}" aria-pressed="${st[k] === i}" title="${T(lb)}" aria-label="${T(lb)}">${ICON(ic)}</button>`).join('')}</div>`).join('')}</div>`;
      }
      b.addEventListener('click', e => {
        if (e.target.closest('[data-act=pickx]')) { pick = null; render(); return; }
        const s = e.target.closest('[data-set]'); if (s) { const [k, v] = s.dataset.set.split('|'); st[k] = v === '' ? null : +v; pick = null; save(); render(); return; }
        const c = e.target.closest('[data-cycle]'); if (c) { pick = c.dataset.cycle; render(); }
      });
      render();
    }
  },

  /* ----- Feu tricolore ----- */
  light: {
    glyph: '●', w: 260, h: 420, compact: true, sets: true, init: () => ({ on: 2, labels: ['', '', ''], compact: false }),
    mount(b, wd) {
      const st = wd.state; st.labels = st.labels || ['', '', ''];
      const COLS = ['rot', 'gelb', 'gruen'], DEF = ['tl_red', 'tl_yellow', 'tl_green'];
      function render() {
        b.innerHTML = `<div class="tl"><div class="tl-box">${COLS.map((c, i) => `<button class="tl-lamp tl-${c} ${st.on === i ? 'is-on' : ''}" data-lamp="${i}" aria-pressed="${st.on === i}" aria-label="${esc(st.labels[i] || T(DEF[i]))}"></button>`).join('')}</div>
          ${st.on !== null && st.labels[st.on] ? `<div class="tl-cap">${esc(st.labels[st.on])}</div>` : ''}</div>
          <div class="tl-edit full-only w-set">${COLS.map((c, i) => `<label class="tl-in"><span class="sw" style="background:var(--d-${c})"></span><input class="inp" data-lbl="${i}" value="${esc(st.labels[i])}" placeholder="${T('tlCaption')}" aria-label="${T('tlCaption')} ${T(DEF[i])}"></label>`).join('')}</div>`;
      }
      b.addEventListener('click', e => { const l = e.target.closest('[data-lamp]'); if (l) { const i = +l.dataset.lamp; st.on = st.on === i ? null : i; save(); render(); } });
      b.addEventListener('input', e => { const i = e.target.dataset.lbl; if (i !== undefined) { st.labels[+i] = e.target.value; save(); const cap = $('.tl-cap', b); if (+i === st.on) { if (cap) cap.textContent = e.target.value; else render(); } } });
      render();
    }
  },

  /* ----- Sonomètre (v1.44) : niveau sonore de la classe par le micro, calculé ici, rien n'est enregistré ni envoyé.
     Un petit nuage réagit : il dort quand c'est calme, ouvre les yeux quand ça monte, s'énerve au-dessus du seuil. ----- */
  noise: {
    icon: 'ear-hearing', w: 460, h: 340, sets: true, init: () => ({ thr: 60, sens: 50, loud: 0, calm: 0 }),
    mount(b, wd, ctx) {
      const st = wd.state; st.thr = +st.thr || 60; st.sens = st.sens === undefined ? 50 : +st.sens; st.loud = st.loud || 0; st.calm = st.calm || 0;
      let stream = null, ac = null, an = null, buf = null, raf = 0, lvl = 0, err = '', zone = 'calm', overAt = 0, inLoud = false, underAt = 0, last = 0, saveAt = 0;
      const fmt = s2 => `${Math.floor(s2 / 60)}:${pad(Math.floor(s2 % 60))}`;
      const FACE = {
        calm: '<path d="M38 52 q6 5 12 0 M70 52 q6 5 12 0" class="nz-ln"/><path d="M52 66 q8 6 16 0" class="nz-ln"/><text x="92" y="30" class="nz-z">z</text><text x="100" y="20" class="nz-z nz-z2">z</text>',
        mid: '<circle cx="44" cy="52" r="5.5" class="nz-eye"/><circle cx="76" cy="52" r="5.5" class="nz-eye"/><path d="M52 68 h16" class="nz-ln"/>',
        loud: '<path d="M34 40 l14 6 M86 40 l-14 6" class="nz-ln"/><circle cx="44" cy="54" r="8" class="nz-eyew"/><circle cx="44" cy="55" r="3.4" class="nz-eye"/><circle cx="76" cy="54" r="8" class="nz-eyew"/><circle cx="76" cy="55" r="3.4" class="nz-eye"/><ellipse cx="60" cy="72" rx="9" ry="7" class="nz-mouth"/>' };
      const LAB = { calm: 'nzCalm', mid: 'nzMid', loud: 'nzLoud' };
      function render() {
        b.innerHTML = `<div class="nz nz--${zone}${stream ? ' is-on' : ''}">
            <div class="nz-main"><svg class="nz-buddy" viewBox="0 0 120 100" role="img" aria-label="${T(LAB[zone])}"><path class="nz-body" d="M24 82 h72 a18 18 0 0 0 4-35.6 a22 22 0 0 0-30-22 a24 24 0 0 0-42 8 a20 20 0 0 0-4 49.6Z"/><g class="nz-face">${FACE[zone]}</g></svg>
              <div class="nz-gauge" aria-hidden="true"><div class="nz-fill"></div><div class="nz-thr" style="bottom:${st.thr}%"></div></div></div>
            <div class="nz-info"><b class="nz-lab">${stream ? T(LAB[zone]) : T('nzOff')}</b><span class="lbl-s">${T('nzCalmTime')} <b class="nz-calm">${fmt(st.calm)}</b> · ${T('nzCount').replace('{n}', `<b class="nz-cnt">${st.loud}</b>`)}</span></div>
            ${err ? `<p class="lbl-s nz-err">${err}</p>` : ''}
            <div class="ctl"><button class="btn${stream ? ' btn--ghost' : ''}" data-act="mic">${stream ? T('nzStop') : T('nzStart')}</button></div>
            <div class="nz-set w-set">
              <label class="field"><span>${T('nzThreshold')}</span><input type="range" min="15" max="95" value="${st.thr}" data-k="thr"></label>
              <label class="field"><span>${T('nzSens')}</span><input type="range" min="0" max="100" value="${st.sens}" data-k="sens"></label>
              <div class="row"><button class="btn btn--ghost btn--s" data-act="zero">${T('nzReset')}</button><span class="lbl-s">${T('nzLocal')}</span></div></div></div>`;
        paint();
      }
      function paint() {
        const f = $('.nz-fill', b); if (f) { f.style.height = Math.round(lvl) + '%'; }
        const c = $('.nz-calm', b); if (c) c.textContent = fmt(st.calm);
        const n = $('.nz-cnt', b); if (n) n.textContent = st.loud;
      }
      function setZone(z) {
        if (z === zone) return; zone = z;
        const box = $('.nz', b); if (!box) return render();
        box.className = `nz nz--${zone} is-on`; $('.nz-face', b).innerHTML = FACE[zone]; $('.nz-lab', b).textContent = T(LAB[zone]); $('.nz-buddy', b).setAttribute('aria-label', T(LAB[zone]));
        ctx.el.classList.toggle('nz-alarm', zone === 'loud');
      }
      function loop(t) {
        raf = requestAnimationFrame(loop); if (!an) return;
        an.getFloatTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9), raw = Math.max(0, Math.min(100, (db + 62 + (st.sens - 50) * .4) * 2));
        lvl = raw > lvl ? lvl * .6 + raw * .4 : lvl * .93 + raw * .07; // monte vite, redescend doucement
        const dt = last ? Math.min(1, (t - last) / 1000) : 0; last = t;
        if (lvl >= st.thr) { if (!overAt) overAt = t; underAt = 0; if (!inLoud && t - overAt > 700) { inLoud = true; st.loud++; } }
        else { overAt = 0; if (!underAt) underAt = t; if (inLoud && t - underAt > 2000) inLoud = false; st.calm += dt; }
        setZone(inLoud || lvl >= st.thr ? 'loud' : lvl >= st.thr * .7 ? 'mid' : 'calm');
        paint(); if (t - saveAt > 5000) { saveAt = t; save(); }
      }
      async function start() {
        err = '';
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
          ac = new (window.AudioContext || window.webkitAudioContext)(); an = ac.createAnalyser(); an.fftSize = 2048; buf = new Float32Array(an.fftSize);
          ac.createMediaStreamSource(stream).connect(an); last = 0; raf = requestAnimationFrame(loop);
        } catch (e) { stop(); err = T('nzNoMic'); }
        render();
      }
      function stop() {
        cancelAnimationFrame(raf); raf = 0; if (stream) stream.getTracks().forEach(x => x.stop()); stream = null;
        if (ac) ac.close().catch(() => {}); ac = null; an = null; lvl = 0; zone = 'calm'; inLoud = false; ctx.el.classList.remove('nz-alarm'); save();
      }
      b.addEventListener('click', e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'mic') { if (stream) { stop(); render(); } else start(); }
        if (a.dataset.act === 'zero') { st.loud = 0; st.calm = 0; save(); paint(); }
      });
      b.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; st[k] = +e.target.value; if (k === 'thr') { const tl = $('.nz-thr', b); if (tl) tl.style.bottom = st.thr + '%'; } save(); });
      render();
      return () => stop();
    }
  },

  /* ----- Devoirs : repris de l'agenda (copie non chiffrée des textes de devoirs) ----- */
  homework: {
    icon: 'book-reading', w: 480, h: 320, compact: true, sets: true, init: () => ({ classId: '', compact: false }),
    mount(b, wd) {
      const st = wd.state;
      function render() {
        const all = S.homework || [], today = todayISO();
        const L0 = all.filter(h => !st.classId || h.classId === st.classId);
        // devoirs « en cours » : depuis la dernière leçon passée (ou d'aujourd'hui) + les suivants planifiés
        const past = L0.filter(h => h.date <= today), start = past.length ? past[past.length - 1].date : today;
        const L = L0.filter(h => h.date >= start).slice(0, 6);
        const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
        const classes = [...new Map(all.filter(h => h.classId).map(h => [h.classId, h.cls])).entries()];
        b.innerHTML = `<div class="ctl full-only w-set"><select class="inp" data-role="cls" aria-label="${T('class')}"><option value="">${T('allClasses')}</option>${classes.map(([id, n]) => `<option value="${id}" ${id === st.classId ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          <div class="hw-list">${L.length ? L.map(h => `<div class="hw-item ${h.date === today ? 'is-today' : h.date > today ? 'is-next' : ''}"><div class="hw-top"><b>${T('hwGiven')} ${fmt(h.date)}</b>${!st.classId && h.cls ? `<span class="tag">${esc(h.cls)}</span>` : ''}${h.topic ? `<span class="lbl-s">${esc(h.topic)}</span>` : ''}</div><div class="rt">${cleanHTML(h.html)}</div></div>`).join('')
            : `<div class="big"><p class="lbl-s">${T('hwEmpty')}</p></div>`}</div>`;
      }
      b.addEventListener('change', e => { if (e.target.dataset.role === 'cls') { st.classId = e.target.value; save(); render(); } });
      window.addEventListener('didac-homework', render);
      render();
      return () => window.removeEventListener('didac-homework', render);
    }
  },

  /* ----- Sondage rapide : l'enseignant·e compte les mains levées ----- */
  poll: {
    icon: 'politics-vote-2', w: 520, h: 340, compact: true, sets: true, init: () => ({ kind: 'thumbs', q: '', labels: ['A', 'B', 'C', 'D'], counts: [0, 0, 0, 0], hide: false, compact: false }),
    mount(b, wd) {
      const st = wd.state;
      const SURF = ['gelb', 'blau', 'gruen', 'orange'];
      const opts = () => st.kind === 'thumbs' ? [['like-1', T('pl_yes')], ['help-question-1', T('pl_unsure')], ['sad-face', T('pl_no')]]
        : st.kind === 'yn' ? [['like-1', T('pl_yes')], ['sad-face', T('pl_no')]] : st.labels.map(l => [null, l]);
      let lastVote = [];
      function render() {
        const O = opts(), C = O.map((_, i) => st.counts[i] || 0), tot = C.reduce((a, c) => a + c, 0), mx = Math.max(1, ...C);
        b.innerHTML = `<input class="pl-q" data-role="q" value="${esc(st.q)}" placeholder="${T('pollQ')}" aria-label="${T('pollQ')}">
          <div class="pl-bars">${O.map(([ic, lb], i) => `<button class="pl-opt" data-vote="${i}" title="${T('pollAdd')}">
            <span class="pl-track"><span class="pl-bar" style="height:${st.hide ? 0 : C[i] / mx * 100}%;background:var(--d-${SURF[i]})"></span></span>
            <span class="pl-n">${st.hide ? '?' : C[i]}</span><span class="pl-lb">${ic ? ICON(ic) : ''}<span>${esc(lb)}</span></span></button>`).join('')}</div>
          <div class="ctl"><span class="lbl-s">${T('pollTotal').replace('{n}', tot)}</span><span style="flex:1"></span>
            <button class="btn btn--ghost btn--s" data-act="hide">${st.hide ? T('pollShow') : T('pollHide')}</button>
            <button class="btn btn--ghost btn--s" data-act="undo" ${tot ? '' : 'disabled'} aria-label="${T('pollUndo')}" title="${T('pollUndo')}">−1</button>
            <button class="btn btn--ghost btn--s" data-act="reset">${T('reset')}</button></div>
          <div class="ctl full-only w-set"><div class="seg-s" role="group" aria-label="${T('pollKind')}">${['thumbs', 'yn', 'abcd'].map(k => `<button data-kind="${k}" aria-pressed="${st.kind === k}">${T('pk_' + k)}</button>`).join('')}</div>
            ${st.kind === 'abcd' ? st.labels.map((l, i) => `<input class="inp pl-in" data-lbl="${i}" value="${esc(l)}" aria-label="${T('pollOption')} ${i + 1}">`).join('') : ''}</div>`;
      }
      b.addEventListener('click', e => {
        const v = e.target.closest('[data-vote]'); if (v) { const i = +v.dataset.vote; st.counts[i] = (st.counts[i] || 0) + 1; lastVote.push(i); save(); render(); return; }
        const k = e.target.closest('[data-kind]'); if (k) { st.kind = k.dataset.kind; st.counts = [0, 0, 0, 0]; lastVote = []; save(); render(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'hide') st.hide = !st.hide;
        if (a.dataset.act === 'reset') { st.counts = [0, 0, 0, 0]; lastVote = []; }
        if (a.dataset.act === 'undo') { const i = lastVote.length ? lastVote.pop() : st.counts.findIndex(c => c > 0); if (i >= 0 && st.counts[i] > 0) st.counts[i]--; }
        save(); render();
      });
      b.addEventListener('input', e => {
        if (e.target.dataset.role === 'q') { st.q = e.target.value; save(); }
        const i = e.target.dataset.lbl;
        if (i !== undefined) { st.labels[+i] = e.target.value; save(); const lb = b.querySelectorAll('.pl-lb span')[+i]; if (lb) lb.textContent = e.target.value; }
      });
      render();
    }
  },

  /* ----- Image ----- */
  image: {
    glyph: 'IMG', w: 480, h: 360, big: true, init: () => ({ src: '' }),
    mount(b, wd) {
      const st = wd.state;
      function render() {
        b.innerHTML = st.src ? `<div class="img-box"><img src="${st.src}" alt="${T('w_image')}"></div><div class="ctl"><label class="btn btn--s btn--ghost">${T('changeImage')}<input type="file" accept="image/*" hidden></label></div>`
          : `<div class="big"><div><p class="lbl-s">${T('imageHint')}</p><label class="btn">${T('chooseImage')}<input type="file" accept="image/*" hidden></label></div></div>`;
        $('input', b).onchange = async e => { const f = e.target.files[0]; if (!f) return; st.src = await shrinkImage(f, 1400); if (!save(true)) { st.src = ''; alertBox(T('storageFull')); } render(); };
      }
      render();
    }
  },

  /* ----- PDF : le fichier reste sur cet ordinateur (IndexedDB), affiché par la visionneuse du navigateur ----- */
  pdf: {
    glyph: 'PDF', w: 640, h: 560, big: true, init: () => ({ id: '', name: '' }),
    mount(b, wd) {
      const st = wd.state; let url = null;
      const pick = `<label class="btn">${T('pdfChoose')}<input type="file" accept="application/pdf,.pdf" hidden data-role="pdf"></label>`;
      async function render() {
        if (url) { URL.revokeObjectURL(url); url = null; }
        const rec = st.id ? await AudioDB.get(st.id).catch(() => null) : null;
        if (!rec) {
          b.innerHTML = `<div class="big pdf-drop"><div>${st.name ? `<p class="lbl-s"><b>${esc(st.name)}</b><br>${T('pdfMissing')}</p>` : `<p class="lbl-s">${T('pdfHint')}</p>`}${pick}</div></div>`;
          return;
        }
        url = URL.createObjectURL(rec.blob);
        const na = pvCount(st.ann);
        b.innerHTML = `<div class="em-box"><iframe src="${url}#view=FitH" title="${esc(st.name || T('w_pdf'))}"></iframe></div>
          <div class="ctl"><button class="btn btn--s" data-act="pdfView">⛶ ${T('pdfvOpen')}</button>${na ? `<span class="tag tag--gelb">${T('pdfvN').replace('{n}', na)}</span>` : ''}<span class="lbl-s em-u full-only">${esc(st.name)}</span><span style="flex:1"></span>
            <button class="btn btn--ghost btn--s full-only" data-act="pdfOpen">${T('embedOpen')} ↗</button>
            <label class="btn btn--ghost btn--s full-only">${T('pdfChange')}<input type="file" accept="application/pdf,.pdf" hidden data-role="pdf"></label></div>`;
      }
      async function take(file) {
        if (!file || !(/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name))) { alertBox(T('pdfBad')); return; }
        const id = uid();
        try { await AudioDB.put({ id, blob: new Blob([file], { type: 'application/pdf' }) }); } catch (e) { alertBox(T('storageFull')); return; }
        st.id = id; st.ann = {}; st.name = file.name.replace(/\.pdf$/i, '').slice(0, 120); save(); render();
      }
      b.addEventListener('change', e => { if (e.target.dataset.role === 'pdf' && e.target.files[0]) take(e.target.files[0]); });
      b.addEventListener('click', async e => { if (e.target.closest('[data-act=pdfOpen]') && url) window.open(url, '_blank', 'noopener');
        if (e.target.closest('[data-act=pdfView]')) { const rec = st.id ? await AudioDB.get(st.id).catch(() => null) : null; if (rec) pdfViewer(wd, rec.blob, render); } });
      b.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); b.classList.add('pdf-over'); } });
      b.addEventListener('dragleave', () => b.classList.remove('pdf-over'));
      b.addEventListener('drop', e => { b.classList.remove('pdf-over'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); take(f); } });
      render();
      return () => { if (url) URL.revokeObjectURL(url); };
    }
  }
};
/* v1.70 : visualiseur PDF plein écran (pdf.js chargé au clic, vendor/pdf.min.js) + annotations (Tony 5.12) :
   surligneur, stylo, zones de texte (réponses), commentaires (post-it), gomme. Coordonnées en fraction de la largeur de la page.
   st.ann = { "1": { s: [{ k:'h'|'p', c, p:[[x,y]…] }], t: [{ k:'t'|'n', x, y, w, v }] } } */
const PV_HL = ['gelb', 'gruen', 'pink', 'blau'], PV_PEN = ['noir', 'rot', 'blau'];
const pvNum = v => typeof v === 'number' && isFinite(v) ? Math.round(Math.max(-1, Math.min(3, v)) * 1e4) / 1e4 : 0;
function pvClean(a) {
  const out = {}; if (!a || typeof a !== 'object') return out;
  Object.keys(a).slice(0, 500).forEach(n => { if (!/^\d{1,4}$/.test(n)) return; const pg = a[n] || {};
    const s = (Array.isArray(pg.s) ? pg.s : []).slice(0, 600).filter(x => x && Array.isArray(x.p)).map(x => ({ k: x.k === 'p' ? 'p' : 'h', c: (x.k === 'p' ? PV_PEN : PV_HL).includes(x.c) ? x.c : (x.k === 'p' ? 'noir' : 'gelb'), p: x.p.slice(0, 800).filter(q => Array.isArray(q)).map(q => [pvNum(q[0]), pvNum(q[1])]) })).filter(x => x.p.length);
    const t = (Array.isArray(pg.t) ? pg.t : []).slice(0, 200).filter(x => x && typeof x === 'object').map(x => ({ k: x.k === 'n' ? 'n' : 't', x: pvNum(x.x), y: pvNum(x.y), w: Math.max(.08, Math.min(.9, pvNum(x.w) || .32)), v: String(x.v || '').slice(0, 4000) }));
    if (s.length || t.length) out[n] = { s, t }; });
  return out;
}
const pvCount = a => Object.values(pvClean(a)).reduce((n, pg) => n + pg.s.length + pg.t.length, 0);
/* PDF annoté : chaque page (PDF.js) + annotations → image dans un nouveau PDF (jsPDF). Le texte n'est plus sélectionnable. */
async function pvFlatten(doc, st) {
  try {
    expWait(T('expWorking'));
    const J = await loadVendor('jspdf.umd.min.js', 'jspdf'), css = getComputedStyle(document.documentElement), col = c => css.getPropertyValue('--d-' + c).trim() || '#000';
    let out = null;
    for (let n = 1; n <= doc.numPages; n++) {
      expWait(`${T('expWorking')} ${n} / ${doc.numPages}`);
      const pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 }), W = 1400, vp = pg.getViewport({ scale: W / v.width }), cv = document.createElement('canvas');
      cv.width = W; cv.height = Math.round(vp.height); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      await pg.render({ canvasContext: g, viewport: vp }).promise;
      const a = st.ann[n] || { s: [], t: [] };
      a.s.forEach(x => { g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col(x.c);
        if (x.k === 'h') { g.globalAlpha = .45; g.globalCompositeOperation = 'multiply'; g.lineWidth = .022 * W; } else g.lineWidth = Math.max(2, .0035 * W);
        g.beginPath(); x.p.forEach(([px, py], i) => i ? g.lineTo(px * W, py * W) : g.moveTo(px * W, py * W)); g.stroke(); g.restore(); });
      a.t.forEach(x => { if (!x.v.trim()) return; const fs = (x.k === 'n' ? .016 : .018) * W, pad = .3 * fs, bw = x.w * W, lh = fs * 1.3;
        g.font = `${fs}px "${EXP_FONT}", Verdana, sans-serif`; const lines = [];
        x.v.split('\n').forEach(par => { let ln = ''; par.split(' ').forEach(w => { const t = ln ? ln + ' ' + w : w; if (g.measureText(t).width > bw - 2 * pad && ln) { lines.push(ln); ln = w; } else ln = t; }); lines.push(ln); });
        const bh = lines.length * lh + 2 * pad, X = x.x * W, Y = x.y * W;
        if (x.k === 'n') { g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = col('gelb'); g.fillRect(X, Y, bw, bh); g.restore(); g.fillStyle = '#000'; }
        else g.fillStyle = '#0a3aa8';
        g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l, X + pad, Y + pad + i * lh + .1 * fs)); });
      const wPt = v.width, hPt = v.height, o = wPt > hPt ? 'landscape' : 'portrait';
      if (!out) out = new J.jsPDF({ orientation: o, unit: 'pt', format: [wPt, hPt], compress: true }); else out.addPage([wPt, hPt], o);
      out.addImage(cv.toDataURL('image/jpeg', .88), 'JPEG', 0, 0, wPt, hPt);
    }
    out.save(expFile((st.name || 'document') + ' ' + T('pdfvDlSuffix')) + '.pdf'); return true;
  } catch (e) { console.error(e); alertBox(T('expErr')); return false; }
  finally { expWait(null); }
}
async function pdfViewer(wd, blob, onClose) {
  const st = wd.state; st.ann = pvClean(st.ann);
  let tool = 'read', hl = 'gelb', pen = 'rot', zoom = 1, doc = null, N = 0, io = null, closed = false;
  const ov = document.createElement('div'); ov.className = 'pdfv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', st.name || T('w_pdf'));
  const toolBtn = (k, lbl, ic) => `<button class="pdfv-b" data-pvt="${k}" aria-pressed="${tool === k}" title="${lbl}"><span aria-hidden="true">${ic}</span><span class="pdfv-l">${lbl}</span></button>`;
  ov.innerHTML = `<div class="pdfv-bar">
      <button class="pdfv-b pdfv-x" data-pv="close" title="${T('close')} (Échap)">✕<span class="pdfv-l">${T('close')}</span></button>
      <b class="pdfv-t">${esc(st.name || T('w_pdf'))}</b>
      <span class="pdfv-grp"><button class="pdfv-b" data-pv="prev" aria-label="${T('prev')}">‹</button><span class="pdfv-n" id="pvN">…</span><button class="pdfv-b" data-pv="next" aria-label="${T('next')}">›</button></span>
      <span class="pdfv-grp"><button class="pdfv-b" data-pv="zout" aria-label="−">−</button><button class="pdfv-b" data-pv="zfit" title="${T('pdfvFit')}">${T('pdfvFit')}</button><button class="pdfv-b" data-pv="zin" aria-label="+">+</button></span>
      <span class="pdfv-grp pdfv-tools" role="group">${toolBtn('read', T('pdfvRead'), '🖐')}${toolBtn('h', T('pdfvHl'), '▬')}${toolBtn('p', T('pdfvPen'), '✎')}${toolBtn('t', T('pdfvText'), 'T')}${toolBtn('n', T('pdfvNote'), '💬')}${toolBtn('e', T('pdfvErase'), '⌫')}</span>
      <span class="pdfv-grp pdfv-cols" id="pvCols"></span>
      <span style="flex:1"></span>
      <button class="pdfv-b" data-pv="clear">${T('pdfvClear')}</button>
      <button class="pdfv-b" data-pv="dl" title="${T('pdfvDlHint')}">⇩ <span class="pdfv-l">${T('pdfvDl')}</span></button>
      <button class="pdfv-b" data-pv="fs" title="${T('fullscreen')}">⛶</button></div>
    <div class="pdfv-scroll" id="pvScroll"><div class="pdfv-pages" id="pvPages"><p class="pdfv-wait">${T('pdfvLoading')}</p></div></div>`;
  document.body.appendChild(ov);
  const FS = document.documentElement, fsOurs = !document.fullscreenElement && !!FS.requestFullscreen; // tout le document : les fenêtres (confirmation, attente) restent visibles
  if (fsOurs) FS.requestFullscreen().catch(() => {});
  const scroller = $('#pvScroll', ov), pagesEl = $('#pvPages', ov);
  const cols = () => { const L = tool === 'h' ? PV_HL : tool === 'p' ? PV_PEN : [], cur = tool === 'h' ? hl : pen;
    $('#pvCols', ov).innerHTML = L.map(c => `<button class="pdfv-sw" data-pvc="${c}" style="background:var(--d-${c})" aria-pressed="${c === cur}" aria-label="${c}"></button>`).join(''); };
  const setTool = k => { tool = k; ov.dataset.tool = k; ov.querySelectorAll('[data-pvt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pvt === k)); cols(); };
  setTool('read');
  const close = () => { if (closed) return; closed = true; if (io) io.disconnect(); if (fsOurs && document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); document.removeEventListener('keydown', key, true); try { doc && doc.destroy(); } catch (e) {} save(); if (onClose) onClose(); };
  const key = e => { if (e.key === 'Escape' && !e.target.closest('textarea')) { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', key, true);
  let lib;
  try { lib = await loadVendor('pdf.min.js', 'pdfjsLib'); lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js?v=' + (window.DIDAC_V || '');
    doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise; }
  catch (e) { pagesEl.innerHTML = `<p class="pdfv-wait">${T('pdfvErr')}</p>`; return; }
  if (closed) { doc.destroy(); return; }
  N = doc.numPages;
  const p1 = await doc.getPage(1), v1 = p1.getViewport({ scale: 1 }), ratio0 = v1.height / v1.width;
  const baseW = () => Math.min(scroller.clientWidth - 32, 1100);
  pagesEl.innerHTML = Array.from({ length: N }, (_, k) => `<div class="pdfv-p" data-n="${k + 1}" style="aspect-ratio:1 / ${ratio0}"><canvas></canvas><svg class="pdfv-ink" preserveAspectRatio="none"></svg><div class="pdfv-tx"></div></div>`).join('');
  const P = n => pagesEl.querySelector(`.pdfv-p[data-n="${n}"]`), A = n => st.ann[n] || (st.ann[n] = { s: [], t: [] });
  const tidy = n => { const a = st.ann[n]; if (a && !a.s.length && !a.t.length) delete st.ann[n]; };
  const sizeAll = () => { const w = Math.round(baseW() * zoom); pagesEl.querySelectorAll('.pdfv-p').forEach(el => { el.style.width = w + 'px'; el.style.setProperty('--pw', w + 'px'); el.dataset.rw = ''; }); };
  const strokeSVG = (x, i) => { const pts = x.p.map(q => q.join(',')).join(' ');
    return x.k === 'h' ? `<polyline data-si="${i}" points="${pts}" fill="none" stroke="var(--d-${x.c})" stroke-width=".022" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/>`
      : `<polyline data-si="${i}" points="${pts}" fill="none" stroke="var(--d-${x.c})" stroke-width=".0035" stroke-linecap="round" stroke-linejoin="round"/>`; };
  function drawInk(n) { const el = P(n), r = el.dataset.ratio || ratio0, a = st.ann[n] || { s: [], t: [] }, svg = el.querySelector('svg');
    svg.setAttribute('viewBox', `0 0 1 ${r}`); svg.innerHTML = a.s.map(strokeSVG).join('');
    el.querySelector('.pdfv-tx').innerHTML = a.t.map((x, i) => `<div class="pdfv-box pdfv-box--${x.k}" data-ti="${i}" style="left:${x.x * 100}%;top:calc(${x.y} * var(--pw));width:${x.w * 100}%"><span class="pdfv-grip" data-tmove="${i}" title="${T('moveResize')}">⠿</span><button class="pdfv-del" data-tdel="${i}" aria-label="${T('delete')}">×</button><textarea data-tv="${i}" rows="1" placeholder="${x.k === 'n' ? T('pdfvNotePh') : T('pdfvTextPh')}">${esc(x.v)}</textarea></div>`).join('');
    el.querySelectorAll('textarea').forEach(grow); }
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  async function renderPage(n) { const el = P(n); if (!el || el.dataset.rw === el.style.width) return; el.dataset.rw = el.style.width;
    const pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 }), ratio = v.height / v.width; el.dataset.ratio = ratio; el.style.aspectRatio = `1 / ${ratio}`;
    const w = parseFloat(el.style.width), dpr = Math.min(2, window.devicePixelRatio || 1), vp = pg.getViewport({ scale: w * dpr / v.width }), cv = el.querySelector('canvas');
    cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    try { await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; } catch (e) {}
    drawInk(n); }
  sizeAll();
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) renderPage(+e.target.dataset.n); }), { root: scroller, rootMargin: '600px 0px' });
  pagesEl.querySelectorAll('.pdfv-p').forEach(el => io.observe(el));
  const curN = () => { const top = scroller.getBoundingClientRect().top + 60; let best = 1; pagesEl.querySelectorAll('.pdfv-p').forEach(el => { if (el.getBoundingClientRect().top <= top) best = +el.dataset.n; }); return best; };
  const showN = () => { $('#pvN', ov).textContent = `${curN()} / ${N}`; };
  scroller.addEventListener('scroll', showN, { passive: true }); showN();
  const goN = n => { const el = P(Math.max(1, Math.min(N, n))); if (el) scroller.scrollTo({ top: el.offsetTop - 12 }); };
  const rezoom = z => { const n = curN(); zoom = Math.max(.5, Math.min(3, z)); sizeAll(); pagesEl.querySelectorAll('.pdfv-p').forEach(el => { io.unobserve(el); io.observe(el); }); goN(n); };
  window.addEventListener('resize', () => { if (!closed) rezoom(zoom); });
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-pv]'), k = b && b.dataset.pv;
    if (k === 'close') return close();
    if (k === 'prev') return goN(curN() - 1); if (k === 'next') return goN(curN() + 1);
    if (k === 'zin') return rezoom(zoom * 1.25); if (k === 'zout') return rezoom(zoom / 1.25); if (k === 'zfit') return rezoom(1);
    if (k === 'fs') { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (FS.requestFullscreen) FS.requestFullscreen().catch(() => {}); return; }
    if (k === 'dl') { b.disabled = true; pvFlatten(doc, st).finally(() => { b.disabled = false; }); return; }
    if (k === 'clear') { const n = curN(); confirmBox(T('pdfvClearQ').replace('{n}', n), T('pdfvClear')).then(ok => { if (ok) { delete st.ann[n]; save(); drawInk(n); } }); return; }
    const t = e.target.closest('[data-pvt]'); if (t) return setTool(t.dataset.pvt);
    const c = e.target.closest('[data-pvc]'); if (c) { if (tool === 'h') hl = c.dataset.pvc; else pen = c.dataset.pvc; cols(); return; }
    const d = e.target.closest('[data-tdel]'); if (d) { const n = +d.closest('.pdfv-p').dataset.n; A(n).t.splice(+d.dataset.tdel, 1); tidy(n); save(); drawInk(n); return; }
  });
  ov.addEventListener('input', e => { const ta = e.target.closest('[data-tv]'); if (!ta) return; const n = +ta.closest('.pdfv-p').dataset.n, x = A(n).t[+ta.dataset.tv]; if (x) { x.v = ta.value.slice(0, 4000); grow(ta); save(); } });
  ov.addEventListener('focusout', e => { const ta = e.target.closest('[data-tv]'); if (!ta || ta.value.trim()) return; const n = +ta.closest('.pdfv-p').dataset.n, a = A(n), i = +ta.dataset.tv; if (a.t[i] && !a.t[i].v.trim()) { setTimeout(() => { if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.pdfv-box')) return; const j = a.t.indexOf(a.t[i]); if (j >= 0 && !a.t[j].v.trim()) { a.t.splice(j, 1); tidy(n); save(); drawInk(n); } }, 150); } });
  // dessin, gomme, nouvelle zone de texte / commentaire, déplacement d'une zone
  pagesEl.addEventListener('pointerdown', e => {
    const el = e.target.closest('.pdfv-p'); if (!el || e.button) return; const n = +el.dataset.n, R = el.getBoundingClientRect();
    const pt = ev => [pvNum((ev.clientX - R.left) / R.width), pvNum((ev.clientY - R.top) / R.width)];
    const mv = e.target.closest('[data-tmove]');
    if (mv) { e.preventDefault(); const x = A(n).t[+mv.dataset.tmove], box = mv.closest('.pdfv-box'), [x0, y0] = pt(e), ox = x.x, oy = x.y;
      const move = ev => { const [x1, y1] = pt(ev); x.x = pvNum(Math.max(0, Math.min(1 - x.w, ox + x1 - x0))); x.y = pvNum(Math.max(0, oy + y1 - y0)); box.style.left = x.x * 100 + '%'; box.style.top = `calc(${x.y} * var(--pw))`; };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); return; }
    if (e.target.closest('.pdfv-box')) return;
    if (tool === 't' || tool === 'n') { const [x, y] = pt(e), a = A(n), w = tool === 'n' ? .26 : .34; a.t.push({ k: tool, x: pvNum(Math.min(x, 1 - w)), y, w, v: '' }); drawInk(n);
      const tas = el.querySelectorAll('textarea'); e.preventDefault(); setTimeout(() => tas[tas.length - 1] && tas[tas.length - 1].focus(), 0); return; }
    if (tool === 'e') { e.preventDefault(); const er = ev => { const u = document.elementFromPoint(ev.clientX, ev.clientY), pl = u && u.closest && u.closest('[data-si]'); if (pl && el.contains(pl)) { A(n).s.splice(+pl.dataset.si, 1); tidy(n); drawInk(n); } };
      er(e); const up = () => { removeEventListener('pointermove', er); removeEventListener('pointerup', up); save(); }; addEventListener('pointermove', er); addEventListener('pointerup', up); return; }
    if (tool !== 'h' && tool !== 'p') return;
    e.preventDefault(); const svg = el.querySelector('svg'), s = { k: tool, c: tool === 'h' ? hl : pen, p: [pt(e)] };
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'g'); svg.appendChild(line);
    const draw = ev => { const q = pt(ev), l = s.p[s.p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < .002 || s.p.length > 800) return; if (tool === 'h' && s.p.length > 1 && !ev.shiftKey) { /* surligneur : trait horizontal propre */ q[1] = s.p[0][1]; } s.p.push(q); line.innerHTML = strokeSVG(s, -1); };
    const up = () => { removeEventListener('pointermove', draw); removeEventListener('pointerup', up); if (s.p.length < 2) s.p.push([s.p[0][0] + .004, s.p[0][1]]); A(n).s.push(s); save(); drawInk(n); };
    addEventListener('pointermove', draw); addEventListener('pointerup', up);
  });
}
/* Code couleur des outils (validé par Tony le 01.12.2026) : chaque nouvel outil prend la couleur de sa famille */
const CAT_COLOR = { clock: 'pink', timer: 'pink', stopwatch: 'pink', pomodoro: 'pink', countdown: 'pink', schedule: 'pink',
  roster: 'gruen', random: 'gruen', groups: 'gruen', seats: 'gruen', homework: 'gruen', plan: 'gruen',
  exo: 'gelb', flash: 'gelb', goose: 'gelb', dice: 'gelb', poll: 'gelb', score: 'gelb', bac: 'gelb', story: 'gelb', spy: 'gelb', jeo: 'gelb', guess: 'gelb', bingo: 'gelb', codes: 'gelb', kanban: 'gruen', exit: 'gruen', parking: 'orange', qr: 'orange',
  text: 'blau', mind: 'blau', image: 'blau', pdf: 'blau', embed: 'blau', cam: 'blau',
  work: 'orange', light: 'orange', noise: 'orange', rec: 'orange', calc: 'orange', draw: 'orange' };
/* Aperçu automatique (v1.43) : fond de la page + un bloc par outil, à sa place, couleur de sa famille, avec son icône.
   o = { bg, bgImg, book, ws: [{ type, x, y, w, h (fractions 0-1), color, trame }] } */
const THUMB_COLS = new Set(['rot', 'gelb', 'orange', 'blau', 'gruen', 'pink', 'gris1']);
function thumbHTML(o) {
  const sw = (BGS.find(b => b[0] === o.bg) || BGS[0])[1], img = o.bg === 'image' && DATA_IMG.test(o.bgImg || '');
  const bgs = img ? `background:url("${o.bgImg}") center / cover` : `background:${sw}`;
  const ws = (o.ws || []).filter(w => WIDGETS[w.type]).slice(0, 24).map(w => {
    const c = THUMB_COLS.has(w.color) ? w.color : (CAT_COLOR[w.type] || 'gris1'), d = WIDGETS[w.type], f = v => Math.max(0, Math.min(100, +(v * 100).toFixed(2)));
    const x = f(w.x), y = f(w.y), ww = Math.max(3, Math.min(100 - x, f(w.w))), hh = Math.max(4, Math.min(100 - y, f(w.h)));
    return `<span class="th-w ${w.trame ? 'th-w--trame' : ''}" style="left:${x}%;top:${y}%;width:${ww}%;height:${hh}%;--c:var(--d-${c})">${d.icon ? ICON(d.icon) : `<span class="glyph">${esc(d.glyph || '')}</span>`}</span>`;
  }).join('');
  return `<span class="thumb ${o.book ? 'thumb--book' : ''}" style="${bgs}" aria-hidden="true">${ws}</span>`;
}
const tplThumb = t => thumbHTML({ bg: t.bg, bgImg: t.bgImg, book: t.book, ws: (t.widgets || []).map(([type, x, y, w, h, st0]) => { const st = typeof st0 === 'function' ? st0() : st0; return { type, x, y, w, h, trame: type === 'text' && st && typeof st === 'object' && st.onTrame, color: st && typeof st === 'object' && st._color }; }) });
function pageThumb(p) {
  const r = p.ref && p.ref.w > 50 ? p.ref : (() => { const b = boardBox(); return { w: b.W, h: b.H }; })();
  const W = Math.max(r.w, ...p.widgets.map(w => w.x + w.w)), H = Math.max(r.h, ...p.widgets.map(w => w.y + w.h));
  return thumbHTML({ bg: p.bg, bgImg: p.bgImg, book: p.book, ws: p.widgets.slice().sort((a, b) => (a.z || 0) - (b.z || 0)).map(w => ({ type: w.type, x: w.x / W, y: w.y / H, w: w.w / W, h: w.h / H, color: w.color, trame: (w.type === 'text' && w.state && w.state.onTrame) || !!w.clear })) });
}
const withCatColor = wd => { if (!wd.color && CAT_COLOR[wd.type]) wd.color = CAT_COLOR[wd.type]; return wd; };
const ORDER = ['clock', 'timer', 'schedule', 'stopwatch', 'pomodoro', 'random', 'flash', 'exo', 'groups', 'seats', 'dice', 'goose', 'countdown', 'plan', 'homework', 'work', 'light', 'poll', 'rec', 'text', 'sticker', 'image', 'pdf', 'embed', 'calc', 'draw'];

/* ---------- Choix d'une icône Didac (planning, stickers) ---------- */
function iconPicker(current, onPick) {
  const names = Object.keys(window.DIDAC_ICONS || {}).filter(k => k.startsWith('couleur/')).map(k => k.slice(8));
  openDlg(`<h2>${T('chooseIcon')}</h2>
    <div class="ic-grid">${names.map(n => `<button class="ic-btn ic-btn--l" data-ic="${n}" aria-pressed="${n === current}" title="${n.replace(/-/g, ' ')}" aria-label="${n.replace(/-/g, ' ')}">${ICON(n)}</button>`).join('')}</div>
    <div class="row"><button class="btn btn--ghost btn--s" data-ic="">${T('noIcon')}</button><span style="flex:1"></span><span class="lbl-s">${T('iconCredit')}</span><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button></div>`, body => {
    body.onclick = e => { const b = e.target.closest('[data-ic]'); if (!b) return; closeDlg(); onPick(b.dataset.ic); };
  });
}

/* ---------- Images : réduction avant stockage local ---------- */
function shrinkImage(file, max) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const im = new Image(); im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.82)); }; im.onerror = rej; im.src = r.result; };
    r.onerror = rej; r.readAsDataURL(file);
  });
}
function alertBox(msg) { openDlg(`<h2>${T('error')}</h2><p>${msg}</p><div class="row row--end"><button class="btn" data-act="closeDlg">${T('ok')}</button></div>`); }

/* ---------- Calculatrice : analyseur sûr (pas d'eval) ---------- */
/* ---------- Calculatrice scientifique (reprise des dossiers de maths HTML) ----------
   Réutilisable : mountCalc(boîte, état, enregistrer) — état = { expr, hist: [{e, r}], deg, compact } ; exposée par DidacApp.mountCalc.
   Vue allégée (st.compact) = pavé simple ; vue complète = fonctions scientifiques + historique des calculs (cliquer = reprendre). */
const SciCalc = (() => {
  function fact(n) { if (n < 0 || !Number.isInteger(n)) return NaN; if (n > 170) return Infinity; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
  function tokenize(s) {
    s = s.replace(/×|·/g, '*').replace(/÷|:/g, '/').replace(/[−–]/g, '-').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ').replace(/⁻¹/g, '^(-1)').replace(/²/g, '^2').replace(/³/g, '^3').replace(/’/g, '');
    const t = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = s.slice(i).match(/^(\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?/);
      if (num) { t.push({ k: 'n', v: parseFloat(num[0].replace(',', '.')) }); i += num[0].length; continue; }
      const id = s.slice(i).match(/^[A-Za-z]+/);
      if (id) { t.push({ k: 'id', v: id[0].toLowerCase() }); i += id[0].length; continue; }
      if ('+-*/^()!%'.includes(c)) { t.push({ k: c }); i++; continue; }
      throw new Error('char');
    }
    return t;
  }
  function evaluate(src, deg, ans) {
    const R = x => deg ? x * Math.PI / 180 : x, D = x => deg ? x * 180 / Math.PI : x;
    const FUN = { sin: x => Math.sin(R(x)), cos: x => Math.cos(R(x)), tan: x => Math.tan(R(x)), asin: x => D(Math.asin(x)), acos: x => D(Math.acos(x)), atan: x => D(Math.atan(x)),
      log: x => Math.log10(x), ln: x => Math.log(x), sqrt: x => Math.sqrt(x), cbrt: x => Math.cbrt(x), abs: x => Math.abs(x) };
    const open = (src.match(/\(/g) || []).length - (src.match(/\)/g) || []).length; if (open > 0) src += ')'.repeat(open); // parenthèses oubliées
    const t = tokenize(src); let p = 0;
    const peek = () => t[p], eat = k => (t[p] && t[p].k === k) ? t[p++] : null, operand = tk => tk && (tk.k === 'n' || tk.k === 'id' || tk.k === '(');
    function expr() { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } }
    function term() { let v = unary(); for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else if (operand(peek())) v *= unary(); else return v; } }
    function unary() { if (eat('-')) return -unary(); if (eat('+')) return unary(); return power(); }
    function power() { const b0 = postfix(); if (eat('^')) return Math.pow(b0, unary()); return b0; }
    function postfix() { let v = primary(); for (;;) { if (eat('!')) v = fact(v); else if (eat('%')) v = v / 100; else return v; } }
    function primary() {
      const tk = t[p++]; if (!tk) throw new Error('end');
      if (tk.k === 'n') return tk.v;
      if (tk.k === '(') { const v = expr(); if (!eat(')')) throw new Error(')'); return v; }
      if (tk.k === 'id') { if (tk.v === 'pi') return Math.PI; if (tk.v === 'e') return Math.E; if (tk.v === 'ans') return ans; if (FUN[tk.v]) return FUN[tk.v](power()); }
      throw new Error('syntax');
    }
    const v = expr(); if (p < t.length) throw new Error('rest'); return v;
  }
  function fmt(v) {
    if (!Number.isFinite(v)) return null;
    if (Math.abs(v) < 1e-12) v = 0;
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e10 || a < 1e-6)) { const [m, e] = v.toExponential(8).split('e'); return parseFloat(m) + ' × 10^' + parseInt(e, 10); }
    return String(parseFloat(v.toPrecision(10)));
  }
  function toFrac(v) {
    if (!Number.isFinite(v) || Number.isInteger(v)) return null;
    let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = v;
    for (let i = 0; i < 30; i++) {
      const a = Math.floor(x); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
      if (k1 > 1000) return null;
      if (Math.abs(v - h1 / k1) < 1e-10 * Math.max(1, Math.abs(v))) return h1 + '/' + k1;
      x = 1 / (x - a); if (!Number.isFinite(x)) break;
    }
    return null;
  }
  return { evaluate, fmt, toFrac };
})();
const SCI_KEYS = [
  ['deg', 'DEG', 'mode'], ['sd', 'S⇔D', 'mode'], ['(', '(', 'op'], [')', ')', 'op'], ['del', '⌫', 'ctl'],
  ['sin(', 'sin', 'fn'], ['cos(', 'cos', 'fn'], ['tan(', 'tan', 'fn'], ['π', 'π', 'fn'], ['e', 'e', 'fn'],
  ['asin(', 'sin<sup>−1</sup>', 'fn'], ['acos(', 'cos<sup>−1</sup>', 'fn'], ['atan(', 'tan<sup>−1</sup>', 'fn'], ['log(', 'log', 'fn'], ['ln(', 'ln', 'fn'],
  ['²', 'x<sup>2</sup>', 'fn'], ['³', 'x<sup>3</sup>', 'fn'], ['^', 'x<sup>y</sup>', 'fn'], ['√(', '√', 'fn'], ['⁻¹', 'x<sup>−1</sup>', 'fn'],
  ['!', 'n!', 'fn'], ['10^(', '10<sup>x</sup>', 'fn'], ['e^(', 'e<sup>x</sup>', 'fn'], ['%', '%', 'fn'], ['ac', 'AC', 'clear'],
  ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['÷', '÷', 'op'], ['Ans', 'ANS', 'fn'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['×', '×', 'op'], ['-', '(−)', 'op'],
  ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['−', '−', 'op'], ['=', '=', 'eq'],
  ['0', '0', 'num wide'], ['.', '.', 'num'], ['+', '+', 'op']];
const SIMPLE_KEYS = [['ac', 'C', 'clear'], ['(', '(', 'op'], [')', ')', 'op'], ['÷', '÷', 'op'], ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['×', '×', 'op'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['−', '−', 'op'], ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['+', '+', 'op'], ['del', '⌫', 'ctl'], ['0', '0', 'num'], ['.', '.', 'num'], ['=', '=', 'eq']];
function mountCalc(b, st, onSave) {
  onSave = onSave || (() => { }); if (!Array.isArray(st.hist)) st.hist = []; if (typeof st.expr !== 'string') st.expr = ''; if (st.deg === undefined) st.deg = true;
  let justEval = false, showFrac = false, lastVal = null;
  const ansOf = () => { const h = st.hist[0]; return h ? +h.v || 0 : 0; };
  const simple = !!st.compact, K = simple ? SIMPLE_KEYS : SCI_KEYS;
  b.innerHTML = `<div class="sc ${simple ? 'sc--simple' : ''}"><div class="sc-main">
      <div class="sc-screen">${simple ? '' : `<div class="sc-mode">${st.deg ? T('calcDeg') : T('calcRad')}</div>`}
        <input class="sc-in" inputmode="none" autocomplete="off" spellcheck="false" aria-label="${T('calcExpr')}" value="${esc(st.expr)}">
        <div class="sc-out" aria-live="polite"></div></div>
      <div class="sc-keys">${K.map(([k, lab, cls]) => `<button type="button" class="sc-key ${cls.split(' ').map(c => 'k-' + c).join(' ')}" data-k="${esc(k)}">${lab}</button>`).join('')}</div></div>
    ${simple ? '' : `<div class="sc-side"><div class="sc-ht"><span>${T('calcHist')}</span><button type="button" class="sc-hclr" data-act="hclr" title="${T('calcHistClear')}" aria-label="${T('calcHistClear')}">×</button></div><ol class="sc-hist"></ol></div>`}</div>`;
  const input = $('.sc-in', b), out = $('.sc-out', b), hist = $('.sc-hist', b);
  const renderHist = () => { if (!hist) return; hist.innerHTML = st.hist.map((h, i) => `<li><button type="button" data-h="${i}" title="${T('calcReuse')}"><span>${esc(h.e)}</span><b>= ${esc(h.r)}</b></button></li>`).join(''); };
  const show = () => { if (lastVal === null) return; const f = showFrac ? SciCalc.toFrac(lastVal) : null; out.textContent = '= ' + (f || SciCalc.fmt(lastVal)); };
  function insert(txt) {
    if (justEval) { input.value = /^[+−×÷^²³⁻¹!%]/.test(txt) ? 'Ans' : ''; justEval = false; }
    const s0 = input.selectionStart ?? input.value.length, e0 = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, s0) + txt + input.value.slice(e0); const pos = s0 + txt.length; input.setSelectionRange(pos, pos);
    st.expr = input.value; onSave();
  }
  function run() {
    const src = input.value.trim(); if (!src) return;
    let v; try { v = SciCalc.evaluate(src, st.deg, ansOf()); } catch (e) { v = NaN; }
    const r = SciCalc.fmt(v);
    if (r === null) { out.textContent = T('calcErr'); out.classList.add('is-err'); lastVal = null; justEval = false; return; }
    out.classList.remove('is-err'); lastVal = v; showFrac = false; show(); justEval = true;
    st.hist.unshift({ e: src.slice(0, 200), r, v }); st.hist = st.hist.slice(0, 30); st.expr = src; onSave(); renderHist();
  }
  function press(k) {
    if (k === '=') return run();
    if (k === 'ac') { input.value = ''; out.textContent = ''; lastVal = null; justEval = false; st.expr = ''; onSave(); return; }
    if (k === 'del') { justEval = false; const s0 = input.selectionStart, e0 = input.selectionEnd; if (s0 !== e0) { input.value = input.value.slice(0, s0) + input.value.slice(e0); input.setSelectionRange(s0, s0); } else if (s0 > 0) { input.value = input.value.slice(0, s0 - 1) + input.value.slice(s0); input.setSelectionRange(s0 - 1, s0 - 1); } st.expr = input.value; onSave(); return; }
    if (k === 'deg') { st.deg = !st.deg; onSave(); const kb = $('[data-k="deg"]', b); if (kb) kb.textContent = st.deg ? 'DEG' : 'RAD'; const m = $('.sc-mode', b); if (m) m.textContent = st.deg ? T('calcDeg') : T('calcRad'); return; }
    if (k === 'sd') { showFrac = !showFrac; show(); return; }
    insert(k);
  }
  b.addEventListener('click', e => {
    const kb = e.target.closest('.sc-key'); if (kb) { press(kb.dataset.k); if (!matchMedia('(pointer: coarse)').matches) input.focus(); return; }
    const hb = e.target.closest('[data-h]'); if (hb) { const h = st.hist[+hb.dataset.h]; if (h) { input.value = h.e; st.expr = h.e; justEval = false; onSave(); input.focus(); } return; }
    if (e.target.closest('[data-act=hclr]')) { st.hist = []; onSave(); renderHist(); }
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); run(); return; }
    if (e.key === 'Escape') { e.preventDefault(); press('ac'); return; }
    if (justEval && e.key.length === 1) { justEval = false; input.value = /[+\-*/^!%:]/.test(e.key) ? 'Ans' : ''; }
  });
  input.addEventListener('input', () => { st.expr = input.value; onSave(); });
  const k0 = $('[data-k="deg"]', b); if (k0) k0.textContent = st.deg ? 'DEG' : 'RAD';
  renderHist();
}
function evalExpr(src) {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
  let i = 0;
  const peek = () => s[i];
  function num() {
    const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\./i.exec(s.slice(i)); if (!m) throw new Error('num');
    i += m[0].length; return parseFloat(m[0]);
  }
  function factor() {
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '+') { i++; return factor(); }
    if (peek() === '(') { i++; const v = expr(); if (peek() === ')') i++; return v; }
    return num();
  }
  function term() { let v = factor(); while (peek() === '*' || peek() === '/') { const o = s[i++]; const r = factor(); v = o === '*' ? v * r : v / r; } return v; }
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
  if (!s) return 0;
  const v = expr(); if (i < s.length || !isFinite(v)) throw new Error('syntax'); return v;
}
function fmtNum(v) { return String(parseFloat(v.toPrecision(12))); }

/* ---------- Texte enrichi sûr (gras + surlignage Didac), partagé avec l'espace prof ---------- */
const ALLOWED = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'div', 'p', 'span', 'ul', 'ol', 'li', 'h2', 'h3']);
/* ---------- Tableaux dans l'outil Texte ---------- */
const TBL_SVG = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="3" width="16" height="14" rx="1.5"/><path d="M2 8h16M2 12.5h16M8 3v14M13 3v14"/></svg>';
// tableau collé depuis Word / Excel / Google Sheets / une page web : on garde la structure et le gras/italique, rien d'autre
function pasteTableHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const KEEP = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'b', 'strong', 'i', 'em', 'u', 'br', 'p', 'ul', 'ol', 'li']);
  doc.querySelectorAll('script, style, meta, link, title, colgroup, col, xml, img, svg, iframe, object').forEach(n => n.remove());
  (function walk(n) {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8) { c.remove(); continue; }
      if (c.nodeType !== 1) continue;
      walk(c);
      const tag = c.tagName.toLowerCase();
      // Excel/Sheets mettent le gras en style : on le convertit
      const stl = c.getAttribute('style') || '';
      if (!KEEP.has(tag)) {
        if (/font-weight:\s*(bold|[6-9]00)/i.test(stl)) { const bb = doc.createElement('b'); bb.append(...c.childNodes); c.replaceWith(bb); }
        else c.replaceWith(...c.childNodes);
        continue;
      }
      for (const a of [...c.attributes]) if (!((a.name === 'colspan' || a.name === 'rowspan') && /^\d{1,2}$/.test(a.value) && /^t[dh]$/.test(tag))) c.removeAttribute(a.name);
      if ((tag === 'td' || tag === 'th') && /font-weight:\s*(bold|[6-9]00)/i.test(stl) && tag === 'td') { const bb = doc.createElement('b'); bb.append(...c.childNodes); c.appendChild(bb); }
    }
  })(doc.body);
  // paragraphes Word dans les cellules → retours à la ligne
  doc.querySelectorAll('td p, th p').forEach(p => { const nx = p.nextElementSibling; p.replaceWith(...p.childNodes, ...(nx ? [doc.createElement('br')] : [])); });
  doc.querySelectorAll('table').forEach(t => { t.className = 'tx-tbl'; t.querySelectorAll('td, th').forEach(c => { if (!c.textContent.trim() && !c.querySelector('br')) c.innerHTML = '<br>'; }); });
  return doc.body.innerHTML.trim();
}
// texte avec tabulations (copie de tableur sans HTML) → tableau
function tsvTable(t) {
  const rows = t.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(r => r.split('\t'));
  const C = Math.max(...rows.map(r => r.length)); if (C < 2) return null;
  return '<table class="tx-tbl">' + rows.map(r => '<tr>' + Array.from({ length: C }, (_, i) => `<td>${r[i] ? esc(r[i]) : '<br>'}</td>`).join('') + '</tr>').join('') + '</table>';
}
function cleanHTML(html) {
  html = String(html || '');
  if (!/[<>]/.test(html)) html = esc(html).replace(/\n/g, '<br>');
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html'); const root0 = doc.body.firstChild;
  (function walk(n) {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1) { c.remove(); continue; }
      const tag = c.tagName.toLowerCase();
      if (['script', 'style', 'iframe', 'object', 'img', 'svg'].includes(tag)) { c.remove(); continue; }
      walk(c);
      if (!ALLOWED.has(tag)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) if (!(a.name === 'class' && /^((hl )?hl-(gelb|blau|gruen|orange|pink)|hl|fs-(s|m|l|xl))$/.test(a.value))) c.removeAttribute(a.name);
    }
  })(root0);
  return root0.innerHTML;
}

/* ---------- Export PDF (impression navigateur → « Enregistrer en PDF ») ---------- */
function exportPDF(html, title) {
  const base = location.href.replace(/[^/]*$/, '');
  const doc = `<!doctype html><html lang="${S.lang}"><head><meta charset="utf-8"><title>${esc(title || T('textExport'))}</title>
  <link rel="stylesheet" href="${base}fonts/fonts.css">
  <style>@page{size:A4;margin:18mm 20mm 20mm}body{font-family:"Atkinson Hyperlegible Next",Verdana,sans-serif;font-weight:300;font-size:12pt;line-height:1.45;color:#000;margin:0}
  header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid #DADADA;padding-bottom:8px;margin-bottom:18px}
  header img{height:12mm} header span{font-size:9pt;color:#575757;font-weight:400}
  b,strong{font-weight:700}.hl{background:#F5C300}.hl-gruen{background:#8CC63F}.hl-blau{background:#29B8D8}.hl-pink{background:#E8507A}h2{font-size:1.6em;margin:.4em 0 .2em}h3{font-size:1.2em;margin:.3em 0 .1em}.fs-s{font-size:.8em}.fs-l{font-size:1.35em}.fs-xl{font-size:1.75em}table{border-collapse:collapse;margin:.4em 0}td,th{border:1px solid #878787;padding:3pt 6pt;vertical-align:top;text-align:left}th{background:#DADADA;font-weight:700}
  footer{position:fixed;bottom:0;left:0;right:0;font-size:8.5pt;color:#575757;font-weight:400;border-top:1px solid #DADADA;padding-top:4px}
  </style></head><body><header><img src="${base}assets/logo.png" alt="didac"><span>${new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}</span></header>
  <main>${html}</main><footer>Didac Schulen | Effingerstrasse 31 | 3008 Bern</footer></body></html>`;
  const fr = $('#printFrame');
  fr.onload = () => { setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { console.error(e); } }, 400); fr.onload = null; };
  fr.srcdoc = doc;
}

/* ---------- Export PowerPoint (.pptx) et PDF de plusieurs pages (v1.39) ----------
   Une diapo (ou une page PDF 16:9) par page du tableau, outils à la même place.
   PowerPoint : texte, consignes, flashcards et exercices restent modifiables ; les autres outils (dessin,
   carte mentale, image, minuteur…) deviennent des images. Bibliothèques (vendor/) chargées seulement au clic. */
const EXP_HEX = { rot: '88004A', gelb: 'F5C300', orange: 'F07D00', blau: '29B8D8', gruen: '8CC63F', pink: 'E8507A', gris1: 'DADADA', blanc: 'FFFFFF' };
const EXP_BG = { blanc: 'FFFFFF', gris1: 'DADADA', rot: '88004A', gelb: 'F5C300', orange: 'F07D00', blau: '29B8D8', gruen: '8CC63F', pink: 'E8507A', aurore: '88004A', lagune: '29B8D8' };
const EXP_DARK = new Set(['rot', 'aurore']);
const EXP_FONT = 'Atkinson Hyperlegible Next';
const EXP_W = 13.333, EXP_H = 7.5; // pouces (16:9, comme PowerPoint « grand écran »)
const VENDOR_P = {};
function loadVendor(file, glob) {
  if (window[glob]) return Promise.resolve(window[glob]);
  return VENDOR_P[file] || (VENDOR_P[file] = new Promise((ok, ko) => {
    const sc = document.createElement('script'); sc.src = 'vendor/' + file + '?v=' + (window.DIDAC_V || '');
    sc.onload = () => window[glob] ? ok(window[glob]) : ko(new Error(file)); sc.onerror = () => { delete VENDOR_P[file]; ko(new Error(file)); }; document.head.appendChild(sc);
  }));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shuffleCopy = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const expFile = s => String(s || 'export').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'export';
// fond de la diapo : couleur, trame de cahier, cahier ouvert (dessiné sur un canvas, réutilisé en PDF)
function expBgCanvas(p, W, H) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), u = W / 1333;
  g.fillStyle = '#' + (EXP_BG[p.bg] || 'FFFFFF'); g.fillRect(0, 0, W, H);
  const line = (x1, y1, x2, y2, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const step = { lignes: 32, carreaux: 19, seyes: 8, points: 20 }[p.bg] * u;
  if (step) {
    if (p.bg === 'points') { g.fillStyle = '#9fcfe2'; for (let y = step; y < H; y += step) for (let x = step; x < W; x += step) { g.beginPath(); g.arc(x, y, 1.4 * u, 0, 7); g.fill(); } }
    else {
      for (let y = step, k = 1; y < H; y += step, k++) line(0, y, W, y, p.bg === 'seyes' ? (k % 4 ? '#e2f2f8' : '#a9d6e8') : '#d8eef6', u);
      if (p.bg !== 'lignes') { const vs = p.bg === 'seyes' ? step * 4 : step; for (let x = vs; x < W; x += vs) line(x, 0, x, H, p.bg === 'seyes' ? '#a9d6e8' : '#d8eef6', u); }
    }
    line(63 * u, 0, 63 * u, H, 'rgba(232,80,122,.35)', 2 * u);
    if (p.book) line(W / 2 + 63 * u, 0, W / 2 + 63 * u, H, 'rgba(232,80,122,.35)', 2 * u);
  }
  if (p.book) {
    const gr = g.createLinearGradient(W / 2 - 26 * u, 0, W / 2 + 26 * u, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(0,0,0,.14)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(W / 2 - 26 * u, 0, 52 * u, H);
    for (let y = 25 * u; y < H; y += 22 * u) { g.beginPath(); g.arc(W / 2, y, 4.5 * u, 0, 7); g.fillStyle = '#faf7f2'; g.fill(); g.strokeStyle = '#878787'; g.lineWidth = 1.2 * u; g.stroke(); }
  }
  return cv;
}
// texte riche (cleanHTML) → paragraphes de PptxGenJS (gras, italique, souligné, surlignage, listes)
function htmlRuns(html, base) {
  const out = [], root = document.createElement('div'); root.innerHTML = cleanHTML(html || '');
  const HL = { gelb: 'F5C300', blau: '29B8D8', gruen: '8CC63F', orange: 'F07D00', pink: 'E8507A' };
  let para = [];
  const flush = opt => { if (!para.length) para.push({ text: '', options: {} }); para.forEach(r => { r.options = Object.assign({ align: 'left' }, base, r.options, opt || {}); }); para[para.length - 1].options.breakLine = true; out.push(...para); para = []; };
  (function walk(n, st, lst) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' '); if (t.trim() || para.length) para.push({ text: t, options: Object.assign({}, st) }); continue; }
      if (c.nodeType !== 1) continue;
      const tg = c.tagName.toLowerCase(), s2 = Object.assign({}, st);
      if (tg === 'b' || tg === 'strong' || tg === 'th') s2.bold = true;
      if (tg === 'i' || tg === 'em') s2.italic = true;
      if (tg === 'u') s2.underline = { style: 'sng' };
      const cls = typeof c.className === 'string' ? c.className : '', hl = (cls.match(/hl-(\w+)/) || [])[1] || (/(^| )hl( |$)/.test(cls) ? 'gelb' : ''); if (hl && HL[hl]) s2.highlight = HL[hl];
      const fz = (cls.match(/(^| )fs-(s|m|l|xl)( |$)/) || [])[2], bf = (base && base.fontSize) || 18;
      if (fz) s2.fontSize = Math.round(bf * TX_FS[fz]);
      if (tg === 'h2' || tg === 'h3') { s2.bold = true; s2.fontSize = Math.round(bf * TX_H[tg]); }
      if (tg === 'br') { flush(lst ? { bullet: lst === 'ol' ? { type: 'number' } : true } : null); continue; }
      if (tg === 'ul' || tg === 'ol') { if (para.length) flush(); walk(c, s2, tg); continue; }
      if (tg === 'li') { if (para.length) flush(); walk(c, s2, lst); flush({ bullet: lst === 'ol' ? { type: 'number' } : true, indentLevel: 0 }); continue; }
      if (tg === 'td' || tg === 'th') { walk(c, s2, lst); para.push({ text: '\t', options: {} }); continue; }
      if (tg === 'div' || tg === 'p' || tg === 'tr' || tg === 'h2' || tg === 'h3') { if (para.length) flush(); walk(c, s2, lst); if (para.length) flush(); continue; }
      walk(c, s2, lst);
    }
  })(root, {}, null);
  if (para.length) flush();
  while (out.length && !out[out.length - 1].text.trim() && out.length > 1 && out[out.length - 2].options.breakLine) out.pop();
  return out.length ? out : [{ text: '', options: base }];
}
const wdTokStr = f => String(f).replace(/[\p{L}]/gu, '_ ').trim();
// contenu modifiable d'un outil : { title, paras } ou { title, table }, + notes (solutions)
function expNative(wd) {
  const st = wd.state || {}, T0 = T('w_' + wd.type);
  if (wd.type === 'text') return { title: T0, html: st.html || '', size: st.size || 26 };
  if (wd.type === 'plan') { const it = (st.items || []).map(x => String(x.t || '')).filter(Boolean); if (!it.length && !st.title) return null; return { title: st.title || T0, lines: it.map(t => (st.mode === 'check' ? '☐ ' : '') + t), bullets: st.mode !== 'check' }; }
  if (wd.type === 'flash') {
    const L = st.listId && listById(st.listId), C = listCards(L ? L.text : st.text).slice(0, 40); if (!C.length) return null;
    return { title: (L ? L.name : '') || T0, table: [[T('expFront'), T('expBack')], ...C.map(c => [c.f, c.b || ''])], head: true };
  }
  if (wd.type === 'exo') {
    const L = st.listId && listById(st.listId), src = L ? L.text : ((st.texts && st.texts[st.kind]) || st.text || ''); if (!src.trim()) return null;
    const title = T('exo_' + st.kind) || T0, lines = src.split('\n').map(l => l.trim()), full = lines.filter(Boolean), notes = T('exoSol') + ' :\n' + src;
    const pairs = () => full.map(l => { const m = l.split(/\s*;\s*/); return [m[0], m.slice(1).join(' ; ')]; });
    const hole = s => s.replace(/\*([^*]+)\*/g, '________');
    switch (st.kind) {
      case 'gap': return { title, lines: full.map(hole), notes };
      case 'order': return { title, lines: full.some(l => l.includes('|')) ? full.map(l => shuffleCopy(l.split(/\s*\|\s*/)).join('  /  ')) : full.length > 1 ? shuffleCopy(full).map((l, i) => `${i + 1}. ${l}`) : [shuffleCopy(full[0].split(/\s+/)).join('  /  ')], notes };
      case 'qcm': { const ln = []; src.split(/\n\s*\n/).forEach((bk, q) => { const r = bk.split('\n').map(x => x.trim()).filter(Boolean); if (!r.length) return; ln.push({ t: `${q + 1}. ${r[0]}`, b: true }); r.slice(1).forEach(o => ln.push('☐ ' + o.replace(/^\*\s*/, ''))); ln.push(''); }); return { title, lines: ln, notes }; }
      case 'table': return { title, table: full.map(l => l.split(/\s*;\s*/).map(c => /^\*.*\*$/.test(c) ? '' : c)), head: true, notes };
      case 'matrix': { const r = full.map(l => l.split(/\s*;\s*/)); return { title, table: r.map((c, i) => i === 0 ? c : [c[0], ...r[0].slice(1).map(() => '☐')]), head: true, notes }; }
      case 'match': case 'memory': { const P = pairs(), R = shuffleCopy(P.map(x => x[1])); return { title, table: P.map((x, i) => [x[0], R[i]]), notes }; }
      case 'quiz': return { title, table: pairs().map(x => [x[0], '']), notes };
      case 'search': { const W = pairs().map(x => ({ a: String(x[0]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''), f: x[0], clue: x[1] })).filter(w => w.a.length >= 2 && w.a.length <= 15), L = searchLayout(W, !!st.sdiag); return { title, table: Array.from({ length: L.n }, (_, r) => [...L.g.slice(r * L.n, r * L.n + L.n)]), lines: L.words.map(w => '☐ ' + (W[w.i].clue || W[w.i].f)), notes }; }
      case 'cross': return { title, table: pairs().map(x => [x[1] || '', x[0].replace(/\S/g, '_ ').trim()]), notes };
      case 'audio': case 'video': { const ln = []; src.split(/\n\s*\n/).forEach(bk => { const r = bk.split('\n').map(x => x.trim()).filter(Boolean); if (!r.length) return; if (/^fichier:/.test(r[0])) { r.shift(); if (!r.length) return; } if (/^https?:/.test(r[0])) { ln.push(r.shift()); ln.push(''); } if (!r.length) return; ln.push({ t: r[0], b: true }); r.slice(1).forEach(o => ln.push(o.startsWith('=') ? '________' : '☐ ' + o.replace(/^\*\s*/, ''))); ln.push(''); }); return { title, lines: ln, notes }; }
      case 'pins': return { title, lines: [pairs().map(x => x[0]).join('  ·  ')], notes: null };
      case 'wordle': return { title, lines: pairs().map(x => (x[1] ? x[1] + '   ' : '') + wdTokStr(x[0])), notes };
      case 'sketch': return { title, lines: pairs().map(x => x[0]), notes: null };
      case 'hangman': return { title, lines: pairs().map(x => x[0].replace(/\S/g, '_ ').trim() + (x[1] ? `   (${x[1]})` : '')), notes };
      case 'group': { const B = src.split(/\n\s*\n/).map(b => b.split('\n').map(x => x.trim()).filter(Boolean)).filter(b => b.length); return { title, lines: [shuffleCopy(B.flatMap(b => b.slice(1))).join('  ·  '), ''], table: [B.map(b => b[0]), B.map(() => ''), B.map(() => '')], head: true, notes }; }
    }
  }
  return null;
}
// capture des pages : chaque page est affichée tour à tour, chaque outil photographié (html2canvas)
async function expCapture(ids, needAll, onStep) {
  const h2c = await loadVendor('html2canvas.min.js', 'html2canvas');
  const keepCur = S.current, keepOpened = S.pages.map(p => p.opened), res = [];
  document.body.classList.add('exp-cap');
  try {
    for (let n = 0; n < ids.length; n++) {
      const i = S.pages.findIndex(p => p.id === ids[n]); if (i < 0) continue;
      onStep && onStep(n + 1, ids.length);
      S.current = i; renderBoard(); board.style.setProperty('--z', 1); await sleep(450);
      const p = S.pages[i], items = [];
      for (const wd of p.widgets.slice().sort((a, b) => (a.z || 0) - (b.z || 0))) {
        const nat = needAll ? null : expNative(wd), m = mounted.get(wd.id); let img = null;
        if (!nat && m) {
          if (wd.type === 'image' && /^data:image\//.test(wd.state.src || '')) { const im = new Image(); im.src = wd.state.src; try { await im.decode(); img = { src: wd.state.src, w: im.naturalWidth, h: im.naturalHeight }; } catch (e) { } }
          if (!img) try { const cv = await h2c(m.el, { backgroundColor: null, scale: 2, useCORS: true, logging: false }); img = { src: cv.toDataURL('image/png'), w: cv.width, h: cv.height, cv }; } catch (e) { console.warn('capture', e); }
        }
        items.push({ wd, nat, img });
      }
      res.push({ p, i, name: pageName(p, i), items });
    }
  } finally {
    document.body.classList.remove('exp-cap'); S.pages.forEach((p, j) => { if (keepOpened[j] === undefined) delete p.opened; else p.opened = keepOpened[j]; });
    S.current = Math.min(keepCur, S.pages.length - 1); renderBoard(); renderTabs(); save();
  }
  return res;
}
// position de chaque outil sur la diapo (pouces) : même disposition que sur le tableau
function expLayout(pg) {
  const p = pg.p, r = p.ref && p.ref.w > 50 ? p.ref : (() => { const b = boardBox(); return { w: b.W, h: b.H }; })();
  const W0 = Math.max(r.w, ...p.widgets.map(w => w.x + w.w)), H0 = Math.max(r.h, ...p.widgets.map(w => w.y + w.h));
  const X0 = .45, Y0 = 1.15, AW = EXP_W - .9, AH = EXP_H - 1.45, k = Math.min(AW / W0, AH / H0), ox = X0 + (AW - W0 * k) / 2;
  return { k, box: wd => ({ x: ox + Math.max(0, wd.x) * k, y: Y0 + Math.max(0, wd.y) * k, w: wd.w * k, h: wd.h * k }) };
}
const fitIn = (b, w, h) => { const s = Math.min(b.w / w, b.h / h); return { x: b.x + (b.w - w * s) / 2, y: b.y + (b.h - h * s) / 2, w: w * s, h: h * s }; };
function expWait(on) {
  let n = $('#expWait'); if (!on) { if (n) n.remove(); return; }
  if (!n) { n = h(`<div class="exp-wait" id="expWait" role="status" aria-live="polite"><div class="empty-card"><b></b></div></div>`); document.body.appendChild(n); }
  $('b', n).textContent = on;
}
async function exportPptx(ids, opt) {
  opt = opt || {}; ids = (ids || []).filter(id => S.pages.some(p => p.id === id)); if (!ids.length) return false;
  try {
    expWait(T('expWorking'));
    const Pptx = await loadVendor('pptxgen.bundle.js', 'PptxGenJS');
    const pages = await expCapture(ids, false, (n, m) => expWait(`${T('expWorking')} ${n} / ${m}`));
    const pptx = new Pptx(); pptx.layout = 'LAYOUT_WIDE'; pptx.title = opt.name || pages[0].name; pptx.theme = { headFontFace: EXP_FONT, bodyFontFace: EXP_FONT };
    for (const pg of pages) {
      const s = pptx.addSlide(), p = pg.p, dark = EXP_DARK.has(p.bg), L = expLayout(pg);
      if (p.bg === 'image' && p.bgImg) s.background = { data: p.bgImg };
      else if (p.book || TRAME_BGS.includes(p.bg)) s.background = { data: expBgCanvas(p, 1600, 900).toDataURL('image/png') };
      else s.background = { color: EXP_BG[p.bg] || 'FFFFFF' };
      s.addText(pg.name, { x: .45, y: .3, w: EXP_W - .9, h: .6, fontFace: EXP_FONT, fontSize: 28, bold: true, color: dark ? 'FFFFFF' : '88004A', valign: 'bottom', margin: 0 });
      s.addShape(pptx.ShapeType.rect, { x: .45, y: .95, w: 1.4, h: .07, fill: { color: dark ? 'FFFFFF' : '88004A' }, line: { type: 'none' } });
      const notes = [];
      for (const it of pg.items) {
        const b = L.box(it.wd);
        if (it.nat && it.wd.type === 'text' && it.wd.state.onTrame) { const fs = Math.max(8, Math.min(40, (it.wd.state.size || 22) * L.k * 72)); s.addText(htmlRuns(it.nat.html, { fontFace: EXP_FONT, fontSize: fs, color: '000000' }), { x: b.x, y: b.y, w: b.w, h: b.h, valign: 'top', fit: 'shrink', margin: 2 }); continue; }
        if (it.nat) {
          const col = EXP_HEX[it.wd.color] || 'B2B2B2', hh = Math.min(.42, Math.max(.26, b.h * .14)), fs = Math.max(8, Math.min(28, (it.nat.size || 22) * L.k * 72));
          s.addShape(pptx.ShapeType.roundRect, { x: b.x, y: b.y, w: b.w, h: b.h, fill: { color: 'FFFFFF' }, line: { color: col, width: 2.5 }, rectRadius: .12 });
          s.addText(it.nat.title, { x: b.x, y: b.y, w: b.w, h: hh, fill: { color: col }, color: it.wd.color === 'rot' ? 'FFFFFF' : '000000', fontFace: EXP_FONT, fontSize: Math.max(9, Math.min(16, hh * 34)), bold: true, margin: [0, 8, 0, 8], valign: 'middle' });
          const cb = { x: b.x + .08, y: b.y + hh + .06, w: b.w - .16, h: b.h - hh - .12 }, base = { fontFace: EXP_FONT, fontSize: fs, color: '000000' };
          let ty = cb.y, th = cb.h;
          if (it.nat.html !== undefined) s.addText(htmlRuns(it.nat.html, base), { x: cb.x, y: cb.y, w: cb.w, h: cb.h, valign: 'top', fit: 'shrink', margin: 4 });
          if (it.nat.lines) {
            const lfs = Math.max(8, Math.min(24, (cb.h * 72) / Math.max(4, it.nat.lines.length * 1.6 + (it.nat.table ? it.nat.table.length * 1.8 : 0))));
            const runs = it.nat.lines.map(l => ({ text: typeof l === 'string' ? l : l.t, options: Object.assign({}, base, { fontSize: lfs, bold: typeof l === 'object' && l.b, breakLine: true }, it.nat.bullets ? { bullet: true } : {}) }));
            const lh = it.nat.table ? Math.min(cb.h * .45, (it.nat.lines.length * 1.5 * lfs) / 72 + .1) : cb.h;
            s.addText(runs, { x: cb.x, y: cb.y, w: cb.w, h: lh, valign: 'top', fit: 'shrink', margin: 4 }); ty = cb.y + lh; th = cb.h - lh;
          }
          if (it.nat.table) {
            const rows = it.nat.table, nc = Math.max(...rows.map(r => r.length)), tfs = Math.max(7, Math.min(20, (th * 72) / (rows.length * 1.9)));
            s.addTable(rows.map((r, ri) => Array.from({ length: nc }, (_, ci) => ({ text: String(r[ci] ?? ''), options: ri === 0 && it.nat.head ? { bold: true, fill: { color: 'DADADA' } } : {} }))),
              { x: cb.x, y: ty, w: cb.w, colW: Array(nc).fill(cb.w / nc), fontFace: EXP_FONT, fontSize: tfs, color: '000000', border: { type: 'solid', color: '878787', pt: .75 }, margin: .04, valign: 'middle', rowH: Math.min(.5, th / rows.length) });
          }
          if (it.nat.notes) notes.push(`${it.nat.title}\n${it.nat.notes}`);
        } else if (it.img) { const f = fitIn(b, it.img.w, it.img.h); s.addImage({ data: it.img.src, x: f.x, y: f.y, w: f.w, h: f.h }); }
      }
      if (notes.length) s.addNotes(notes.join('\n\n'));
    }
    await pptx.writeFile({ fileName: expFile(opt.name || pages[0].name) + '.pptx' });
    return true;
  } catch (e) { console.error(e); alertBox(T('expErr')); return false; }
  finally { expWait(false); }
}
async function exportPdfPages(ids, opt) {
  opt = opt || {}; ids = (ids || []).filter(id => S.pages.some(p => p.id === id)); if (!ids.length) return false;
  try {
    expWait(T('expWorking'));
    const J = await loadVendor('jspdf.umd.min.js', 'jspdf');
    const pages = await expCapture(ids, true, (n, m) => expWait(`${T('expWorking')} ${n} / ${m}`));
    const doc = new J.jsPDF({ orientation: 'landscape', unit: 'in', format: [EXP_W, EXP_H], compress: true });
    const PX = 150, CW = Math.round(EXP_W * PX), CH = Math.round(EXP_H * PX);
    for (let n = 0; n < pages.length; n++) {
      const pg = pages[n], p = pg.p, L = expLayout(pg), cv = expBgCanvas(p, CW, CH), g = cv.getContext('2d');
      if (p.bg === 'image' && p.bgImg) { const im = new Image(); im.src = p.bgImg; try { await im.decode(); const s = Math.max(CW / im.naturalWidth, CH / im.naturalHeight); g.drawImage(im, (CW - im.naturalWidth * s) / 2, (CH - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); } catch (e) { } }
      const dark = EXP_DARK.has(p.bg); g.fillStyle = dark ? '#fff' : '#88004A'; g.font = `700 ${Math.round(.42 * PX)}px "${EXP_FONT}", Verdana, sans-serif`; g.textBaseline = 'alphabetic';
      g.fillText(pg.name, .45 * PX, .85 * PX, (EXP_W - .9) * PX); g.fillRect(.45 * PX, .95 * PX, 1.4 * PX, .07 * PX);
      for (const it of pg.items) { if (!it.img) continue; const f = fitIn(L.box(it.wd), it.img.w, it.img.h); const im = it.img.cv || await (async () => { const x = new Image(); x.src = it.img.src; await x.decode(); return x; })(); g.drawImage(im, f.x * PX, f.y * PX, f.w * PX, f.h * PX); }
      if (n) doc.addPage([EXP_W, EXP_H], 'landscape');
      doc.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, EXP_W, EXP_H);
    }
    doc.save(expFile(opt.name || pages[0].name) + '.pdf');
    return true;
  } catch (e) { console.error(e); alertBox(T('expErr')); return false; }
  finally { expWait(false); }
}
// fenêtre « Exporter » : pages du cours à cocher, puis PowerPoint ou PDF
const SHARE_EXT = '.didac'; // version neutre : '.tableau' (_build.py)
function exportDlg(courseId, pre) {
  pre = pre || {};
  const L = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === courseId), c = courseById(courseId);
  const on = (p, i) => pre.ids ? pre.ids.includes(p.id) : (i === S.current || L.length <= 12);
  openDlg(`<h2>${T('expTitle')}</h2><p class="lbl-s" style="margin-top:0">${T('expHint')}</p>
    <div class="sh-pages">${L.map(({ p, i }) => `<label class="chk"><input type="checkbox" data-pid="${p.id}" ${on(p, i) ? 'checked' : ''}> ${esc(pageName(p, i))}</label>`).join('')}</div>
    ${SPACE ? '' : `<p class="lbl-s" style="margin:0">${T('expFileHint').replace('{ext}', SHARE_EXT)}</p>`}
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button>${SPACE ? '' : `<button class="btn btn--ghost" data-x="file">${SHARE_EXT} ↓</button>`}<button class="btn btn--ghost" data-x="pdf">PDF ↓</button><button class="btn" data-x="pptx">PowerPoint ↓</button></div>`, body => {
    body.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return;
      const ids = [...body.querySelectorAll('[data-pid]:checked')].map(x => x.dataset.pid); if (!ids.length) return;
      if (b.dataset.x === 'file') { const title = pre.title || (c ? courseName(c) : T('sharedActivity')), idx = ids.map(id => S.pages.findIndex(p => p.id === id)).filter(i => i >= 0);
        const pkg = buildShare(idx, { from: 'prof', title, ro: false }); closeDlg(); addMedia(pkg).then(pk => download(`${title.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'cours'}${SHARE_EXT}`, JSON.stringify(pk), 'application/json')); toast(T('expFileDone').replace('{ext}', SHARE_EXT)); return; }
      const name = ids.length > 1 && c ? courseName(c) : ''; closeDlg();
      (b.dataset.x === 'pptx' ? exportPptx : exportPdfPages)(ids, { name }); };
  });
}

/* =====================================================================
   PAGES ET WIDGETS À L'ÉCRAN
   ===================================================================== */
const board = $('#board');
board.addEventListener('scroll', () => { if (!PH) board.scrollTop = 0; board.scrollLeft = 0; }); // téléphone : la colonne défile vers le bas
const mounted = new Map(); // id → { el, cleanup }
const page = () => S.pages[S.current] || S.pages[0];
const pageName = (p, i) => p.name || `${T('page')} ${S.pages.filter((x, j) => j <= i && x.course === p.course).length || i + 1}`;

/* ---------- Onglets + catalogue des pages ----------
   Barre : pages épinglées + 3 dernières ouvertes + page active. Toutes les pages : catalogue avec recherche. */
const MAX_AUTO_PIN = 8;
const isPinned = p => p.pinned !== false;
const curCourse = () => (S.pages[S.current] || S.pages[0] || {}).course || (S.courses[0] || {}).id;
const courseById = id => S.courses.find(c => c.id === id);
const courseName = c => c ? (c.name || T('defaultCourse')) : '';
function newPage(name, course) {
  course = course || curCourse();
  const p = { id: uid(), name: name || '', bg: 'blanc', widgets: [], created: Date.now(), course };
  p.pinned = S.pages.filter(x => x.course === course && isPinned(x)).length < MAX_AUTO_PIN;
  S.pages.push(p); return p;
}
function tabVisible(p, i) { return isPinned(p) || i === S.current || (S.recent || []).includes(p.id); }
const CAT_SVG = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="currentColor"><rect x="1" y="1" width="7.5" height="7.5" rx="1.5"/><rect x="11.5" y="1" width="7.5" height="7.5" rx="1.5"/><rect x="1" y="11.5" width="7.5" height="7.5" rx="1.5"/><rect x="11.5" y="11.5" width="7.5" height="7.5" rx="1.5"/></svg>';
const SIDE_SVG = '<svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="2" y="3" width="16" height="14" rx="2.5"/><path d="M7.5 3v14"/></svg>';
/* volet des pages à gauche : épinglées (ordre des pages) puis les autres (ouvertes récemment), filtre rapide */
/* v1.64 : chapitres (2e niveau dans un cours). course.chaps = [{ id, name, open }], page.chap = id du chapitre.
   Les pages d'un cours restent rangées dans S.pages dans l'ordre des chapitres (Précédente / Suivante, export, partage). */
const chapsOf = c => (c && Array.isArray(c.chaps)) ? c.chaps : [];
/* Tony (5.12) : tout replié par défaut, chapitres ET « Sans chapitre ». Ce qui est déplié vaut pour la séance, pas enregistré. */
const CH_OPEN = new Set(), chKey = (cid, hid) => cid + '|' + (hid || '_none');
const chOpen = (cid, hid) => CH_OPEN.has(chKey(cid, hid));
function moveChap(cid, src, dst, after) { const c = courseById(cid), L = chapsOf(c), a = L.find(h => h.id === src), b = L.find(h => h.id === dst); if (!a || !b || a === b) return; moveIn(L, L.indexOf(a), b, after); orderChaps(cid); save(); renderTabs(); if (HOME) renderHome(); }
const chFlip = (cid, hid) => { const k = chKey(cid, hid); if (CH_OPEN.has(k)) CH_OPEN.delete(k); else CH_OPEN.add(k); };
function pageToChap(pid, hid) { const p = S.pages.find(x => x.id === pid); if (!p) return; if (hid) p.chap = hid; else delete p.chap; orderChaps(p.course); CH_OPEN.add(chKey(p.course, hid)); save(); renderTabs(); if (HOME) renderHome(); toast(T('chapMoved').replace('{c}', hid ? (chapsOf(courseById(p.course)).find(h => h.id === hid) || {}).name || '' : T('chapNone'))); }
function orderChaps(cid) {
  const c = courseById(cid), L = chapsOf(c); const curId = (S.pages[S.current] || {}).id;
  const idx = S.pages.map((p, i) => i).filter(i => S.pages[i].course === cid); if (!idx.length) return;
  const rank = p => { const k = L.findIndex(h => h.id === p.chap); if (k < 0) { delete p.chap; return L.length; } return k; };
  const mine = idx.map(i => S.pages[i]).map((p, j) => ({ p, j, r: rank(p) })).sort((a, b) => a.r - b.r || a.j - b.j).map(x => x.p);
  idx.forEach((i, k) => { S.pages[i] = mine[k]; });
  S.current = Math.max(0, S.pages.findIndex(p => p.id === curId));
}
const todayChap = () => T('chapDay').replace('{d}', new Date().toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' }));
function addChap(cid, name) {
  const c = courseById(cid); if (!c) return null; c.chaps = chapsOf(c);
  const h = { id: uid(), name: String(name || '').slice(0, 80) || `${T('chapter')} ${c.chaps.length + 1}` }; c.chaps.push(h); CH_OPEN.add(chKey(cid, h.id)); return h;
}
function chapMenu(cid, hid) {
  const c = courseById(cid), L = chapsOf(c), k = L.findIndex(h => h.id === hid), h = L[k]; if (!h) return;
  const n = S.pages.filter(p => p.course === cid && p.chap === hid).length;
  openDlg(`<h2>${T('chapter')}</h2>
    <label class="field"><span>${T('chapName')}</span><input class="inp" id="chName" maxlength="80" value="${esc(h.name)}"></label>
    <div class="row"><button class="btn btn--ghost btn--s" data-m="today">${esc(todayChap())}</button></div>
    <label class="field"><span>${T('chapDate')}</span><input class="inp" type="date" id="chDate" value="${esc(h.date || '')}"></label>
    <div class="row"><button class="btn btn--ghost btn--s" data-m="next">${T('chapNext')}</button><button class="btn btn--ghost btn--s" data-m="nodate">${T('chapNoDate')}</button></div><p class="lbl-s ch-err" id="chErr" role="alert"></p>
    <div class="pg-sec"><h3>${T('pgSecShare')}</h3><div class="pg-main">
        <button class="pg-big" data-m="share" ${n ? '' : 'disabled'}><b>${T('share')} ↗</b><span>${T('chapShareSub')}</span></button>
        <button class="pg-big" data-m="export" ${n ? '' : 'disabled'}><b>${T('expBtn')} ↓</b><span>${T('chapExpSub').replace('{ext}', SHARE_EXT)}</span></button></div></div>
    <div class="pg-sec"><h3>${T('pgSecOrg')}</h3><div class="row">
      <button class="btn btn--ghost btn--s" data-m="addp">+ ${T('addPage')}</button></div><p class="lbl-s" style="margin:6px 0 0">${T('bookDragHint')}</p></div>
    <div class="pg-sec pg-danger"><h3>${T('pgSecDanger')}</h3><p class="lbl-s" style="margin:0 0 6px">${T('chapDelHint').replace('{n}', n)}</p><div class="row"><button class="btn btn--black btn--s" data-m="del">${T('chapDel')}</button></div></div>
    <div class="row row--end"><button class="btn" data-m="ok">${T('ok')}</button></div>`, body => {
    const inp = $('#chName', body); inp.focus(); inp.select();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-m=ok]', body).click(); } };
    body.onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
      if (m === 'today') { inp.value = todayChap(); $('#chDate', body).value = isoOf(new Date()); inp.focus(); return; }
      if (m === 'next') { const d = nextLessonOf(c); $('#chErr', body).textContent = d ? '' : T('chapNoNext'); if (d) $('#chDate', body).value = d; return; }
      if (m === 'nodate') { $('#chDate', body).value = ''; return; }
      h.name = inp.value.trim().slice(0, 80) || h.name;
      const dv = $('#chDate', body).value; if (/^\d{4}-\d{2}-\d{2}$/.test(dv)) h.date = dv; else delete h.date; window.dispatchEvent(new Event('didac-prof'));
      if (m === 'share' || m === 'export') { closeDlg(); save(); renderTabs(); const ids = S.pages.filter(p => p.course === cid && p.chap === hid).map(p => p.id); (m === 'share' ? shareDlg : exportDlg)(cid, { ids, title: h.name }); return; }
      if (m === 'del') { c.chaps = L.filter(x => x !== h); S.pages.forEach(p => { if (p.chap === hid) delete p.chap; }); }
      if (m === 'addp') { const np = newPage('', cid); np.chap = hid; CH_OPEN.add(chKey(cid, hid)); orderChaps(cid); S.current = S.pages.indexOf(np); renderBoard(); }
      orderChaps(cid); closeDlg(); save(); renderTabs();
    };
  });
}
let SIDE_ALL = false; // volet : « Tous les cours » (session) ; par défaut, seulement le cours ouvert
function renderTabs() {
  const tabs = $('#tabs'), qIn = $('#sideQ');
  const words = fold(qIn.value).split(/\s+/).filter(Boolean);
  const match = (p, i) => { if (!words.length) return true; const t = pageText(p) + ' ' + fold(pageName(p, i)); return words.every(w => t.includes(w)); };
  const cc = curCourse(), mine = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === cc);
  const all = mine.filter(({ p, i }) => match(p, i));
  const elsewhere = words.length ? S.pages.map((p, i) => ({ p, i })).filter(({ p, i }) => p.course !== cc && match(p, i)) : [];
  const pin = all.filter(({ p }) => isPinned(p)), other = all.filter(({ p }) => !isPinned(p)).sort((a, b) => (b.p.opened || 0) - (a.p.opened || 0));
  const row = ({ p, i }) => `<div class="side-row" ${p.course === cc && !words.length ? `data-pid="${p.id}" data-tgt="1"` : ''}>${p.course === cc && !words.length ? `<span class="grip" title="${T('reorderHint')}" aria-hidden="true">⠿</span>` : ''}<button class="tab ${isPinned(p) ? '' : 'tab--tmp'}" aria-current="${i === S.current ? 'page' : 'false'}" data-i="${i}" title="${T('tabHint')}">${esc(pageName(p, i))}${p.course !== cc ? `<small class="side-crs">${esc(courseName(courseById(p.course)))}</small>` : ''}</button>`
    + `<button class="side-pin" data-pin="${i}" aria-pressed="${isPinned(p)}" title="${isPinned(p) ? T('unpinTab') : T('pinTab')}" aria-label="${isPinned(p) ? T('unpinTab') : T('pinTab')} : ${esc(pageName(p, i))}">${isPinned(p) ? '★' : '☆'}</button></div>`;
  const ccChaps = words.length ? [] : chapsOf(courseById(cc)), canEdit = !STUDENT || SPACE, curP = S.pages[S.current];
  const inCh = ({ p }) => ccChaps.some(h => h.id === p.chap);
  const chapHtml = ccChaps.map(h => { const P = all.filter(({ p }) => p.chap === h.id), open = chOpen(cc, h.id) || (curP && curP.chap === h.id && curP.course === cc);
    return `<div class="ch-h ${open ? 'is-open' : ''}" data-ch="${h.id}" data-chdrop="${h.id}" ${canEdit ? 'data-tgt="1"' : ''}>${canEdit ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}<button class="ch-tog" data-chtog="${h.id}" aria-expanded="${open}"><span class="ch-car" aria-hidden="true">${open ? '▾' : '▸'}</span><span class="ch-n">${esc(h.name)}</span><span class="ch-c">${P.length}</span></button>${canEdit ? `<button class="ch-more" data-chm="${h.id}" title="${T('chapter')}" aria-label="${T('chapter')} : ${esc(h.name)}">⋯</button>` : ''}</div>`
      + (open ? `<div class="ch-pages">${P.length ? P.map(row).join('') : `<p class="lbl-s ch-empty">${T('chapEmpty')}</p>`}</div>` : ''); }).join('');
  // avec des chapitres, les pages sans chapitre gardent l'ordre choisi (glisser) au lieu de « récemment ouvertes »
  const pinR = ccChaps.length ? all.filter(x => !inCh(x)) : pin, otherR = ccChaps.length ? [] : other;
  const looseN = pinR.length + otherR.length, looseOpen = !ccChaps.length || chOpen(cc, '') || (curP && curP.course === cc && !inCh({ p: curP }));
  const UN = curP && curP.course === cc && !words.length && !SIDE_ALL ? unitAt(S.current) : null;
  if (UN && UN.u >= 0) { const { U, u } = UN, cu = U[u], h0 = ccChaps.find(h => h.id === cu.id);
    tabs.innerHTML = (U.length > 1 || h0 ? `<div class="ch-unit"><button class="ch-ub" data-unit="-1" ${u > 0 ? '' : 'disabled'} aria-label="${T('unitPrev')}" title="${u > 0 ? esc(U[u - 1].name) : ''}">‹</button>
        <b class="ch-un">${esc(cu.name || courseName(courseById(cc)))}</b>${h0 && canEdit ? `<button class="ch-more" data-chm="${h0.id}" aria-label="${T('chapter')} : ${esc(h0.name)}">⋯</button>` : ''}
        <button class="ch-ub" data-unit="1" ${u < U.length - 1 ? '' : 'disabled'} aria-label="${T('unitNext')}" title="${u < U.length - 1 ? esc(U[u + 1].name) : ''}">›</button></div>` : '')
      + `<div class="ch-pages ch-pages--unit" ${h0 ? `data-chdrop="${h0.id}"` : ''}>${cu.idx.map(i => row({ p: S.pages[i], i })).join('')}</div>`
      + (ccChaps.length ? `<button class="btn btn--ghost btn--s ch-all" data-act="sideAll">${T('unitAll')}</button>` : '')
      + (canEdit && cc ? `<button class="btn btn--ghost btn--s ch-add" data-act="addChap">+ ${T('chapAdd')}</button>` : '');
  } else tabs.innerHTML = (SIDE_ALL && ccChaps.length && !words.length ? `<button class="btn btn--ghost btn--s ch-all" data-act="sideUnit">‹ ${T('unitOnly')}</button>` : '') + chapHtml + (ccChaps.length && looseN ? `<div class="ch-h ch-h--none" data-chdrop=""><button class="ch-tog" data-chtog="" aria-expanded="${looseOpen}"><span class="ch-car" aria-hidden="true">${looseOpen ? '▾' : '▸'}</span><span class="ch-n">${T('chapNone')}</span><span class="ch-c">${looseN}</span></button></div>` : '')
    + (looseOpen ? (ccChaps.length ? '<div class="ch-pages">' : '') + (pinR.length ? `${ccChaps.length ? '' : `<h3 class="side-h">${T('pinnedPages')}</h3>`}${pinR.map(row).join('')}` : '')
    + (otherR.length ? `<h3 class="side-h">${T('otherPages')}</h3>${otherR.map(row).join('')}` : '') + (ccChaps.length ? '</div>' : '') : '')
    + (canEdit && !words.length && cc ? `<button class="btn btn--ghost btn--s ch-add" data-act="addChap">+ ${T('chapAdd')}</button>` : '')
    + (elsewhere.length ? `<h3 class="side-h">${T('otherCourses')}</h3>${elsewhere.map(row).join('')}` : '')
    + (all.length || elsewhere.length ? '' : `<p class="lbl-s side-none">${T('noPageFound')}</p>`);
  $('#sideTitle').textContent = `${T('pagesTitle')} (${UN && UN.u >= 0 ? UN.U[UN.u].idx.length : mine.length})`;
  renderPath(curP);
  const ccObj = courseById(cc), stu = ccObj && ccObj.shared && ccObj.shared.from === 'prof';
  $('#sideShare').innerHTML = stu ? `${T('sendBack')} ↩` : `${T('share')} ↗`; $('#sideShare').classList.toggle('btn--ghost', !stu);
  const sc = $('#sideCourse'); sc.setAttribute('aria-label', T('course'));
  sc.innerHTML = S.courses.map(c => `<option value="${c.id}" ${c.id === cc ? 'selected' : ''}>${esc(courseName(c))}</option>`).join('') + `<option value="__new">+ ${T('newCourse')}</option>`;
  const cur = tabs.querySelector('[aria-current=page]'); if (cur) cur.scrollIntoView({ block: 'nearest' });
}
// chemin de la page ouverte en haut du volet : Matière › Cours › Page n / N (sans libellé ; chaque mot ramène à l'accueil, au bon endroit)
function renderPath(p) {
  let el = $('#sidePath'); if (!el) { el = h('<nav class="side-path" id="sidePath"></nav>'); $('#sideTitle').before(el); }
  const c = p && courseById(p.course); if (!c || HOME) { el.hidden = true; return; }
  const L = chapsOf(c), ch = L.find(x => x.id === p.chap), P = S.pages.filter(q => q.course === c.id), Q = ch ? P.filter(q => q.chap === ch.id) : L.length ? P.filter(q => !L.some(x => x.id === q.chap)) : P;
  // pathLabel (Mon cahier) : nom de la matière, ou [matière, leçon du prof] quand la page vient d'une leçon rangée dans une matière
  let mat = (typeof window.DidacApp.pathLabel === 'function' && window.DidacApp.pathLabel(c)) || courseName(c), les = '';
  if (Array.isArray(mat)) [mat, les] = mat;
  const chL = ch ? ch.name : L.length ? T('chapNone') : '', sep = '<span aria-hidden="true">›</span>';
  el.hidden = false; el.setAttribute('aria-label', [mat, les, chL].filter(Boolean).join(' › '));
  el.innerHTML = `<button type="button" data-path="mat">${esc(mat)}</button>${les ? `${sep}<button type="button" data-path="chap">${esc(les)}</button>` : ''}${chL ? `${sep}<button type="button" data-path="chap">${esc(chL)}</button>` : ''}<span aria-hidden="true">›</span><span class="side-path-p">${T('page')} ${Math.max(1, Q.indexOf(p) + 1)} / ${Q.length || 1}</span>`;
  el.onclick = e => { const b = e.target.closest('[data-path]'); if (!b) return; pathGo(p, b.dataset.path === 'chap'); };
}
// ramène à la matière de la page (et à son cours) sur l'accueil ; la page élève (Mon cahier) répond à l'évènement 'page-path'
function pathGo(p, toChap) {
  const c = p && courseById(p.course); if (!c) return;
  const ev = new CustomEvent('page-path', { cancelable: true, detail: { course: c.id, chap: toChap === false ? null : (chapsOf(c).some(x => x.id === p.chap) ? p.chap : '') } });
  if (!document.dispatchEvent(ev) || STUDENT || STUDENT_PAGE) return;
  HOME_CRS = c.id; HOME_CH.set(c.id, ev.detail.chap || ''); goHome();
}
function applySide() {
  document.body.classList.toggle('side-hidden', !!S.sideHidden);
  const b = $('#btnSide'); b.innerHTML = `${SIDE_SVG}<span class="lbl">${T('pagesTitle')}</span>`; b.title = T('toggleSide'); b.setAttribute('aria-expanded', String(!S.sideHidden));
  $('#sideHide').innerHTML = '«'; $('#sideHide').title = T('hideSide'); $('#sideHide').setAttribute('aria-label', T('hideSide'));
  $('#sideAdd').textContent = '+ ' + T('addPage'); $('#sideCat').innerHTML = `${CAT_SVG}<span>${T('allPages')}</span>`;
  $('#sideQ').placeholder = T('filterPages'); $('#sideQ').setAttribute('aria-label', T('filterPages')); $('#side').setAttribute('aria-label', T('pagesTitle'));
}
function setSide(hidden) { S.sideHidden = hidden; save(); applySide(); }
// le volet passe par-dessus le tableau : un clic ailleurs le referme
document.addEventListener('pointerdown', e => { if (S.sideHidden || HOME || e.target.closest('#side, #btnSide, dialog')) return; setSide(true); });
$('#btnSide').onclick = () => setSide(!S.sideHidden);
$('#sideHide').onclick = () => setSide(true);
$('#sideQ').addEventListener('input', () => renderTabs());
$('#sideCourse').addEventListener('change', e => { const v = e.target.value; if (v === '__new') { renderTabs(); editCourse(null); } else { $('#sideQ').value = ''; openCourse(v); } });

/* ---------- Réordonner (cours sur l'accueil, pages épinglées du volet) ----------
   Souris : on glisse l'élément entier. Tactile : on glisse la poignée ⠿. Clavier : Alt + flèches.
   Seul l'ordre des listes change, jamais le contenu des pages. */
function makeSortable(box, sel, onDrop, onChap) {
  box.addEventListener('pointerdown', e => {
    const it = e.target.closest(sel); if (!it || !box.contains(it) || e.button) return;
    const grip = e.target.closest('.grip');
    if (!grip && (e.pointerType !== 'mouse' || e.target.closest('input, select, textarea, .side-pin, .crs-edit'))) return;
    if (grip) e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY; let on = false, tgt = null, after = false, chT = null;
    const clear = () => box.querySelectorAll('.drop-b, .drop-a, .drop-ch').forEach(x => x.classList.remove('drop-b', 'drop-a', 'drop-ch'));
    const mv = ev => {
      if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; on = true; it.classList.add('is-drag'); document.body.classList.add('sorting'); }
      ev.preventDefault(); clear(); tgt = null; chT = null;
      if (onChap) { const u = document.elementFromPoint(ev.clientX, ev.clientY), ch = u && u.closest('[data-chdrop]'); if (ch && box.contains(ch)) { chT = ch; ch.classList.add('drop-ch'); return; } }
      for (const x of box.querySelectorAll(sel + '[data-tgt]')) {
        if (x === it) continue; const r = x.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) continue;
        const pd = getComputedStyle(x.parentElement), grid = pd.display.includes('flex') ? pd.flexDirection.startsWith('row') : r.width < box.clientWidth * .8; after = grid ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2;
        tgt = x; x.classList.add(after ? 'drop-a' : 'drop-b'); break;
      }
    };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      clear(); it.classList.remove('is-drag'); document.body.classList.remove('sorting');
      if (!on) return;
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
      addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true), 60);
      if (chT) onChap(it, chT.dataset.chdrop); else if (tgt) onDrop(it, tgt, after);
    };
    addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}
const moveIn = (arr, from, to, after) => { const [x] = arr.splice(from, 1); let j = arr.indexOf(to); arr.splice(after ? j + 1 : j, 0, x); };
function movePage(src, dst, after) {
  const a = S.pages.find(p => p.id === src), b = S.pages.find(p => p.id === dst); if (!a || !b || a === b) return;
  const curId = (S.pages[S.current] || {}).id; a.pinned = true;
  S.pages.forEach((p, i) => { if (p.course === a.course && !p.name) p.name = pageName(p, i); }); // « Page 2 » garde son nom
  moveIn(S.pages, S.pages.indexOf(a), b, after);
  if (b.chap) a.chap = b.chap; else delete a.chap; // glisser une page dans un chapitre l'y range
  S.current = Math.max(0, S.pages.findIndex(p => p.id === curId)); orderChaps(a.course); save(); renderTabs();
}
function moveCourse(src, dst, after) {
  const a = courseById(src), b = courseById(dst); if (!a || !b || a === b) return;
  moveIn(S.courses, S.courses.indexOf(a), b, after); save(); renderHome();
}
makeSortable($('#tabs'), '.side-row[data-pid]', (it, t, after) => movePage(it.dataset.pid, t.dataset.pid, after), (it, hid) => pageToChap(it.dataset.pid, hid));
makeSortable($('#home'), '.hp[data-pid]', (it, t, after) => { movePage(it.dataset.pid, t.dataset.pid, after); if (HOME) renderHome(); }, (it, hid) => pageToChap(it.dataset.pid, hid));
makeSortable($('#tabs'), '.ch-h[data-ch]', (it, t, after) => moveChap(curCourse(), it.dataset.ch, t.dataset.ch, after));
makeSortable($('#home'), '.bk-div[data-hch]', (it, t, after) => { moveChap(HOME_CRS, it.dataset.hch, t.dataset.hch, after); if (HOME) renderHome(); });
makeSortable($('#home'), '.crs[data-cid]', (it, t, after) => moveCourse(it.dataset.cid, t.dataset.cid, after));
// clavier : Alt + flèche sur un onglet épinglé ou une carte de cours
document.addEventListener('keydown', e => {
  if (!e.altKey || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
  const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
  const r = e.target.closest && e.target.closest('.side-row[data-tgt]');
  if (r) { const L = [...$('#tabs').querySelectorAll('.side-row[data-tgt]')], k = L.indexOf(r), o = L[back ? k - 1 : k + 1]; if (!o) return;
    e.preventDefault(); const id = r.dataset.pid; movePage(id, o.dataset.pid, !back); const b = $(`#tabs [data-pid="${id}"] .tab`); if (b) b.focus(); return; }
  const c = e.target.closest && e.target.closest('.crs[data-cid]');
  if (c) { const L = [...$('#home').querySelectorAll('.crs[data-cid]')], k = L.indexOf(c), o = L[back ? k - 1 : k + 1]; if (!o) return;
    e.preventDefault(); const id = c.dataset.cid; moveCourse(id, o.dataset.cid, !back); const b = $(`#home [data-cid="${id}"] .crs-open`); if (b) b.focus(); }
});

/* ---------- Accueil + cours ---------- */
const HOME_SVG = '<svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 9.5 10 3l7 6.5"/><path d="M5 8v9h10V8"/></svg>';
function openCourse(id) {
  let L = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === id);
  if (!L.length) { newPage('', id); L = [{ p: S.pages[S.pages.length - 1], i: S.pages.length - 1 }]; }
  L.sort((a, b) => (b.p.opened || 0) - (a.p.opened || 0));
  S.current = L[0].i; HOME = false; save(); applyHome(); renderBoard(); renderTabs();
}
function goHome() {
  if (STUDENT || STUDENT_PAGE) return; // mode élève : pas d'accueil
  if ($('#btnProf').getAttribute('aria-pressed') === 'true') $('#btnProf').click();
  closeDlg(); HOME = true; applyHome();
}
function applyHome() {
  if ((STUDENT || STUDENT_PAGE) && HOME) { HOME = false; }
  document.body.classList.toggle('home-on', HOME);
  $('#home').hidden = !HOME;
  const b = $('#btnHome'); b.innerHTML = `${HOME_SVG}<span class="lbl">${T('home')}</span>`; b.title = T('home'); b.setAttribute('aria-pressed', String(HOME));
  if (HOME) renderHome();
  applyRO(); updStuNav();
  try { applyTop(); } catch (e) {} // au premier rendu, le bloc du bandeau n'est pas encore initialisé
}
/* ---------- Cours de démonstration : pages modèles pour présenter l'outil aux collègues ---------- */
/* ---------- Pages de base : crée en un clic les mêmes pages dans plusieurs cours (classe du cours reprise) ---------- */
const BASE_PAGES = [
  { id: 'admin', name: 'bp_admin', on: true, widgets: [
    ['clock', .01, .02, .18, .30, () => ({ mode: 'digital', sec: false })],
    ['timer', .01, .33, .18, .65, () => ({})],
    ['roster', .19, .02, .43, .58, () => ({ mode: 'check', label: T('bp_hwLabel') })],
    ['plan', .63, .02, .36, .58, () => ({ title: T('bp_check'), mode: 'check', items: [1, 2, 3, 4].map(i => ({ t: T('bp_c' + i), d: false, icon: '' })) })],
    ['homework', .19, .62, .43, .36, () => ({})],
    ['schedule', .63, .62, .36, .36, () => ({})]] },
  { id: 'act', name: 'bp_act', on: true, widgets: [
    ['groups', .01, .02, .42, .55, () => ({ mode: 'count', n: 4 })],
    ['seats', .44, .02, .55, .55, () => ({})],
    ['random', .01, .59, .28, .39, () => ({ noRepeat: true })],
    ['work', .30, .59, .36, .39, () => ({ vol: 1, soc: 2, act: null })],
    ['timer', .67, .59, .32, .39, () => ({ dur: 900, remaining: 900 })]] },
  Object.assign({ on: true }, BUILTIN_TPL_REF('b-start')),
  Object.assign({ on: true }, BUILTIN_TPL_REF('b-input')),
  Object.assign({ on: false }, BUILTIN_TPL_REF('b-test')),
  Object.assign({ on: true }, BUILTIN_TPL_REF('b-end'))];
function BUILTIN_TPL_REF(id) { return { id, lazy: true }; }
const CLASS_W = ['random', 'groups', 'seats', 'roster'];
function basePageDef(d) { if (!d.lazy) return d; const t = BUILTIN_TPL.find(x => x.id === d.id); return { id: d.id, name: t.name, widgets: t.widgets, on: d.on }; }
function addBasePages(courseIds, pageIds) {
  const r = board.getBoundingClientRect();
  const W = r.width > 300 ? r.width : Math.max(900, innerWidth), H = r.height > 200 ? r.height : Math.max(520, innerHeight - 160);
  let n = 0;
  courseIds.forEach(cid => {
    const c = courseById(cid); if (!c) return;
    BASE_PAGES.map(basePageDef).filter(d => pageIds.includes(d.id)).forEach(d => {
      const name = T(d.name);
      if (S.pages.some(p => p.course === cid && p.name === name)) return; // déjà là : ne pas dupliquer
      const p = newPage(name, cid); p.ref = { w: Math.round(W), h: Math.round(H) };
      p.widgets = d.widgets.filter(w => WIDGETS[w[0]]).map(([type, x, y, w, h, st]) => {
        const state = Object.assign(WIDGETS[type].init(), typeof st === 'function' ? st() : JSON.parse(JSON.stringify(st || {})));
        if (CLASS_W.includes(type) && c.classId && classById(c.classId)) state.classId = c.classId;
        const wd = { id: uid(), type, x: Math.round(x * W) + 6, y: Math.round(y * H) + 6, w: Math.round(w * W) - 12, h: Math.round(h * H) - 12, z: ++S.z, state };
        clampBox(wd, { W, H }); return withCatColor(wd);
      });
      n++;
    });
  });
  save(); return n;
}
function basePagesDlg() {
  const mine = S.courses.filter(c => !c.shared && !c.demo);
  if (!mine.length) { alertBox(T('bp_none')); return; }
  const defs = BASE_PAGES.map(basePageDef);
  openDlg(`<h2>${T('basePages')}</h2>
    <p class="lbl-s" style="margin:0">${T('basePagesHint')}</p>
    <div class="field"><span>${T('bp_courses')}</span><div class="sh-pages">${mine.map(c => `<label class="chk"><input type="checkbox" data-bc="${c.id}" checked> ${esc(courseName(c))}${classById(c.classId) ? ` <span class="lbl-s">· ${esc(classById(c.classId).name)}</span>` : ''}</label>`).join('')}</div></div>
    <div class="field"><span>${T('bp_pages')}</span><div class="sh-pages">${defs.map(d => `<label class="chk"><input type="checkbox" data-bp="${d.id}" ${d.on ? 'checked' : ''}> ${esc(T(d.name))}</label>`).join('')}</div></div>
    <p class="lbl-s" style="margin:0">${T('bp_note')}</p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="bpGo">${T('bp_create')}</button></div>`, body => {
    $('#bpGo', body).onclick = () => {
      const cs = [...body.querySelectorAll('[data-bc]:checked')].map(x => x.dataset.bc), ps = [...body.querySelectorAll('[data-bp]:checked')].map(x => x.dataset.bp);
      if (!cs.length || !ps.length) return;
      const n = addBasePages(cs, ps); closeDlg(); renderTabs(); if (HOME) renderHome(); toast(T('bp_done').replace('{n}', n));
    };
  });
}
function addDemoCourse() {
  // v1.80 : mise en page sur un écran de référence fixe (p.ref) ; applyScale agrandit ou réduit ensuite toute la page selon l'écran (Tony : outils tassés en haut à gauche)
  const W = 1440, H = 760;
  const box = (fx, fy, fw, fh) => ({ x: Math.round(fx * W) + 8, y: Math.round(fy * H) + 8, w: Math.max(180, Math.round(fw * W) - 16), h: Math.max(120, Math.round(fh * H) - 16) });
  const c = { id: uid(), name: T('demoCourse'), color: 'rot', created: Date.now(), demo: true };
  S.courses.push(c);
  const list = (name, lines) => { const l = { id: uid(), name, text: lines.join('\n'), created: Date.now() }; S.lists.push(l); return l.id; };
  const exo = (kind, text, extra) => ({ type: 'exo', state: Object.assign(WIDGETS.exo.init(), { kind, text, texts: { [kind]: text }, pick: false, view: 'play' }, extra || {}) });
  const txt = html => ({ type: 'text', state: { html, size: 20 } });
  const dc0 = () => { let k = S.classes.find(x => x.demo); if (!k) { k = { id: uid(), name: 'Demo-Klasse', demo: true, students: ['Alessia', 'Ben', 'Chiara', 'David', 'Elif', 'Fabio', 'Giulia', 'Hannes', 'Ines', 'Jonas', 'Lara', 'Luca', 'Mia', 'Noah', 'Sara', 'Tim'].map(name => ({ id: uid(), name })) }; S.classes.push(k); } return k; };
  const mm = (topic, branches) => { const N = [{ id: 'r', t: topic, x: .5, y: .5, p: null, c: 'rot' }], MC = ['blau', 'gruen', 'gelb', 'orange', 'pink', 'rot'];
    branches.forEach(([t, kids], i) => { const a = (i / branches.length) * 2 * Math.PI - Math.PI / 2, bx = .5 + Math.cos(a) * .27, by = .5 + Math.sin(a) * .3, id = 'b' + i;
      N.push({ id, t, x: bx, y: by, p: 'r', c: MC[i % MC.length] });
      (kids || []).forEach((k, j) => { const a2 = a + (j - (kids.length - 1) / 2) * .8; N.push({ id: id + 'k' + j, t: k, x: Math.min(.9, Math.max(.1, bx + Math.cos(a2) * .2)), y: Math.min(.92, Math.max(.08, by + Math.sin(a2) * .24)), p: id, c: MC[i % MC.length] }); }); });
    return { type: 'mind', state: { nodes: N, sel: 'r' } }; };
  const head = () => [Object.assign({ type: 'clock', state: { sec: false, mode: 'digital' } }, box(0, 0, .17, .27)), Object.assign({ type: 'timer', state: Object.assign(WIDGETS.timer.init(), { compact: true }) }, box(0, .27, .17, .22))];
  const page = (name, bg, widgets, o) => {
    const p = newPage(name, c.id); p.bg = bg; p.pinned = true; p.ref = { w: W, h: H }; if (o && o.book) p.book = true;
    p.widgets = [...(o && o.noHead ? [] : head().filter(h => !(h.type === 'timer' && widgets.some(w => w.type === 'timer')))), ...widgets].map(w => withCatColor(Object.assign({ id: uid(), z: ++S.z }, w, { state: Object.assign(WIDGETS[w.type].init(), w.state) })));
  };
  // 0. Nouveautés (v1.37-1.43) : cahier ouvert, texte sur la trame, titres, tailles et surlignage, export, modèles, Pomodoro
  const NW = {"fr": ["Cahier · Écrire dans le cahier", "<h2>Écrire dans le cahier</h2><p>Ce texte est posé <b>sur la trame</b> : pas de cadre, les lignes du cahier servent d’interligne.</p><h3>Mettre en valeur</h3><p>Sélectionne un mot, puis <b>A+</b> : seul ce mot <span class=\"fs-l\">grandit</span>. Sans sélection, A+ agrandit tout le texte.</p><p><b>Style ▾</b> : titre, sous-titre ou texte normal.</p><p>Surligner en <span class=\"hl\">jaune</span>, <span class=\"hl hl-gruen\">vert</span>, <span class=\"hl hl-blau\">bleu</span> ou <span class=\"hl hl-pink\">rose</span>.</p>", "<h2>À essayer</h2><p><b>Exporter</b> (clic sur l’onglet de la page) : PowerPoint modifiable ou PDF.</p><p><b>Appliquer un modèle</b> : changer le fond d’une page déjà créée. Chaque modèle a son aperçu.</p><p><b>Fond</b> : lignes, carreaux, Seyès, points et <b>Cahier ouvert</b>.</p><p>Outils : <b>Pomodoro</b> et <b>Calculatrice</b> scientifique.</p>"], "de": ["Heft · Ins Heft schreiben", "<h2>Ins Heft schreiben</h2><p>Dieser Text steht <b>auf den Linien</b>: kein Rahmen, die Heftlinien sind der Zeilenabstand.</p><h3>Hervorheben</h3><p>Ein Wort markieren, dann <b>A+</b>: nur dieses Wort wird <span class=\"fs-l\">grösser</span>. Ohne Markierung wird der ganze Text grösser.</p><p><b>Stil ▾</b>: Titel, Untertitel oder normaler Text.</p><p>Markieren in <span class=\"hl\">Gelb</span>, <span class=\"hl hl-gruen\">Grün</span>, <span class=\"hl hl-blau\">Blau</span> oder <span class=\"hl hl-pink\">Pink</span>.</p>", "<h2>Zum Ausprobieren</h2><p><b>Exportieren</b> (Klick auf den Seitentab): bearbeitbares PowerPoint oder PDF.</p><p><b>Vorlage anwenden</b>: den Hintergrund einer bestehenden Seite ändern. Jede Vorlage hat eine Vorschau.</p><p><b>Hintergrund</b>: liniert, kariert, Seyès, Punkte und <b>Offenes Heft</b>.</p><p>Werkzeuge: <b>Pomodoro</b> und wissenschaftlicher <b>Rechner</b>.</p>"], "en": ["Notebook · Writing in the notebook", "<h2>Writing in the notebook</h2><p>This text sits <b>on the lines</b>: no frame, the notebook lines set the line spacing.</p><h3>Making things stand out</h3><p>Select a word, then <b>A+</b>: only that word gets <span class=\"fs-l\">bigger</span>. With nothing selected, A+ enlarges all the text.</p><p><b>Style ▾</b>: title, subtitle or normal text.</p><p>Highlight in <span class=\"hl\">yellow</span>, <span class=\"hl hl-gruen\">green</span>, <span class=\"hl hl-blau\">blue</span> or <span class=\"hl hl-pink\">pink</span>.</p>", "<h2>Try it out</h2><p><b>Export</b> (click the page tab): editable PowerPoint or PDF.</p><p><b>Apply a template</b>: change the background of an existing page. Every template has a preview.</p><p><b>Background</b>: lined, squared, Seyès, dotted and <b>Open notebook</b>.</p><p>Tools: <b>Pomodoro</b> and scientific <b>Calculator</b>.</p>"], "it": ["Quaderno · Scrivere sul quaderno", "<h2>Scrivere sul quaderno</h2><p>Questo testo è <b>sulle righe</b>: nessuna cornice, le righe del quaderno fanno da interlinea.</p><h3>Mettere in evidenza</h3><p>Seleziona una parola, poi <b>A+</b>: solo quella parola <span class=\"fs-l\">diventa più grande</span>. Senza selezione, A+ ingrandisce tutto il testo.</p><p><b>Stile ▾</b>: titolo, sottotitolo o testo normale.</p><p>Evidenzia in <span class=\"hl\">giallo</span>, <span class=\"hl hl-gruen\">verde</span>, <span class=\"hl hl-blau\">blu</span> o <span class=\"hl hl-pink\">rosa</span>.</p>", "<h2>Da provare</h2><p><b>Esporta</b> (clic sulla scheda della pagina): PowerPoint modificabile o PDF.</p><p><b>Applica un modello</b>: cambiare lo sfondo di una pagina già creata. Ogni modello ha la sua anteprima.</p><p><b>Sfondo</b>: righe, quadretti, Seyès, puntini e <b>Quaderno aperto</b>.</p><p>Strumenti: <b>Pomodoro</b> e <b>Calcolatrice</b> scientifica.</p>"]}[S.lang] || null;
  const NWX = NW || ["Cahier · Écrire dans le cahier", "<h2>Écrire dans le cahier</h2><p>Ce texte est posé <b>sur la trame</b> : pas de cadre, les lignes du cahier servent d’interligne.</p><h3>Mettre en valeur</h3><p>Sélectionne un mot, puis <b>A+</b> : seul ce mot <span class=\"fs-l\">grandit</span>. Sans sélection, A+ agrandit tout le texte.</p><p><b>Style ▾</b> : titre, sous-titre ou texte normal.</p><p>Surligner en <span class=\"hl\">jaune</span>, <span class=\"hl hl-gruen\">vert</span>, <span class=\"hl hl-blau\">bleu</span> ou <span class=\"hl hl-pink\">rose</span>.</p>", "<h2>À essayer</h2><p><b>Exporter</b> (clic sur l’onglet de la page) : PowerPoint modifiable ou PDF.</p><p><b>Appliquer un modèle</b> : changer le fond d’une page déjà créée. Chaque modèle a son aperçu.</p><p><b>Fond</b> : lignes, carreaux, Seyès, points et <b>Cahier ouvert</b>.</p><p>Outils : <b>Pomodoro</b> et <b>Calculatrice</b> scientifique.</p>"];
  const trTxt = (html, size) => ({ type: 'text', state: { html, size: size || 22, onTrame: true } });
  page(NWX[0], 'lignes', [
    Object.assign(trTxt(NWX[1]), box(.04, .02, .44, .96)),
    Object.assign(trTxt(NWX[2]), box(.54, .02, .43, .6)),
    Object.assign({ type: 'pomodoro', state: {} }, box(.6, .62, .34, .38))], { noHead: true, book: true });
  // 1. Allemand : jeu de l'oie Präteritum / Perfekt
  const V = [['gehen', 'ging', 'ist gegangen'], ['kommen', 'kam', 'ist gekommen'], ['sehen', 'sah', 'hat gesehen'], ['essen', 'aß', 'hat gegessen'], ['trinken', 'trank', 'hat getrunken'], ['schreiben', 'schrieb', 'hat geschrieben'],
    ['lesen', 'las', 'hat gelesen'], ['fahren', 'fuhr', 'ist gefahren'], ['nehmen', 'nahm', 'hat genommen'], ['sprechen', 'sprach', 'hat gesprochen'], ['finden', 'fand', 'hat gefunden'], ['bleiben', 'blieb', 'ist geblieben'],
    ['schlafen', 'schlief', 'hat geschlafen'], ['geben', 'gab', 'hat gegeben'], ['helfen', 'half', 'hat geholfen'], ['laufen', 'lief', 'ist gelaufen'], ['denken', 'dachte', 'hat gedacht'], ['bringen', 'brachte', 'hat gebracht'],
    ['wissen', 'wusste', 'hat gewusst'], ['sein', 'war', 'ist gewesen'], ['haben', 'hatte', 'hat gehabt'], ['werden', 'wurde', 'ist geworden'], ['vergessen', 'vergaß', 'hat vergessen'], ['treffen', 'traf', 'hat getroffen']];
  const lPrat = list('Demo · Präteritum (er/sie)', V.map(v => `${v[0]} → er … ; er ${v[1]}`));
  const lPerf = list('Demo · Perfekt (er/sie)', V.map(v => `${v[0]} → er … ; er ${v[2]}`));
  page('DE · Gänsespiel Präteritum / Perfekt', 'blanc', [
    Object.assign({ type: 'goose', state: { cells: 36, dice: 1, nTeams: 4, fill: true, names: ['Team A', 'Team B', 'Team C', 'Team D'], listId: '', view: 'setup', types: [
      { id: 'prat', label: 'Präteritum', color: 'blau', effect: 'card', n: 2, count: 6, listId: lPrat },
      { id: 'perf', label: 'Perfekt', color: 'gelb', effect: 'card', n: 2, count: 6, listId: lPerf },
      { id: 'fwd', label: '+2', color: 'gruen', effect: 'fwd', n: 2, count: 2, listId: '' },
      { id: 'back', label: '−3', color: 'orange', effect: 'back', n: 3, count: 2, listId: '' },
      { id: 'again', label: '↻', color: 'pink', effect: 'again', n: 0, count: 1, listId: '' },
      { id: 'pause', label: 'Pause', color: 'rot', effect: 'skip', n: 0, count: 1, listId: '' }] } }, box(.17, 0, .83, 1)),
    Object.assign(txt('<b>Spielregeln</b><br>Würfeln und vorrücken.<br><b>Blau</b> = Präteritum, <b>Gelb</b> = Perfekt: die Form sagen, die Klasse kontrolliert.<br>Richtig = 1 ★'), box(0, .49, .17, .51))]);
  // 2. Français : adjectifs avant / après le nom + conjugaison
  page('FR · Les adjectifs : avant ou après le nom ?', 'blanc', [
    Object.assign(exo('group', 'Avant le nom (une petite maison)\npetit\ngrand\nbeau\njoli\njeune\nvieux\nbon\nmauvais\nnouveau\ngros\n\nAprès le nom (une maison rouge)\nrouge\nfrançais\nrond\nintelligent\nintéressant\nfatigué\nsportif\ndélicieux\nsuisse\ncarré'), box(.17, 0, .55, 1)),
    Object.assign(exo('qcm', 'C’est une ___ voiture.\n*belle\nbel\nbeau\n\nIl habite dans un ___ appartement.\n*vieil\nvieux\nvieille\n\nElle porte une robe ___.\n*verte\nvert\nverts'), box(.72, 0, .28, .62)),
    Object.assign(txt('<b>Consigne</b><br>Classe les adjectifs.<br>Astuce BAGS : Beauté, Âge, Grandeur, bonté (Sens) → avant le nom.'), box(0, .49, .17, .51)),
    Object.assign(exo('hangman', 'délicieux ; adjectif après le nom\nnouveau ; adjectif avant le nom\nintelligent ; adjectif après le nom'), box(.72, .62, .28, .38))]);
  // 2b. Français : une séquence complète, rangée par thème de cours (vocabulaire → compréhension orale → grammaire → oral)
  const lAni = list('Demo · Les animaux', ['le chat ; die Katze', 'le chien ; der Hund', 'la vache ; die Kuh', 'le cheval ; das Pferd', 'la poule ; das Huhn', 'le cochon ; das Schwein', 'le lapin ; das Kaninchen', 'la souris ; die Maus', 'le mouton ; das Schaf', 'la chèvre ; die Ziege', 'le canard ; die Ente', 'le lion ; der Löwe', 'le singe ; der Affe', 'la girafe ; die Giraffe', 'l’ours ; der Bär', 'le loup ; der Wolf', 'le renard ; der Fuchs', 'l’éléphant ; der Elefant']);
  const cons = html => Object.assign(txt(html), box(0, .49, .17, .51));
  page('FR · Vocabulaire · Les animaux (1) Découvrir', 'blanc', [
    Object.assign({ type: 'flash', state: { listId: lAni, view: 'play' } }, box(.17, 0, .4, .62)),
    Object.assign(exo('search', 'chien ; der Hund\nchat ; die Katze\nvache ; die Kuh\ncheval ; das Pferd\nlapin ; das Kaninchen\nmouton ; das Schaf\ncanard ; die Ente\nrenard ; der Fuchs'), box(.57, 0, .43, 1)),
    Object.assign(exo('wordle', 'cochon ; Il vit à la ferme et il est rose.\ngirafe ; Elle a un très long cou.\nsouris ; Elle est petite et le chat l’adore.'), box(.17, .62, .4, .38)),
    cons('<b>Input (5 min)</b><br>Cartes : écouter, répéter, deviner le mot.<br><b>Seul·e (10 min)</b><br>Mots mêlés : trouve le mot français à partir de l’allemand. Puis le mot mystère.')]);
  page('FR · Vocabulaire · Les animaux (2) Jouer', 'blanc', [
    Object.assign({ type: 'bingo', state: { listId: lAni, call: 'def', size: 4, n: 24, title: 'Les animaux', seed: uid().slice(0, 6), view: 'call' } }, box(.17, 0, .43, 1)),
    Object.assign({ type: 'guess', state: { mode: 'tabou', sec: 60, teams: 2, text: 'le chat ; souris, miauler, animal\nle chien ; aboyer, os, animal\nla vache ; lait, ferme, vache\nle cheval ; monter, galoper, ferme\nle lion ; roi, savane, Afrique\nla girafe ; cou, long, Afrique\nle singe ; banane, arbre, Afrique\nle lapin ; carotte, oreilles, Pâques' } }, box(.6, 0, .4, .62)),
    Object.assign(txt('<b>Phrases utiles</b><br>C’est un animal qui…<br>Il vit à la ferme / dans la forêt / en Afrique.<br>Il est grand, petit, rapide…<br>Il mange…'), box(.6, .62, .4, .38)),
    cons('<b>Réemploi</b><br>1. Bingo : on tire le mot allemand, je coche le mot français (je reconnais).<br>2. Tabou : je décris l’animal en français (je produis).')]);
  page('FR · Compréhension orale · À la boulangerie', 'blanc', [
    Object.assign(mm('À la boulangerie', [['Produits', ['une baguette', 'un croissant']], ['Demander', ['Je voudrais…', 'Avec ceci ?']], ['Payer', ['Ça fait combien ?', 'la monnaie']], ['Politesse', ['Bonjour', 'Bonne journée']]]), box(.17, 0, .4, .55)),
    Object.assign(exo('audio', '0:10 Où sommes-nous ?\n*à la boulangerie\nà la poste\nau marché\n\n0:25 Que veut la cliente ?\n*deux croissants\nune baguette\nun gâteau\n\n0:40 Combien ça coûte ?\n= 3,20/3,20 €/trois euros vingt\n\n0:55 Quelle formule de politesse entends-tu ?\n= merci/au revoir/bonne journée', { view: 'edit' }), box(.57, 0, .43, 1)),
    Object.assign({ type: 'work', state: { vol: 1, soc: 2, act: null } }, box(.17, .55, .4, .45)),
    cons('<b>Avant l’écoute</b><br>Qu’est-ce qu’on dit à la boulangerie ? (carte mentale)<br><b>Pendant</b><br>L’audio s’arrête : on répond.<br><b>Après</b><br>Jouez la scène à deux.<br><span class="lbl-s">Choisis ta piste avec « Fichier… » et ajuste les arrêts (⏱).</span>')]);
  page('FR · Grammaire · Le passé composé (révision en équipes)', 'blanc', [
    Object.assign({ type: 'jeo', state: { teams: 3, step: 100, sc: [0, 0, 0], text: 'Être ou avoir ?\naller → je ___ allé(e) ; suis\nmanger → nous ___ mangé ; avons\nnaître → elle ___ née ; est\nse lever → je ___ levé(e) ; me suis\n\nParticipes\nprendre ; pris\nfaire ; fait\nvoir ; vu\nécrire ; écrit\n\nAccord\nElles sont (partir). ; parties\nLéa et moi, nous sommes (venir). ; venues\nIls sont (tomber). ; tombés\nMa sœur est (rester) à la maison. ; restée\n\nNégation\nJ’ai mangé. ; Je n’ai pas mangé.\nIl est venu. ; Il n’est pas venu.\nTu as vu quelqu’un ? (non) ; Non, je n’ai vu personne.\nVous avez déjà pris l’avion ? (non) ; Non, nous n’avons jamais pris l’avion.' } }, box(.17, 0, .6, 1)),
    Object.assign({ type: 'groups', state: { classId: dc0().id, mode: 'count', n: 3 } }, box(.77, 0, .23, .55)),
    cons('<b>Révision avant le test</b><br>3 équipes. L’équipe qui répond juste choisit la question suivante. Erreur : la question passe à l’équipe suivante.')]);
  page('FR · Oral · Décrire et argumenter (jeux de parole)', 'blanc', [
    Object.assign({ type: 'spy', state: { n: 6, nImp: 1, white: true, dist: 'qr', text: 'le café ; le thé\nla plage ; la piscine\nle train ; le bus\nla pizza ; les pâtes\nle vélo ; la trottinette\nla montagne ; la colline' } }, box(.17, 0, .4, .6)),
    Object.assign({ type: 'codes', state: (() => { const t = 'plage, montagne, piscine, gare, école, boulangerie, cinéma, musée, forêt, rivière, lac, château, pont, église, marché, hôpital, banque, poste, pharmacie, restaurant, hôtel, aéroport, stade, parc, zoo, bibliothèque, théâtre';
      return { text: t, g: { w: shuffleCopy(t.split(/\s*,\s*/)).slice(0, 25), k: shuffleCopy([...'rrrrrrrrrbbbbbbbbnnnnnnnx']).join(''), f: 'r', open: [], turn: 'r', win: null } }; })() }, box(.57, 0, .43, 1)),
    Object.assign(txt('<b>Phrases utiles</b><br>Pour décrire : C’est quelque chose qui… / On l’utilise pour…<br>Pour accuser : Je pense que c’est X parce que…<br>Pour réagir : Je ne suis pas d’accord, parce que…'), box(.17, .6, .4, .4)),
    cons('<b>Objectif</b><br>Décrire sans dire le mot et justifier son choix.<br>L’imposteur : chacun scanne son mot.<br>Noms de code : les chefs scannent la clé.')]);
  // 3. Allemand : place du verbe et groupes prépositionnels
  page('DE · Satzbau : Verb an Position 2', 'blanc', [
    Object.assign(exo('order', 'Am Montag | gehe | ich | mit meinem Bruder | ins Kino.'), box(.17, 0, .42, .34)),
    Object.assign(exo('order', 'Nach der Schule | spielen | wir | im Park | Fussball.'), box(.17, .34, .42, .33)),
    Object.assign(exo('order', 'Wegen des Regens | bleibt | die Klasse | im Schulzimmer.'), box(.17, .67, .42, .33)),
    Object.assign(exo('matrix', ' ; Wo? (Dativ) ; Wohin? (Akkusativ)\nIch bin in der Schule. ; x ; \nIch gehe in die Schule. ;  ; x\nDas Buch liegt auf dem Tisch. ; x ; \nEr legt das Buch auf den Tisch. ;  ; x\nDas Bild hängt an der Wand. ; x ; \nWir hängen das Bild an die Wand. ;  ; x'), box(.59, 0, .41, .62)),
    Object.assign(exo('match', 'mit ; Dativ\nfür ; Akkusativ\nseit ; Dativ\nohne ; Akkusativ\nwegen ; Genitiv'), box(.59, .62, .41, .38)),
    Object.assign(txt('<b>Aufgabe</b><br>Bringe die Satzteile in die richtige Reihenfolge.<br>Das Verb steht immer an <b>Position 2</b>.'), box(0, .49, .17, .51))]);
  // 4. Anglais : verbes irréguliers
  page('EN · Irregular verbs', 'blanc', [
    Object.assign(exo('memory', 'go ; went\nsee ; saw\neat ; ate\ntake ; took\nbuy ; bought\nthink ; thought\nwrite ; wrote\ncome ; came'), box(.17, 0, .45, 1)),
    Object.assign(exo('quiz', 'go → past simple ; went\nbuy → past simple ; bought\nteach → past simple ; taught\nbring → past simple ; brought\ndrink → past participle ; drunk\nspeak → past participle ; spoken'), box(.62, 0, .38, .5)),
    Object.assign(exo('gap', 'Yesterday I *went* to the cinema with my friends. We *saw* a great film and *ate* popcorn.\nI *have* never *been* to London, but my sister *has visited* it twice.'), box(.62, .5, .38, .5)),
    Object.assign(txt('<b>Task</b><br>Find the pairs: infinitive + past simple.<br>Then type the forms in the quiz.'), box(0, .49, .17, .51))]);
  // 5. Natur und Technik : Mitose (en allemand, pour les collègues germanophones)
  page('NT · Die Phasen der Mitose', 'blanc', [
    Object.assign(exo('order', 'Interphase: Die DNA wird verdoppelt.\nProphase: Die Chromosomen verdichten sich.\nMetaphase: Die Chromosomen ordnen sich in der Mitte an.\nAnaphase: Die Chromatiden werden zu den Polen gezogen.\nTelophase: Zwei neue Zellkerne entstehen.\nZytokinese: Die Zelle teilt sich in zwei Tochterzellen.', { orderMode: 'steps' }), box(.17, 0, .45, .5)),
    Object.assign(exo('cross', 'Chromosom ; Träger der Erbinformation\nZellkern ; Enthält die DNA\nZelle ; Kleinste Einheit des Lebens\nSpindel ; Fasern, die die Chromatiden ziehen\nMitose ; Teilung einer Zelle in zwei gleiche Zellen\nProphase ; Erste Phase der Mitose\nPol ; Ende der Zelle, zu dem die Chromatiden wandern'), box(.62, 0, .38, 1)),
    Object.assign(exo('table', 'Phase ; Was sieht man?\nProphase ; *Chromosomen verdichten sich*\nMetaphase ; *Chromosomen in der Mitte*\nAnaphase ; *Chromatiden trennen sich*', { bank: true }), box(.17, .5, .45, .5)),
    Object.assign(txt('<b>Auftrag</b><br>Bringe die Phasen der Mitose in die richtige Reihenfolge. Löse dann das Kreuzworträtsel.'), box(0, .49, .17, .51))]);
  // classe fictive pour les pages « classe » (créée une seule fois)
  let dc = S.classes.find(k => k.demo);
  if (!dc) { dc = { id: uid(), name: 'Demo-Klasse', demo: true, students: ['Alessia', 'Ben', 'Chiara', 'David', 'Elif', 'Fabio', 'Giulia', 'Hannes', 'Ines', 'Jonas', 'Lara', 'Luca', 'Mia', 'Noah', 'Sara', 'Tim'].map(name => ({ id: uid(), name })) }; S.classes.push(dc); }
  const timer = min => ({ type: 'timer', state: Object.assign(WIDGETS.timer.init(), { dur: min * 60, remaining: min * 60 }) });
  // 6. Maths
  page('Mathe · Prozent und Proportionalität', 'blanc', [
    Object.assign(exo('memory', '1/2 ; 50 %\n1/4 ; 25 %\n3/4 ; 75 %\n1/5 ; 20 %\n1/10 ; 10 %\n2/5 ; 40 %\n1/8 ; 12,5 %\n3/10 ; 30 %'), box(.17, 0, .43, .6)),
    Object.assign(exo('quiz', '20 % von 80 ; 16\n15 % von 200 ; 30\nEin Pullover kostet 50 CHF, −10 %. Neuer Preis? ; 45/45 CHF/CHF 45\n3 Hefte kosten 6 CHF. Wie viel kosten 5 Hefte? ; 10/10 CHF/CHF 10\n25 % von 48 ; 12\nWie viel Prozent sind 9 von 36? ; 25/25 %/25%'), box(.6, 0, .4, .5)),
    Object.assign(exo('matrix', ' ; proportional ; nicht proportional\nAnzahl Brötchen → Preis ; x ; \nAlter → Körpergrösse ;  ; x\nLiter Benzin → Preis ; x ; \nAnzahl Personen → Arbeitszeit für eine Aufgabe ;  ; x\nZeit bei gleicher Geschwindigkeit → Strecke ; x ; '), box(.17, .6, .43, .4)),
    Object.assign({ type: 'calc', state: {} }, box(.6, .5, .2, .5)),
    Object.assign(txt('<b>Auftrag</b><br>1. Memory: Bruch ↔ Prozent.<br>2. Quiz: rechnen und die Antwort eintippen.<br>3. Proportional oder nicht?'), box(0, .49, .17, .51))]);
  // 6b. Maths dans le cahier : petits carreaux, texte sur la trame, calculatrice scientifique
  page('Mathe · Im Heft rechnen', 'carreaux', [
    Object.assign(trTxt('<h2>Prozent rechnen</h2><h3>Beispiel</h3><p>Ein Velo kostet 480 CHF. Rabatt: <span class="hl">15 %</span>.</p><p>15 % von 480 = 480 · 0,15 = <b>72 CHF</b></p><p>Neuer Preis: 480 − 72 = <span class="fs-l"><b>408 CHF</b></span></p><h3>Jetzt du</h3><p>1. 20 % von 350 CHF</p><p>2. Eine Jacke kostet 120 CHF, −25 %. Neuer Preis?</p><p>3. 18 von 60 Schülern fahren Velo. Wie viel Prozent?</p>'), box(.04, .02, .56, .96)),
    Object.assign({ type: 'calc', state: {} }, box(.64, .02, .32, .62))], { noHead: true });
  // 7. Techniques d'apprentissage
  page('Lerntechniken · Wie lerne ich gut?', 'blanc', [
    Object.assign(mm('Gut lernen', [['Planen', ['Lernplan', 'Ziele setzen']], ['Wiederholen', ['Karteikarten', 'Verteilt lernen']], ['Aktiv lernen', ['Sich testen', 'Erklären']], ['Pausen', ['Pomodoro', 'Bewegung']], ['Umgebung', ['Handy weg', 'Ordnung']]]), box(.17, 0, .5, .56)),
    Object.assign(exo('group', 'Vor dem Lernen\nZiele setzen\nLernplan erstellen\nArbeitsplatz aufräumen\n\nWährend des Lernens\nSich selbst abfragen\nPausen machen\nZusammenfassen\n\nNach dem Lernen\nNach einem Tag wiederholen\nFehler analysieren\nSich belohnen'), box(.17, .56, .5, .44)),
    Object.assign({ type: 'plan', state: { title: 'Pomodoro', mode: 'check', items: [{ t: '25 Min. lernen', d: false, icon: '' }, { t: '5 Min. Pause', d: false, icon: '' }, { t: '25 Min. lernen', d: false, icon: '' }, { t: '5 Min. Pause', d: false, icon: '' }, { t: '25 Min. lernen', d: false, icon: '' }, { t: '15 Min. lange Pause', d: false, icon: '' }] } }, box(.67, 0, .33, .6)),
    Object.assign({ type: 'pomodoro', state: {} }, box(.67, .6, .33, .4)),
    Object.assign(txt('<b>Auftrag</b><br>Ergänzt die Mindmap zu zweit (Doppelklick = neue Idee).<br>Ordnet dann die Lerntechniken.'), box(0, .49, .17, .51))]);
  // 8. Culture générale : les impôts
  page('VKB · Steuern', 'blanc', [
    Object.assign(exo('group', 'Direkte Steuern\nEinkommenssteuer\nVermögenssteuer\nGewinnsteuer\nKapitalsteuer\n\nIndirekte Steuern\nMehrwertsteuer (MWST)\nTabaksteuer\nMineralölsteuer\nAlkoholsteuer'), box(.17, 0, .43, .5)),
    Object.assign(exo('matrix', ' ; Bund ; Kanton ; Gemeinde\nMehrwertsteuer ; x ;  ; \nEinkommenssteuer ; x ; x ; x\nVermögenssteuer ;  ; x ; x\nMotorfahrzeugsteuer ;  ; x ; \nVerrechnungssteuer ; x ;  ; '), box(.17, .5, .43, .5)),
    Object.assign(exo('cross', 'Einkommen ; Lohn, auf den man Steuern zahlt\nAbzug ; Betrag, der das steuerbare Einkommen senkt\nGemeinde ; Kleinste politische Einheit\nKanton ; Bestimmt seinen eigenen Steuerfuss\nBund ; Erhebt die direkte Bundessteuer\nSteuererklärung ; Formular, das man jedes Jahr ausfüllt\nMehrwertsteuer ; Steuer auf fast alle Waren und Dienstleistungen'), box(.6, 0, .4, 1)),
    Object.assign(txt('<b>Auftrag</b><br>Direkte oder indirekte Steuer?<br>Wer erhebt welche Steuer?<br>Zum Schluss: Kreuzworträtsel.'), box(0, .49, .17, .51))]);
  // 9. Gesundheit und Glück : anti-stress
  page('Gesundheit und Glück · Anti-Stress', 'blanc', [
    Object.assign({ type: 'poll', state: { kind: 'thumbs', q: 'Wie geht es dir heute?' } }, box(.17, 0, .3, .45)),
    Object.assign({ type: 'random', state: { classId: '__list', noRepeat: true, list: '4-7-8-Atmung\nBox Breathing (4-4-4-4)\nProgressive Muskelentspannung\n5-4-3-2-1: alle Sinne\nKurzer Spaziergang\n3 gute Dinge von heute\nSchultern lockern\nLieblingsmusik hören' } }, box(.47, 0, .25, .45)),
    Object.assign(timer(4), box(.72, 0, .28, .45)),
    Object.assign(mm('Was hilft mir gegen Stress?', [['Körper', ['Sport', 'Schlaf']], ['Kopf', ['Atmen', 'Planen']], ['Menschen', ['Freunde', 'Familie']], ['Natur', ['Spaziergang']]]), box(.17, .45, .5, .55)),
    Object.assign(txt('<b>Box Breathing</b><br>4 Sek. einatmen<br>4 Sek. halten<br>4 Sek. ausatmen<br>4 Sek. halten<br>→ 4 Minuten wiederholen.'), box(.67, .45, .33, .55)),
    Object.assign(txt('<b>Ablauf</b><br>1. Stimmung abfragen.<br>2. Eine Technik auslosen und zusammen ausprobieren.<br>3. Mindmap ergänzen.'), box(0, .49, .17, .51))]);
  // 10. Préparation Goethe
  const lG = list('Demo · Goethe B1 Wortschatz', ['die Bewerbung ; la candidature', 'der Lebenslauf ; le CV', 'die Erfahrung ; l’expérience', 'sich bewerben um ; postuler à', 'die Wohnung kündigen ; résilier l’appartement', 'der Termin ; le rendez-vous', 'sich beschweren über ; se plaindre de', 'die Ermässigung ; la réduction']);
  page('DE · Goethe-Zertifikat B1 vorbereiten', 'blanc', [
    Object.assign(exo('match', 'Ich bin der Meinung, dass … ; Meinung äussern\nEinerseits …, andererseits … ; abwägen\nKönnten Sie das bitte wiederholen? ; nachfragen\nWas hältst du davon, wenn …? ; vorschlagen\nDa stimme ich dir zu. ; zustimmen\nDa bin ich anderer Meinung. ; widersprechen'), box(.17, 0, .43, .55)),
    Object.assign(exo('gap', 'Ich lerne Deutsch, *weil* ich in der Schweiz arbeite. *Obwohl* es manchmal schwierig ist, macht es mir Spass. *Nachdem* ich die Prüfung bestanden habe, suche ich eine neue Stelle. Ich freue mich schon *auf* die Ferien und warte jeden Tag *auf* den Bus.'), box(.17, .55, .43, .45)),
    Object.assign({ type: 'flash', state: { listId: lG, view: 'play' } }, box(.6, 0, .4, .5)),
    Object.assign({ type: 'plan', state: { title: 'Prüfungsteile B1', mode: 'list', items: [{ t: 'Lesen · 65 Min.', d: false, icon: '' }, { t: 'Hören · 40 Min.', d: false, icon: '' }, { t: 'Schreiben · 60 Min.', d: false, icon: '' }, { t: 'Sprechen · 15 Min.', d: false, icon: '' }] } }, box(.6, .5, .4, .5)),
    Object.assign(txt('<b>Training</b><br>Redemittel zuordnen, Konnektoren ergänzen, Wortschatz mit den Karten wiederholen.'), box(0, .49, .17, .51))]);
  // 11. Préparer une activité
  page('Klasse · Aktivität vorbereiten', 'blanc', [
    Object.assign({ type: 'groups', state: { classId: dc.id, mode: 'count', n: 4 } }, box(.17, 0, .42, .55)),
    Object.assign({ type: 'seats', state: { classId: dc.id } }, box(.59, 0, .41, .55)),
    Object.assign({ type: 'random', state: { classId: dc.id, noRepeat: true } }, box(.17, .55, .28, .45)),
    Object.assign({ type: 'work', state: { vol: 1, soc: 2, act: null } }, box(.45, .55, .32, .45)),
    Object.assign(timer(15), box(.77, .55, .23, .45)),
    Object.assign(txt('<b>Gruppenarbeit</b><br>1. Gruppen bilden.<br>2. Plätze im Plan prüfen.<br>3. Wer präsentiert? → Zufall.'), box(0, .49, .17, .51))]);
  // 12. Administration de la classe
  page('Klasse · Admin', 'blanc', [
    Object.assign({ type: 'roster', state: { classId: dc.id, mode: 'check', label: 'Hausaufgabe abgegeben' } }, box(.17, 0, .45, .6)),
    Object.assign({ type: 'plan', state: { title: 'Checkliste', mode: 'check', items: [{ t: 'Absenzen kontrollieren', d: false, icon: '' }, { t: 'Hausaufgaben einsammeln', d: false, icon: '' }, { t: 'Info Elternabend verteilen', d: false, icon: '' }, { t: 'Material für morgen bereitstellen', d: false, icon: '' }] } }, box(.62, 0, .38, .6)),
    Object.assign({ type: 'homework', state: {} }, box(.17, .6, .45, .4)),
    Object.assign({ type: 'schedule', state: {} }, box(.62, .6, .38, .4)),
    Object.assign(txt('<b>Admin</b><br>Klassenliste: abhaken, wer die Hausaufgabe abgegeben hat. Modus «Anwesenheit» = Absenzen.'), box(0, .49, .17, .51))]);
  // v1.78 : pages rangées en cours (Tony : les collègues voient tout de suite Matière › Cours › Page)
  const DCH = [['start', p => p.name === NWX[0] || /^Klasse ·/.test(p.name)], ['vocab', p => /Vocabulaire/.test(p.name)], ['listen', p => /Compréhension orale/.test(p.name)],
    ['oral', p => /^FR · Oral/.test(p.name)], ['gram', p => /Grammaire|adjectifs|Gänsespiel|Satzbau|Irregular/.test(p.name)], ['other', () => true]];
  c.chaps = DCH.map(([k]) => ({ id: uid(), name: T('dch_' + k) }));
  S.pages.filter(p => p.course === c.id).forEach(p => { p.chap = c.chaps[DCH.findIndex(([, f]) => f(p))].id; });
  orderChaps(c.id);
  const first = S.pages.findIndex(p => p.course === c.id);
  save(); return { course: c, first };
}
function renderHome() {
  const now = new Date(), fmtD = ts => ts ? new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : '';
  const cards = S.courses.map(c => {
    const P = S.pages.filter(p => p.course === c.id), last = Math.max(0, ...P.map(p => p.opened || 0)), cls = classById(c.classId);
    return `<div class="crs crs--book" data-cid="${c.id}" data-tgt="1" style="--c:var(--d-${crsCol(c)})"><button class="crs-open" data-open="${c.id}"><span class="bk-spiral" aria-hidden="true"></span>
      <span class="bk-label"><span class="bk-ico">${ICON(crsIcon(c))}</span><b class="crs-n">${esc(courseName(c))}</b>${c.shared ? `<span class="crs-tag">${c.shared.from === 'eleve' ? T('tagReturn') : c.shared.ro ? T('tagSharedRO') : T('tagShared')}</span>` : ''}</span>
      <span class="bk-stat">${last ? `<span class="bk-last">${T('lastUsed')} ${fmtD(last)}</span>` : ''}${cls ? esc(cls.name) + ' · ' : ''}${T('nPages').replace('{n}', P.length)}${chapsOf(c).length ? ' · ' + chapsOf(c).length + ' ' + T('chapters') : ''}</span>
      </button>
      <span class="grip crs-grip" title="${T('reorderHint')}" aria-hidden="true">⠿</span><button class="crs-edit" data-edit="${c.id}" title="${T('editCourse')}" aria-label="${T('editCourse')} : ${esc(courseName(c))}">✎</button></div>`;
  }).join('');
  const G = guideState(), gst = guideSteps(), gn = gst.filter(([k, auto]) => auto || !!G.done[k]).length;
  const tab = HOME_CRS && courseById(HOME_CRS) ? 'course' : (S.homeTab === 'guide' ? 'guide' : 'courses');
  const nav = `<nav class="home-nav" aria-label="${T('home')}">
      <button class="home-tab" data-htab="courses" aria-pressed="${tab !== 'guide'}">${ICON('book-reading', tab !== 'guide' ? 'blanc' : undefined)}${T('myCourses')}</button>
      <button class="home-tab" data-hprof="timetable">${ICON('blank-calendar')}${T('p_timetable')}</button>
      <button class="home-tab" data-hprof="agenda">${ICON('check-square')}${T('p_agenda')}</button>
      <button class="home-tab" data-htab="guide" aria-pressed="${tab === 'guide'}">${T('guideTitle')} <span class="home-badge">${gn}/${gst.length}</span></button>
</nav>`;
  const hello = `<div class="home-hello"><h1>${T(now.getHours() >= 18 ? 'homeEvening' : 'homeHello')}</h1><p class="home-date">${now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>`;
  let main;
  if (tab === 'guide') main = `${hello}${guideHTML(true)}<p class="lbl-s home-hint">${T('homeHint')}</p>`;
  else if (tab === 'course') main = courseView(courseById(HOME_CRS));
  else main = `${hello}
    <div class="home-h"><h2>${T('myCourses')}</h2><span class="home-acts"><label class="btn btn--ghost" title="${T('openSharedHint')}">${T('openShared')}<input type="file" accept=".didac,.json,application/json" hidden data-h-file="1"></label><button class="btn btn--ghost" data-h="base" title="${T('basePagesHint')}">${T('basePages')}</button><button class="btn btn--ghost" data-h="demo" title="${T('demoAddHint')}">${T('demoAdd')}</button></span></div>
    <div class="home-grid home-shelf">${cards}<button class="crs-new crs-new--book" data-h="newCourse"><span aria-hidden="true">+</span>${T('newCourse')}</button></div>${recentHTML()}`;
  HOME_MAIN = main;
  $('#home').innerHTML = tab === 'guide' ? `<div class="home-in">${nav}${main}</div>`
    : tab === 'course' ? `<div class="home-in">${nav}${homeSearchBar()}<div id="homeMain" data-plain="1">${HOME_Q.trim() || HOME_TAG ? homeResults() : main}</div></div>`
    : `<div class="home-in home-in--aside"><div class="home-col">${nav}${homeSearchBar()}<div id="homeMain" data-plain="1">${HOME_Q.trim() || HOME_TAG ? homeResults() : main}</div></div><aside class="home-aside" id="homeAside" aria-label="${T('today')}">${homeAside()}</aside></div>`;
}
/* v1.65 : un cours ouvert depuis l'accueil montre ses chapitres et ses pages (miniatures), comme l'étagère de Mon cahier */
let HOME_CRS = null;
function pageThumb(p) {
  const R = p.ref && p.ref.w > 50 ? p.ref : { w: 1600, h: 900 }, pc = (v, t) => Math.max(0, Math.min(100, v / t * 100)).toFixed(1);
  return `<span class="hp-th" data-bg="${esc(p.bg || 'blanc')}" style="aspect-ratio:${R.w} / ${R.h}">${p.widgets.slice(0, 24).map(w => { const c = w.clear ? 'gris1' : (w.color && w.color !== 'blanc' ? w.color : CAT_COLOR[w.type] || 'gris1');
    const d = WIDGETS[w.type] || {}, vis = d.icon ? ICON(d.icon) : `<em>${esc(d.glyph || '')}</em>`; // Tony : qu'on voie vite ce qu'il y a (icône de l'outil sur pastille blanche)
    return `<i style="left:${pc(w.x, R.w)}%;top:${pc(w.y, R.h)}%;width:${pc(w.w, R.w)}%;height:${pc(w.h, R.h)}%;background:var(--d-${esc(c)})" title="${esc(T('w_' + w.type))}"><span class="hp-iw"><b class="hp-ic">${vis}</b><small class="hp-in">${esc(T('w_' + w.type))}</small></span></i>`; }).join('')}</span>`;
}
/* v1.69 : étiquettes (vignettes) sur les pages + recherche sur l'accueil (Tony) */
const parseTags = v => { const out = []; String(v || '').split(/[,;#\n]/).map(x => x.trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean).forEach(x => { if (!out.some(y => fold(y) === fold(x)) && out.length < 12) out.push(x); }); return out; };
const pgTags = p => Array.isArray(p.tags) ? p.tags.filter(x => typeof x === 'string' && x) : [];
/* base d'étiquettes (Tony) : S.tags = [{ n: nom, c: couleur }] ; une couleur par nom, pour toutes les pages */
const TAG_COLS = ['gelb', 'gruen', 'blau', 'pink', 'orange', 'gris1'];
const tagHash = t => { let h = 0; for (const ch of fold(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TAG_COLS[h % 5]; };
function tagDB() { if (!Array.isArray(S.tags)) S.tags = []; S.tags = S.tags.filter(x => x && typeof x.n === 'string' && x.n.trim()).map(x => ({ n: x.n.trim().slice(0, 30), c: TAG_COLS.includes(x.c) ? x.c : tagHash(x.n) })); return S.tags; }
const tagFind = t => tagDB().find(x => fold(x.n) === fold(t));
const tagReg = t => { let d = tagFind(t); if (!d) { d = { n: t, c: tagHash(t) }; S.tags.push(d); } return d; };
function allTags() { const m = new Map(); tagDB().forEach(d => m.set(fold(d.n), [d.n, 0])); S.pages.forEach(p => pgTags(p).forEach(t => { const k = fold(t), o = m.get(k); if (o) o[1]++; else m.set(k, [t, 1]); })); return [...m.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], locale())); }
const tagCol = t => { const d = tagFind(t); return 'tag--' + (d ? d.c : tagHash(t)); };
const tagChips = p => { const L = pgTags(p); return L.length ? `<span class="hp-flags" aria-label="${T('tagsLbl')} : ${esc(L.join(', '))}">${L.slice(0, 4).map((t, k) => `<span class="hp-flag ${tagCol(t)}" style="--r:${[-2, 1.5, -1, 2][k]}deg" title="${esc(t)}">${esc(t)}</span>`).join('')}${L.length > 4 ? `<span class="hp-flag hp-flag--more">+${L.length - 4}</span>` : ''}</span>` : ''; }; // post-it qui dépassent du haut de la page (Tony)
let HOME_Q = '', HOME_TAG = '';
function homeSearchBar() {
  const T2 = allTags();
  return `<div class="hs"><div class="hs-row"><span class="hs-ico" aria-hidden="true">🔍</span><input class="inp hs-q" type="search" id="homeQ" value="${esc(HOME_Q)}" placeholder="${T('homeSearchPh')}" aria-label="${T('search')}"></div>
    ${T2.length ? `<div class="tag-row hs-tags" role="group" aria-label="${T('tagsLbl')}">${T2.slice(0, 30).map(([t, n]) => `<button type="button" class="tag ${tagCol(t)}" data-htag="${esc(t)}" aria-pressed="${fold(t) === fold(HOME_TAG)}">${esc(t)} <small>${n}</small></button>`).join('')}</div>` : ''}</div>`;
}
function homeResults() {
  const words = fold(HOME_Q).split(/\s+/).filter(Boolean), tg = fold(HOME_TAG);
  const L = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => (!tg || pgTags(p).some(t => fold(t) === tg)) && (!words.length || words.every(w => pageText(p).includes(w))));
  L.sort((a, b) => (b.p.opened || 0) - (a.p.opened || 0));
  const card = ({ p, i }) => { const c = courseById(p.course), h = c && chapsOf(c).find(x => x.id === p.chap);
    return `<div class="hp hs-hit"><button class="hp-open" data-hpage="${i}">${pageThumb(p)}<span class="hp-n">${esc(pageName(p, i))}</span>
      <span class="hs-where">${c ? `<span class="hs-crs" style="--c:var(--d-${crsCol(c)})">${esc(courseName(c))}</span>` : ''}${h ? `<span class="lbl-s">› ${esc(h.name)}</span>` : ''}</span></button>${tagChips(p)}
      <button class="hp-more" data-hpm="${i}" title="${T('pageSettings')}" aria-label="${T('pageSettings')} : ${esc(pageName(p, i))}">⋯</button></div>`; };
  return `<div class="hs-res"><div class="home-h"><h2>${T('searchResults').replace('{n}', L.length)}</h2><button class="btn btn--ghost btn--s" data-hsclear="1">✕ ${T('searchClear')}</button></div>
    ${L.length ? `<div class="hp-grid">${L.slice(0, 120).map(card).join('')}</div>` : `<p class="lbl-s">${T('noPageFound')}</p>`}</div>`;
}
function homeSearchRefresh() { const box = $('#homeMain'); if (!box) return; box.innerHTML = HOME_Q.trim() || HOME_TAG ? homeResults() : box.dataset.plain ? HOME_MAIN : ''; }
let HOME_MAIN = '';
/* v1.74 : volet de droite de l'accueil prof (Tony : comme Mon cahier) : Aujourd'hui (emploi du temps, sans mot de passe),
   À faire et leçons de l'agenda (espace prof chiffré : seulement s'il est déverrouillé), Bientôt (événements), Travaux reçus */
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = m => `${Math.floor(m / 60)}:${pad(m % 60)}`, toMinH = v => { const [h, m] = String(v || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
function todaySlots(now) {
  const sch = S.schedule; if (!sch || !Array.isArray(sch.slots)) return null;
  const day = now.getDay(), iso = isoOf(now), once = sch.once || {};
  if (!Object.keys(sch.cells || {}).length && !Object.keys(once).length) return null; // pas encore d'emploi du temps
  if (day < 1 || day > 5) return [];
  return sch.slots.map((sl, i) => ({ sl, i, c: once[iso + '|' + i] || (sch.cells || {})[day + '-' + i] })).filter(x => !x.sl.brk && x.c);
}
/* v1.77 : jour d'agenda d'un cours (h.date, comme Mon cahier), prochain cours d'une matière d'après l'horaire, pages récentes */
const fmtDM = d => { const [y, m, j] = String(d).split('-'); return j && m ? `${j}.${m}` : ''; };
function chapsOn(iso) { const out = []; S.courses.forEach(c => chapsOf(c).forEach(h => { if (h.date === iso) out.push({ id: h.id, name: h.name, cid: c.id, course: courseName(c) }); })); return out; }
function nextLessonOf(c) { // prochain jour (après aujourd'hui, 8 semaines max) où l'horaire a un cours de cette matière
  const sch = S.schedule; if (!sch || !Array.isArray(sch.slots)) return '';
  const name = fold(courseName(c)), ids = new Set([...S.pages.filter(p => p.course === c.id).map(p => p.id), ...chapsOf(c).map(h => 'ch:' + h.id)]);
  const mine = x => x && ((x.page && ids.has(x.page)) || (name && x.subject && (fold(x.subject).includes(name) || name.includes(fold(x.subject)))));
  const d = new Date(); d.setHours(12, 0, 0, 0);
  for (let k = 1; k <= 56; k++) { d.setDate(d.getDate() + 1); const wd = d.getDay(), iso = isoOf(d); if (wd < 1 || wd > 5) continue;
    if (sch.slots.some((sl, i) => !sl.brk && mine((sch.once || {})[iso + '|' + i] || (sch.cells || {})[wd + '-' + i]))) return iso; }
  return '';
}
function recentHTML() {
  const R = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.opened && (p.widgets || []).length && courseById(p.course)).sort((a, b) => b.p.opened - a.p.opened).slice(0, 6);
  if (!R.length) return '';
  return `<div class="home-h home-rec-h"><h2>${T('recentPages')}</h2></div><div class="hp-grid home-rec">${R.map(({ p, i }) => { const c = courseById(p.course);
    return `<div class="hp"><button class="hp-open" data-hpage="${i}">${pageThumb(p)}<span class="hp-n">${esc(pageName(p, i))}</span><span class="hp-crs" style="background:var(--d-${crsCol(c)});color:var(--d-${crsCol(c) === 'rot' ? 'blanc' : 'noir'})">${esc(courseName(c))}</span></button></div>`; }).join('')}</div>`;
}
function homeAside() {
  const now = new Date(), iso = isoOf(now), nm = now.getHours() * 60 + now.getMinutes(), P = window.DidacProf, unl = !!(P && P.unlocked());
  const go = id => id && window.DidacApp.linkOk(id) ? `<button class="ha-go" data-hgo="${esc(id)}" title="${esc(window.DidacApp.linkLabel(id))}">▸</button>` : '';
  // Aujourd'hui
  const L = todaySlots(now), agenda = unl ? P.lessonsOn(iso) : [];
  let today;
  if (L === null) today = `<p class="lbl-s">${T('haNoTT')}</p><button class="btn btn--ghost btn--s" data-hprof="timetable">${T('haFillTT')}</button>`;
  else if (!L.length) today = `<p class="ha-empty">${T('noLessonToday')}</p>`;
  else today = `<ol class="ha-list">${L.map(({ sl, c }) => { const s0 = toMinH(sl.s), e0 = toMinH(sl.e), st = nm >= e0 ? 'is-past' : nm >= s0 ? 'is-now' : '';
      const ag = agenda.find(l => l.time === sl.s), pg = (ag && ag.page) || c.page;
      return `<li class="ha-les ${st}" style="--c:var(--d-${esc(c.color || 'gris1')})"><span class="ha-t">${esc(sl.s)}</span><span class="ha-b"><b>${esc([c.subject, c.cls].filter(Boolean).join(' · ') || T('lesson'))}</b>${c.room ? `<small>${esc(c.room)}</small>` : ''}${ag && ag.topic ? `<small class="ha-topic">${esc(ag.topic)}</small>` : ''}</span>${st === 'is-now' ? `<span class="ha-now">${T('haNow')}</span>` : ''}${go(pg)}</li>`; }).join('')}</ol>`;
  const CD = chapsOn(iso);
  if (CD.length) today += `<p class="ha-sub">${T('chapToday')}</p><ul class="ha-ev">${CD.map(x => `<li><span>📖 <b>${esc(x.name)}</b> · ${esc(x.course)}</span>${go('ch:' + x.id)}</li>`).join('')}</ul>`;
  const extra = agenda.filter(l => !(L || []).some(x => x.sl.s === l.time));
  if (extra.length) today += `<ol class="ha-list">${extra.map(l => `<li class="ha-les" style="--c:var(--d-${esc(l.color || 'blau')})"><span class="ha-t">${esc(l.time)}</span><span class="ha-b"><b>${esc(l.cls)}</b>${l.topic ? `<small class="ha-topic">${esc(l.topic)}</small>` : ''}</span>${go(l.page)}</li>`).join('')}</ol>`;
  // À faire (chiffré)
  let todo;
  if (!P) todo = '';
  else if (!unl) todo = `<div class="ha-lock"><span aria-hidden="true">🔒</span><p>${P.hasVault() ? T('haLocked') : T('haNoVault')}</p><button class="btn btn--s" data-hprof="agenda">${P.hasVault() ? T('haUnlock') : T('haCreate')}</button></div>`;
  else { const TD = P.todos();
    todo = `${TD.length ? `<ul class="ha-todos">${TD.slice(0, 8).map(t => `<li class="${t.due && t.due < iso ? 'is-late' : ''}"><input type="checkbox" data-htodo="${esc(t.id)}" aria-label="${esc(t.text)}"><span>${esc(t.text)}</span>${t.due ? `<small>${esc(new Date(t.due + 'T12:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' }))}</small>` : ''}</li>`).join('')}</ul>${TD.length > 8 ? `<button class="chr-link ha-more" data-hprof="agenda">+ ${TD.length - 8}</button>` : ''}` : `<p class="ha-empty">${T('noTasks')}</p>`}
      <form class="ha-add" data-htodoform="1"><input class="inp" name="t" maxlength="300" placeholder="${T('taskPh')}" aria-label="${T('task')}"><button class="btn btn--s">+</button></form>`; }
  // Bientôt : événements de l'école (14 jours)
  const lim = new Date(now.getTime() + 14 * 864e5).toISOString().slice(0, 16), nowS = new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const EV = (S.events || []).filter(e => e && e.date >= nowS.slice(0, 10) && e.date <= lim).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  // Travaux reçus des élèves
  const RC = S.courses.filter(c => c.shared && c.shared.from === 'eleve').sort((a, b) => (b.shared.at || 0) - (a.shared.at || 0)).slice(0, 4);
  const card = (ic, title, inner, extraH) => `<section class="ha-card"><h3>${ICON(ic)}<span>${title}</span>${extraH || ''}</h3>${inner}</section>`;
  return card('blank-calendar', `${T('today')} <small>${esc(now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))}</small>`, today)
    + (todo ? card('check-square', T('haTodo'), todo, unl ? `<button class="chr-link" data-hprof="agenda">${T('haAll')} ›</button>` : '') : '')
    + (EV.length ? card('alarm-clock', T('haSoon'), `<ul class="ha-ev">${EV.map(e => `<li><b>${esc(new Date(e.date).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' }))}</b><span>${esc(e.title)}</span></li>`).join('')}</ul>`) : '')
    + (RC.length ? card('mail-send-envelope', T('haReceived'), `<ul class="ha-ev">${RC.map(c => `<li><button class="chr-link" data-open="${c.id}">${esc(courseName(c))}</button></li>`).join('')}</ul>`) : '')
    + (unl && P ? `<p class="lbl-s ha-note">${T('haPrivate')}</p>` : '');
}
function refreshAside() { const a = $('#homeAside'); if (!a || !HOME) return; const f = document.activeElement; if (f && a.contains(f) && f.tagName === 'INPUT' && f.type !== 'checkbox') return; a.innerHTML = homeAside(); }
window.addEventListener('didac-prof', refreshAside); window.addEventListener('didac-schedule', refreshAside); window.addEventListener('didac-events', refreshAside);
setInterval(refreshAside, 60000); // « Maintenant » avance avec l'heure
/* v1.68 : le cours ouvert = un cahier ouvert (design de Mon cahier) : intercalaires = chapitres à gauche, feuilles = pages à droite */
const CRS_ICONS = ['book-reading', 'dictionary-language-book', 'brain-cognitive', 'global-learning', 'paint-palette', 'music-note-1', 'computer-pc-desktop', 'lightbulb', 'star-1', 'heart', 'trophy', 'politics-speech', 'news-paper', 'camera-video', 'location-pin-3', 'magnifying-glass', 'user-multiple-group', 'graduation-cap'];
const crsCol = c => COURSE_COLORS.includes(c.color) ? c.color : 'rot', crsIcon = c => CRS_ICONS.includes(c.icon) ? c.icon : 'book-reading';
const TAB_COLS = ['gelb', 'gruen', 'blau', 'pink', 'orange'];
const HOME_CH = new Map(); // intercalaire choisi, par cours (session)
function courseView(c) {
  const L = chapsOf(c), P = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === c.id), cls = classById(c.classId);
  const loose = P.filter(({ p }) => !L.some(h => h.id === p.chap)), showLoose = loose.length || !L.length;
  let sel = HOME_CH.get(c.id);
  if (sel === undefined || (sel && !L.some(h => h.id === sel)) || (sel === '' && !showLoose)) sel = L.length ? L[0].id : '';
  HOME_CH.set(c.id, sel);
  const h = L.find(x => x.id === sel), list = h ? P.filter(({ p }) => p.chap === h.id) : loose;
  const card = ({ p, i }) => `<div class="hp" data-pid="${p.id}" data-tgt="1"><button class="hp-open" data-hpage="${i}">${pageThumb(p)}<span class="hp-n">${esc(pageName(p, i))}</span></button>${tagChips(p)}
    <button class="hp-more" data-hpm="${i}" title="${T('pageSettings')}" aria-label="${T('pageSettings')} : ${esc(pageName(p, i))}">⋯</button></div>`;
  const div = (x, k) => { const id = x ? x.id : '', n = x ? P.filter(({ p }) => p.chap === x.id).length : loose.length;
    return `<div class="bk-div" style="--tab:var(--d-${TAB_COLS[k % TAB_COLS.length]})" data-chdrop="${id}"${x ? ` data-hch="${id}" data-tgt="1"` : ''}>${x ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}<button class="bk-dt" data-hcsel="${id}" role="tab" aria-selected="${id === sel}"><span>${x ? esc(x.name) : T('chapNone')}${x && x.date ? `<small class="bk-date">📅 ${esc(fmtDM(x.date))}</small>` : ''}</span><small>${n}</small></button></div>`; };
  return `<div class="hcv" style="--c:var(--d-${crsCol(c)})">
    <div class="hcv-h"><button class="btn btn--ghost btn--s" data-hback="1">← ${T('myCourses')}</button><span style="flex:1"></span>
      <button class="btn btn--ghost btn--s" data-hshare="1">${T('share')} ↗</button><button class="btn btn--ghost btn--s" data-hexp="1">${T('expBtn')} ↓</button><label class="btn btn--ghost btn--s" title="${T('importIntoHint').replace('{ext}', SHARE_EXT)}">${T('importInto').replace('{ext}', SHARE_EXT)}<input type="file" accept=".didac,.json,application/json" hidden data-h-into="1"></label><button class="btn btn--ghost btn--s" data-edit="${c.id}">✎ ${T('editCourse')}</button><button class="btn btn--ghost btn--s" data-hstu="1" title="${T('seeStuHint')}">👁 ${T('seeStu')}</button><button class="btn" data-open="${c.id}">${T('openBoard')} ›</button></div>
    <div class="bk">
      <aside class="bk-left"><div class="bk-band"><span class="bk-ico">${ICON(crsIcon(c))}</span><span class="bk-bt"><b>${esc(courseName(c))}</b><small>${cls ? esc(cls.name) + ' · ' : ''}${T('nPages').replace('{n}', P.length)}</small></span></div>
        <div class="bk-divs" role="tablist" aria-label="${T('chapters')}">${L.map(div).join('')}${showLoose ? div(null, L.length) : ''}
          <button class="bk-div bk-div--new" data-hchap="1">+ ${T('chapAdd')}</button></div></aside>
      <span class="bk-binding" aria-hidden="true"></span>
      <section class="bk-right"><div class="bk-ph"><h2 class="bk-pt">${h ? esc(h.name) : L.length ? T('chapNone') : T('myPages')}</h2>${h && h.date ? `<small class="bk-date">📅 ${esc(fmtDM(h.date))}</small>` : ''}${h ? `<button class="btn btn--ghost btn--s" data-chm="${h.id}" aria-label="${T('chapter')} : ${esc(h.name)}">⋯</button>` : ''}</div>
        ${list.length ? '' : `<p class="bk-hint">${T('chapEmpty')}</p>`}
        <div class="hp-grid bk-sheets">${list.map(card).join('')}<button class="hp-add" data-hadd="${h ? h.id : ''}"><span aria-hidden="true">+</span>${T('addPage')}</button></div>
        ${L.length ? `<p class="lbl-s bk-hint">${T('bookDragHint')}</p>` : ''}</section>
    </div>
  </div>`;
}
$('#home').addEventListener('submit', e => { const f = e.target.closest('[data-htodoform]'); if (!f) return; e.preventDefault(); const v = f.t.value.trim(); if (!v || !window.DidacProf) return; window.DidacProf.todoAdd(v); f.t.value = ''; const a = $('#homeAside'); if (a) { a.innerHTML = homeAside(); const i = a.querySelector('[data-htodoform] input'); if (i) i.focus(); } });
$('#home').addEventListener('input', e => { if (e.target.id === 'homeQ') { HOME_Q = e.target.value.slice(0, 120); homeSearchRefresh(); } });
$('#home').addEventListener('keydown', e => { if (e.target.id === 'homeQ' && e.key === 'Enter') { const f = $('#homeMain .hs-hit [data-hpage]'); if (f) { e.preventDefault(); f.click(); } } if (e.target.id === 'homeQ' && e.key === 'Escape' && HOME_Q) { e.preventDefault(); HOME_Q = ''; e.target.value = ''; homeSearchRefresh(); } });
$('#home').addEventListener('change', e => { if ((e.target.dataset.hFile || e.target.dataset.hInto) && e.target.files[0]) { openShareFile(e.target.files[0], e.target.dataset.hInto ? HOME_CRS : null); e.target.value = ''; } });
// glisser un fichier .didac sur l'accueil : l'ouvrir (dans la matière ouverte s'il y en a une)
$('#home').addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#home').classList.add('home-drop'); } });
$('#home').addEventListener('dragleave', e => { if (e.target === $('#home')) $('#home').classList.remove('home-drop'); });
$('#home').addEventListener('drop', e => { $('#home').classList.remove('home-drop'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); if (/\.(json|tableau)$/i.test(f.name) || /\.didac$/i.test(f.name)) openShareFile(f, HOME_CRS && courseById(HOME_CRS) ? HOME_CRS : null); else alertBox(T('importErr')); });
$('#home').addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o) { if (!HOME_CRS && o.classList.contains('crs-open')) { HOME_CRS = o.dataset.open; renderHome(); scrollTo(0, 0); $('#home').scrollTop = 0; return; } HOME_CRS = null; openCourse(o.dataset.open); return; }
  const ht = e.target.closest('[data-htab]'); if (ht) { HOME_CRS = null; S.homeTab = ht.dataset.htab; save(); renderHome(); return; }
  if (e.target.closest('[data-hback]')) { HOME_CRS = null; renderHome(); return; }
  const hp = e.target.closest('[data-hpage]'); if (hp) { S.current = +hp.dataset.hpage; HOME = false; save(); applyHome(); renderBoard(); renderTabs(); return; }
  const hpm = e.target.closest('[data-hpm]'); if (hpm) { pageMenu(+hpm.dataset.hpm); return; }
  const hgo = e.target.closest('[data-hgo]'); if (hgo) { window.DidacApp.goPage(hgo.dataset.hgo); return; }
  const hpr = e.target.closest('[data-hprof]'); if (hpr) { HOME = false; applyHome(); renderBoard(); renderTabs(); if (window.DidacProf) window.DidacProf.open(hpr.dataset.hprof); return; }
  const htd = e.target.closest('[data-htodo]'); if (htd) { const li = htd.closest('li'); li.classList.add('is-done'); setTimeout(() => window.DidacProf && window.DidacProf.todoDone(htd.dataset.htodo), 350); return; }
  const htg = e.target.closest('[data-htag]'); if (htg) { HOME_TAG = fold(HOME_TAG) === fold(htg.dataset.htag) ? '' : htg.dataset.htag; $('#home').querySelectorAll('[data-htag]').forEach(b => b.setAttribute('aria-pressed', fold(b.dataset.htag) === fold(HOME_TAG))); homeSearchRefresh(); return; }
  if (e.target.closest('[data-hsclear]')) { HOME_Q = ''; HOME_TAG = ''; renderHome(); const q = $('#homeQ'); if (q) q.focus(); return; }
  if (e.target.closest('[data-hstu]')) { seeAsStudent(HOME_CRS); return; }
  if (e.target.closest('[data-hshare]')) { const P = S.pages.filter(p => p.course === HOME_CRS); shareDlg(HOME_CRS, { ids: P.map(p => p.id) }); return; }
  if (e.target.closest('[data-hexp]')) { const P = S.pages.filter(p => p.course === HOME_CRS); exportDlg(HOME_CRS, { ids: P.map(p => p.id) }); return; }
  const hcs = e.target.closest('[data-hcsel]'); if (hcs) { HOME_CH.set(HOME_CRS, hcs.dataset.hcsel); renderHome(); return; }
  const hcm = e.target.closest('[data-chm]'); if (hcm) { chapMenu(HOME_CRS, hcm.dataset.chm); return; }
  if (e.target.closest('[data-hchap]')) { const h = addChap(HOME_CRS); if (h) { HOME_CH.set(HOME_CRS, h.id); save(); renderHome(); chapMenu(HOME_CRS, h.id); } return; }
  const ha = e.target.closest('[data-hadd]'); if (ha) { const np = newPage('', HOME_CRS); if (ha.dataset.hadd) np.chap = ha.dataset.hadd; orderChaps(HOME_CRS); S.current = S.pages.indexOf(np); HOME = false; save(); applyHome(); renderBoard(); renderTabs(); return; }
  const ed = e.target.closest('[data-edit]'); if (ed) { editCourse(ed.dataset.edit); return; }
  const hl = e.target.closest('[data-hlang]'); if (hl) { setLang(hl.dataset.hlang); return; }
  const gd = e.target.closest('[data-gdone]'); if (gd) { const G = guideState(), k = gd.dataset.gdone; G.done[k] = !G.done[k]; save(); renderHome(); return; }
  const gt = e.target.closest('[data-gtoggle]'); if (gt) { guideState().hidden = gt.dataset.gtoggle === 'hide'; save(); renderHome(); return; }
  const a = e.target.closest('[data-h]'); if (!a) return;
  if (a.dataset.h === 'backup') { exportBoard().then(renderHome); return; }
  if (a.dataset.h === 'prof') { HOME = false; applyHome(); renderBoard(); renderTabs(); $('#btnProf').click(); }
  if (a.dataset.h === 'classes') openClasses();
  if (a.dataset.h === 'newCourse') editCourse(null);
  if (a.dataset.h === 'base') { basePagesDlg(); return; }
  if (a.dataset.h === 'demo') { const d = addDemoCourse(); openCourse(d.course.id); }
});
$('#btnHome').onclick = () => { if (HOME && HOME_CRS) { HOME_CRS = null; renderHome(); return; } if (HOME) { HOME = false; applyHome(); renderBoard(); renderTabs(); } else { const p = S.pages[S.current]; if (p && courseById(p.course) && !courseById(p.course).own) pathGo(p); else goHome(); } };
$('#btnProf').addEventListener('click', () => { if (HOME) { HOME = false; applyHome(); renderBoard(); renderTabs(); } });
/* ---------- Premiers pas : guide de mise en place, dans l'ordre (cases cochées auto ou à la main) ---------- */
function guideState() { S.guide = S.guide && typeof S.guide === 'object' ? S.guide : { done: {}, hidden: false }; S.guide.done = S.guide.done || {}; return S.guide; }
function guideSteps() {
  const mine = S.courses.filter(c => !c.shared && !c.demo).map(c => c.id);
  return [
    ['classes', S.classes.some(k => !k.demo), 'classes'],
    ['pw', !!LS.get('didac-tableau-vault', null), 'prof'],
    ['backup', !!S.lastBackup, 'backup'],
    ['tt', !!(S.schedule && S.schedule.cells && Object.keys(S.schedule.cells).length), 'prof'],
    ['agenda', (S.events || []).length > 0 || (S.homework || []).length > 0, 'prof'],
    ['course', S.pages.some(p => mine.includes(p.course) && p.widgets.length), 'newCourse'],
    ['share', false, 'demo'],
    ['routine', false, null]];
}
function guideHTML(force) {
  const G = guideState(), st = guideSteps(), ok = st.map(([k, auto]) => auto || !!G.done[k]), n = ok.filter(Boolean).length;
  if (G.hidden && !force) return `<p class="guide-show"><button class="btn btn--ghost btn--s" data-gtoggle="show">${T('guideShow')} (${n}/${st.length})</button></p>`;
  const next = ok.indexOf(false);
  return `<section class="guide" aria-label="${T('guideTitle')}"><div class="guide-h"><h2>${T('guideTitle')}</h2><span class="guide-n">${n} / ${st.length}</span><span class="lbl-s">${T('guideHint')}</span><span style="flex:1"></span>${force ? '' : `<button class="btn btn--ghost btn--s" data-gtoggle="hide">${T('guideHide')}</button>`}</div>
    <ol class="guide-l">${st.map(([k, auto, act], i) => `<li class="guide-s ${ok[i] ? 'is-ok' : ''} ${i === next ? 'is-next' : ''}">
      <button class="guide-ck" data-gdone="${k}" ${auto ? 'disabled' : ''} aria-pressed="${ok[i]}" title="${auto ? T('guideAuto') : T('guideMark')}">${ok[i] ? '✓' : i + 1}</button>
      <div class="guide-t"><b>${T('gT_' + k)}</b><span>${T('gD_' + k)}</span></div>
      ${act ? `<button class="btn ${i === next ? '' : 'btn--ghost'} btn--s" data-h="${act}">${T('gB_' + k)}</button>` : ''}</li>`).join('')}</ol></section>`;
}
function editCourse(id) {
  const c = id ? courseById(id) : null, n = c ? S.pages.filter(p => p.course === c.id).length : 0;
  let color = c ? c.color || 'rot' : COURSE_COLORS[S.courses.length % COURSE_COLORS.length], icon = c ? crsIcon(c) : 'book-reading';
  openDlg(`<h2>${c ? T('editCourse') : T('newCourse')}</h2>
    <label class="field"><span>${T('courseName')}</span><input class="inp" id="crsName" value="${esc(c ? c.name : '')}" placeholder="${c ? esc(courseName(c)) : T('courseNamePh')}"></label>
    <div class="field"><span>${T('courseColor')}</span><div class="crs-cols" role="group" aria-label="${T('courseColor')}">${COURSE_COLORS.map(k => `<button type="button" class="crs-col" data-col="${k}" aria-pressed="${k === color}" style="background:var(--d-${k})" aria-label="${k}"></button>`).join('')}</div></div>
    <div class="field"><span>${T('courseIcon')}</span><div class="crs-icons" role="group" aria-label="${T('courseIcon')}">${CRS_ICONS.map(k => `<button type="button" class="crs-icb" data-cico="${k}" aria-pressed="${k === icon}" aria-label="${k}">${ICON(k)}</button>`).join('')}</div></div>
    <label class="field"><span>${T('courseClass')}</span><select class="inp" id="crsCls"><option value="">${T('noneOpt')}</option>${S.classes.map(k => `<option value="${k.id}" ${c && c.classId === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
    <div class="row row--end">${c && S.courses.length > 1 ? `<button class="btn btn--black" data-c="del">${T('deleteCourse')}</button><span style="flex:1"></span>` : ''}<button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" data-c="ok">${c ? T('save') : T('createCourse')}</button></div>`, body => {
    const inp = $('#crsName', body); inp.focus();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-c=ok]', body).click(); } };
    body.onclick = async e => {
      const col = e.target.closest('[data-col]'); if (col) { color = col.dataset.col; body.querySelectorAll('[data-col]').forEach(b => b.setAttribute('aria-pressed', b === col)); return; }
      const ci = e.target.closest('[data-cico]'); if (ci) { icon = ci.dataset.cico; body.querySelectorAll('[data-cico]').forEach(b => b.setAttribute('aria-pressed', b === ci)); return; }
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'ok') {
        const name = inp.value.trim(), classId = $('#crsCls', body).value;
        if (c) { c.name = name; c.color = color; c.icon = icon; c.classId = classId; delete c.auto; save(); closeDlg(); renderTabs(); if (HOME) renderHome(); return; }
        const nc = { id: uid(), name: name || T('newCourse'), color, icon, classId, created: Date.now() }; S.courses.push(nc); closeDlg(); openCourse(nc.id); return;
      }
      if (b.dataset.c === 'del') {
        closeDlg(); if (!(await confirmBox(T('deleteCourseQ').replace('{n}', esc(courseName(c))).replace('{p}', n), T('deleteCourse')))) return;
        const curId = (S.pages[S.current] || {}).id;
        S.pages = S.pages.filter(p => p.course !== c.id); S.courses = S.courses.filter(x => x !== c);
        if (!S.pages.length) newPage('', S.courses[0].id);
        S.current = Math.max(0, S.pages.findIndex(p => p.id === curId)); save(); renderTabs(); if (HOME) renderHome(); else renderBoard();
      }
    };
  });
}
$('#side').addEventListener('click', e => {
  const t = e.target.closest('[data-i]');
  if (t) { const i = +t.dataset.i; if (i === S.current) { if (SPACE) spaceMenu(i); else if (!STUDENT) pageMenu(i); } else { S.current = i; save(); renderBoard(); renderTabs(); setSide(true); } return; }
  const pn = e.target.closest('[data-pin]'); if (pn) { const p = S.pages[+pn.dataset.pin]; p.pinned = !isPinned(p); save(); renderTabs(); return; }
  if (e.target.closest('[data-act=catalog]')) { openCatalog(); return; }
  if (e.target.closest('[data-act=share]')) { setSide(true); shareDlg(); return; }
  const ub = e.target.closest('[data-unit]'); if (ub) { if (!ub.disabled) goUnit(+ub.dataset.unit); return; }
  if (e.target.closest('[data-act=sideAll]')) { SIDE_ALL = true; renderTabs(); return; }
  if (e.target.closest('[data-act=sideUnit]')) { SIDE_ALL = false; renderTabs(); return; }
  const ct = e.target.closest('[data-chtog]'); if (ct) { chFlip(curCourse(), ct.dataset.chtog); renderTabs(); return; }
  const cm = e.target.closest('[data-chm]'); if (cm) { chapMenu(curCourse(), cm.dataset.chm); return; }
  if (e.target.closest('[data-act=addChap]')) { const cid = curCourse(), h = addChap(cid); if (h) { save(); renderTabs(); chapMenu(cid, h.id); } return; }
  if (e.target.closest('[data-act=addPage]')) { const cp = S.pages[S.current], np = newPage(); if (cp && cp.chap && cp.course === np.course) { np.chap = cp.chap; orderChaps(np.course); S.current = S.pages.indexOf(np); } else S.current = S.pages.length - 1;
    $('#sideQ').value = ''; save(); renderBoard(); renderTabs(); if (SPACE) spaceEvt(); return; }
});
const fold = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function pageText(p) {
  const out = [p.name, ...pgTags(p)];
  p.widgets.forEach(w => { const st = w.state || {}; out.push(st.title, st.text, st.label, st.html && st.html.replace(/<[^>]+>/g, ' '));
    (st.items || []).forEach(it => out.push(it.t)); });
  return fold(out.filter(Boolean).join(' '));
}
function openCatalog() {
  let q = '', sort = S.catSort || 'recent';
  const fmtD = ts => ts ? new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  function list() {
    const words = fold(q).split(/\s+/).filter(Boolean);
    let L = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => { if (!words.length) return true; const t = pageText(p); return words.every(w => t.includes(w)); });
    if (sort === 'recent') L.sort((a, b) => (b.p.opened || 0) - (a.p.opened || 0));
    if (sort === 'name') L.sort((a, b) => pageName(a.p, a.i).localeCompare(pageName(b.p, b.i), locale(), { numeric: true }));
    if (sort === 'nameDesc') L.sort((a, b) => pageName(b.p, b.i).localeCompare(pageName(a.p, a.i), locale(), { numeric: true }));
    return L.length ? L.map(({ p, i }) => `<div class="cat-row ${i === S.current ? 'is-cur' : ''}">
      <button class="cat-pin" data-pin="${i}" aria-pressed="${isPinned(p)}" title="${T('pinTab')}" aria-label="${T('pinTab')} : ${esc(pageName(p, i))}">${isPinned(p) ? '★' : '☆'}</button>
      <button class="cat-open" data-open="${i}"><b>${esc(pageName(p, i))}</b><span class="lbl-s">${esc(courseName(courseById(p.course)))} · ${T('nTools').replace('{n}', p.widgets.length)} · ${T('openedOn')} ${fmtD(p.opened)}</span>
        <span class="cat-ic">${pageThumb(p)}</span></button>
      <button class="btn btn--ghost btn--s" data-dup="${i}">${T('duplicate')}</button>
      <button class="w-x" data-del="${i}" ${S.pages.length < 2 ? 'disabled' : ''} title="${T('deletePage')}" aria-label="${T('deletePage')} ${esc(pageName(p, i))}">×</button></div>`).join('')
      : `<p class="lbl-s">${T('noPageFound')}</p>`;
  }
  const go = i => { S.current = i; closeDlg(); save(); renderBoard(); renderTabs(); };
  openDlg(`<h2>${T('allPages')} (${S.pages.length})</h2>
    <div class="row"><input class="inp" type="search" id="catQ" placeholder="${T('pageSearchPh')}" aria-label="${T('search')}" style="flex:1;min-width:180px">
      <select class="inp" id="catSort" aria-label="${T('sortBy')}">${['recent', 'name', 'nameDesc', 'order'].map(k => `<option value="${k}" ${k === sort ? 'selected' : ''}>${T('sort_' + k)}</option>`).join('')}</select>
      <button class="btn btn--ghost" data-act="catTpl">${T('fromTemplate')}</button><button class="btn" data-act="catNew">+ ${T('addPage')}</button></div>
    <p class="lbl-s" style="margin:0">${T('catHint')}</p>
    <div class="cat-list" id="catList">${list()}</div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button></div>`, body => {
    const inp = $('#catQ', body), box = $('#catList', body); inp.value = q; inp.focus();
    const refresh = () => { box.innerHTML = list(); };
    inp.oninput = () => { q = inp.value; refresh(); };
    inp.onkeydown = e => { if (e.key === 'Enter') { const f = $('[data-open]', box); if (f) go(+f.dataset.open); } };
    $('#catSort', body).onchange = e => { sort = S.catSort = e.target.value; save(); refresh(); };
    body.onclick = async e => {
      const t = e.target;
      const o = t.closest('[data-open]'); if (o) return go(+o.dataset.open);
      const pn = t.closest('[data-pin]'); if (pn) { const p = S.pages[+pn.dataset.pin]; p.pinned = !isPinned(p); save(); renderTabs(); refresh(); return; }
      const d = t.closest('[data-dup]'); if (d) { const i = +d.dataset.dup, p = S.pages[i]; const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.name = (p.name || pageName(p, i)) + ' (2)'; c.opened = Date.now(); c.widgets.forEach(w => w.id = uid()); S.pages.splice(i + 1, 0, c); if (S.current > i) S.current++; save(); renderTabs(); refresh(); return; }
      const x = t.closest('[data-del]'); if (x) { const i = +x.dataset.del, p = S.pages[i];
        if (await confirmBox(T('deletePageQ').replace('{p}', esc(pageName(p, i))), T('deletePage'))) { S.pages.splice(i, 1); if (S.current >= i) S.current = Math.max(0, S.current - 1); save(); renderBoard(); renderTabs(); }
        openCatalog(); return; }
      if (t.closest('[data-act=catTpl]')) { openTemplates(); return; }
      if (t.closest('[data-act=catNew]')) { const p = newPage(inp.value.trim()); go(S.pages.indexOf(p)); }
    };
  }, true);
}

function unmountAll() { mounted.forEach(m => { try { m.cleanup && m.cleanup(); } catch (e) { } m.el.remove(); }); mounted.clear(); }
/* Mise à l'échelle : chaque page garde la taille d'écran où elle a été mise en page (p.ref).
   Sur un écran plus grand (télé, projecteur) ou plus petit, toute la page est agrandie ou réduite
   d'un seul bloc (zoom CSS), sans jamais modifier les positions enregistrées. */
let ZS = 1;
/* ---------- Mise en page téléphone ----------
   Mêmes outils que la page ordinateur, mais une 2e disposition (wd.m = {x,y,w,h}) dans une colonne de 390 px
   qui défile vers le bas. Sans disposition enregistrée, les outils sont empilés automatiquement (ordre de la page).
   Le prof règle la disposition dans l'aperçu téléphone (bouton de la barre d'outils) ; sur un vrai téléphone
   (tableau de moins de 600 px de large), elle s'applique toute seule. Ajouter/supprimer un outil vaut pour les deux. */
const PH_W = 390;
let PHONE_PREV = false, PH = false, PHL = new Map();
function phoneMode() { if (PHONE_PREV) return true; const r = board.getBoundingClientRect(); return r.width >= 50 && r.width < 600; }
function phoneLayout(p) {
  const out = new Map(); let bottom = 8;
  p.widgets.forEach(wd => { if (wd.m) { out.set(wd.id, wd.m); bottom = Math.max(bottom, wd.m.y + wd.m.h + 10); } });
  p.widgets.filter(wd => !wd.m).sort((a, b) => (a.y - b.y) || (a.x - b.x)).forEach(wd => {
    const h = Math.round(wd.type === 'mind' ? 190 + Math.max(200, wd.h - 120) * Math.min(1, (PH_W - 28) / Math.max(320, wd.w - 12)) : Math.max(150, Math.min(560, wd.h * Math.max(.6, Math.min(1, (PH_W - 16) / wd.w))))); out.set(wd.id, { x: 8, y: bottom, w: PH_W - 16, h }); bottom += h + 10;
  });
  return out;
}
function phClamp(b) { b.w = Math.round(Math.min(PH_W, Math.max(120, b.w))); b.h = Math.round(Math.max(90, b.h)); b.x = Math.round(Math.min(Math.max(0, b.x), PH_W - b.w)); b.y = Math.round(Math.max(0, b.y)); }
function phFix(p) { p = p || page(); p.widgets.forEach(wd => { if (!wd.m) { const b = PHL.get(wd.id); if (b) wd.m = { x: b.x, y: b.y, w: b.w, h: b.h }; } }); }
/* téléphone : les autres outils s'écartent. Redimensionner décale d'autant tout ce qui est en dessous
   (vers le bas en agrandissant, vers le haut en réduisant) ; déplacer pousse vers le bas les outils recouverts. */
let phSnap = new Map();
function phPush(wd, resize) {
  const p = page(), o = phSnap.get(wd.id); if (!o) return;
  const others = p.widgets.filter(w => w !== wd && w.m && phSnap.has(w.id));
  others.forEach(w => Object.assign(w.m, phSnap.get(w.id))); // repartir des positions du début du geste
  if (resize) {
    const d = (wd.m.y + wd.m.h) - (o.y + o.h), below = others.filter(w => w.m.y >= o.y + o.h - 6);
    below.forEach(w => { w.m.y = Math.max(0, w.m.y + d); });
  }
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h + 10 && b.y < a.y + a.h + 10;
  const placed = [wd.m];
  others.slice().sort((a, b) => a.m.y - b.m.y).forEach(w => {
    let moved = true; while (moved) { moved = false; for (const q of placed) if (hit(w.m, q)) { w.m.y = q.y + q.h + 10; moved = true; } }
    placed.push(w.m);
  });
  others.forEach(w => { const m = mounted.get(w.id); if (m) placeEl(m.el, Object.assign({ z: w.z }, w.m)); });
  phSpacer();
}
function boxOf(wd) {
  if (!PH) return fit(wd);
  if (!PHL.has(wd.id)) PHL = phoneLayout(page());
  return Object.assign({ z: wd.z }, PHL.get(wd.id));
}
function phSpacer() {
  let sp = $('.ph-sp', board); if (!PH) { if (sp) sp.remove(); return; }
  if (!sp) { sp = document.createElement('div'); sp.className = 'ph-sp'; board.appendChild(sp); }
  let bottom = 0; page().widgets.forEach(wd => { const b = PH && wd.m ? wd.m : PHL.get(wd.id); if (b) bottom = Math.max(bottom, b.y + b.h); });
  sp.style.top = Math.round((bottom + 110) * ZS) + 'px';
}
function applyScale() {
  const p = page(), r = board.getBoundingClientRect();
  if (r.width < 50 || r.height < 50) return ZS; // tableau caché : ne rien changer
  PH = phoneMode(); board.classList.toggle('phone', PH);
  if (PH) { ZS = Math.max(.5, Math.min(2.5, board.clientWidth / PH_W)); board.style.setProperty('--z', ZS); return ZS; }
  if (!p.ref || !(p.ref.w > 50) || !(p.ref.h > 50)) { p.ref = { w: Math.round(r.width), h: Math.round(r.height) }; save(); }
  ZS = p.noScale ? 1 : Math.max(.3, Math.min(4, Math.min(r.width / p.ref.w, r.height / p.ref.h)));
  board.style.setProperty('--z', ZS);
  return ZS;
}

/* ---------- Verre adaptatif : sous chaque outil, on mesure le fond (clarté + détails) ----------
   Fond clair et calme → verre presque invisible ; fond sombre ou chargé → verre un peu plus dépoli
   et éclairci, pour que le texte reste lisible. */
const GLASS_BASE = { blanc: '#FFFFFF', gris1: '#DADADA', rot: '#88004A', gelb: '#F5C300', orange: '#F07D00', blau: '#29B8D8', gruen: '#8CC63F', pink: '#E8507A', aurore: '#B0306A', lagune: '#3A8FB0' };
let glassImg = { src: '', img: null }, glassT = null;
function glassTune() { clearTimeout(glassT); glassT = setTimeout(glassTuneNow, 60); }
function glassTuneNow() {
  const p = page(); if (!p || !p.glass || HOME) return;
  const r = board.getBoundingClientRect(); if (r.width < 50 || r.height < 50) return;
  const K = 6, cw = Math.max(8, Math.round(r.width / K)), ch = Math.max(8, Math.round(r.height / K));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = GLASS_BASE[p.bg] || '#FFFFFF'; g.fillRect(0, 0, cw, ch);
  if (p.bg === 'image' && p.bgImg) {
    if (glassImg.src !== p.bgImg) { glassImg = { src: p.bgImg, img: new Image() }; glassImg.img.onload = glassTune; glassImg.img.src = p.bgImg; return; }
    const im = glassImg.img; if (!im.complete || !im.naturalWidth) return;
    const k = Math.max(cw / im.naturalWidth, ch / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; // background-size: cover, centré
    g.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h);
  }
  let px; try { px = g.getImageData(0, 0, cw, ch).data; } catch (e) { return; }
  const lum = i => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  mounted.forEach(m => {
    const e = m.el.getBoundingClientRect();
    const x0 = Math.max(0, Math.floor((e.left - r.left) / K)), x1 = Math.min(cw, Math.ceil((e.right - r.left) / K));
    const y0 = Math.max(0, Math.floor((e.top - r.top) / K)), y1 = Math.min(ch, Math.ceil((e.bottom - r.top) / K));
    let n = 0, sum = 0, sq = 0, edge = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * cw + x) * 4, L = lum(i); n++; sum += L; sq += L * L;
      if (x + 1 < x1) edge += Math.abs(L - lum(i + 4));
    }
    if (!n) return;
    const L = sum / n, sd = Math.sqrt(Math.max(0, sq / n - L * L)), busy = Math.min(1, sd * 3 + edge / n * 6);
    const dark = Math.min(1, Math.max(0, (0.62 - L) / 0.5));
    m.el.style.setProperty('--ga', (0.08 + dark * 0.30 + busy * 0.14).toFixed(3));
    m.el.style.setProperty('--gb', Math.round(3 + busy * 9 + dark * 3) + 'px');
    m.el.style.setProperty('--gl', (1 + dark * 0.35).toFixed(3));
  });
}
document.addEventListener('pointerup', () => { if (page() && page().glass) glassTune(); });
// zone visible du tableau, en unités de la page (avant zoom)
function viewBox() { const r = board.getBoundingClientRect(); return { W: r.width / ZS, H: r.height / ZS, ok: r.width >= 50 && r.height >= 50 }; }
function renderBoard() {
  unmountAll();
  const p = page();
  applyScale();
  p.opened = Date.now();
  S.recent = [p.id, ...(S.recent || []).filter(id => id !== p.id && S.pages.some(x => x.id === id))].slice(0, 4);
  board.dataset.bg = p.bg || 'blanc'; board.classList.toggle('glass', !!p.glass); board.classList.toggle('book', !!p.book);
  board.style.backgroundImage = p.bg === 'image' && p.bgImg ? `url("${p.bgImg}")` : '';
  PHL = PH ? phoneLayout(p) : new Map();
  p.widgets.forEach(wd => mountWidget(wd)); phSpacer();
  glassTune(); updStuNav();
  $('#empty').hidden = p.widgets.length > 0;
  renderDock(); applyRO();
}
const WCOLS = ['blanc', 'rot', 'gelb', 'orange', 'blau', 'gruen', 'pink'];
// outils qui peuvent se poser sans fond ni cadre sur le tableau (lisibles sans cadre)
const CLEAR_TYPES = ['image', 'draw', 'clock', 'timer', 'stopwatch', 'countdown', 'pomodoro', 'schedule', 'mind', 'plan', 'work', 'light', 'noise', 'dice', 'score', 'qr'];
function clampBox(wd, B) {
  const v = B || viewBox(), r = { width: v.W, height: v.H };
  if (!B && !v.ok) return; // tableau caché (accueil, espace prof) : ne jamais toucher aux positions
  wd.w = Math.min(Math.max(180, wd.w), Math.max(180, r.width));
  wd.h = Math.min(Math.max(120, wd.h), Math.max(120, r.height));
  wd.x = Math.min(Math.max(0, wd.x), Math.max(0, r.width - wd.w));
  wd.y = Math.min(Math.max(0, wd.y), Math.max(0, r.height - wd.h));
}
// affichage seulement : sur un écran plus petit, l'outil est ramené dans le tableau sans modifier sa position enregistrée
function fit(wd) { const c = { x: wd.x, y: wd.y, w: wd.w, h: wd.h, z: wd.z }; clampBox(c); return c; }
// « Ranger les outils » : grille régulière qui remplit le tableau
function tidyPage(p) {
  const v = viewBox(); if (!v.ok) return; const r = { width: v.W, height: v.H };
  const n = p.widgets.length; if (!n) return;
  const cols = Math.ceil(Math.sqrt(n * r.width / r.height / 1.3)), rows = Math.ceil(n / cols), g = 12;
  const cw = (r.width - g * (cols + 1)) / cols, ch = (r.height - g * (rows + 1)) / rows;
  p.widgets.forEach((wd, i) => { const c = i % cols, rr = Math.floor(i / cols); wd.x = Math.round(g + c * (cw + g)); wd.y = Math.round(g + rr * (ch + g)); wd.w = Math.round(cw); wd.h = Math.round(ch); clampBox(wd); });
}
function placeEl(el, wd) { el.classList.toggle('w--top', (wd.y || 0) < 44); el.style.left = wd.x + 'px'; el.style.top = wd.y + 'px'; el.style.width = wd.w + 'px'; el.style.height = wd.h + 'px'; el.style.zIndex = wd.z || 10; }

function mountWidget(wd) {
  const def = WIDGETS[wd.type]; if (!def) return;
  const el = h(`<section class="w" data-id="${wd.id}" data-type="${wd.type}" aria-label="${T('w_' + wd.type)}">
    <div class="w-head"><span class="w-title">${T('w_' + wd.type)}</span>${def.big ? `<button class="w-opt w-max" data-act="max" aria-pressed="${!!wd.max}" title="${wd.max ? T('reduce') : T('maximize')}"><span class="w-ol">${wd.max ? T('reduce') : T('maximize')}</span><span class="w-oi" aria-hidden="true">${wd.max ? '⤡' : '⤢'}</span></button>` : ''}${def.compact ? `<button class="w-opt" data-act="compact" aria-pressed="${!!wd.state.compact}" title="${wd.state.compact ? T('fullView') : T('lightView')}"><span class="w-ol">${wd.state.compact ? T('fullView') : T('lightView')}</span><span class="w-oi" aria-hidden="true">${wd.state.compact ? '⊞' : '⊟'}</span></button>` : ''}${def.sets ? `<button class="w-opt w-set-btn" data-act="sets" aria-pressed="false" title="${T('wSettings')}" aria-label="${T('wSettings')}">⚙︎</button>` : ''}<button class="w-opt w-mv" data-act="mvmode" title="${T('moveResize')}" aria-label="${T('moveResize')}" aria-pressed="false">⤢</button><button class="w-col" data-act="wcol" title="${T('wColor')}" aria-label="${T('wColor')}" aria-expanded="false"></button><span class="w-cols" role="group" aria-label="${T('wColor')}">${WCOLS.map(c => `<button class="sw" data-wc="${c}" style="background:var(--d-${c})" aria-label="${T('bg_' + c)}" aria-pressed="${(wd.color || 'blanc') === c}"></button>`).join('')}${CLEAR_TYPES.includes(wd.type) ? `<button class="sw sw-clear" data-wclear aria-pressed="${!!wd.clear}" title="${T('wClear')}" aria-label="${T('wClear')}"></button>` : ''}</span><button class="w-x" title="${T('close')}" aria-label="${T('close')}">×</button></div>
    <div class="w-body"></div><div class="w-resize" title="${T('resize')}"></div></section>`);
  board.appendChild(el); placeEl(el, boxOf(wd));
  const body = $('.w-body', el);
  const ctx = { el };
  el.classList.toggle('is-compact', !!wd.state.compact);
  if (def.cls) el.classList.add(def.cls);
  el.classList.toggle('is-max', !!wd.max);
  if (WCOLS.includes(wd.color) && wd.color !== 'blanc') el.dataset.col = wd.color;
  el.classList.toggle('w--clear', !!wd.clear && CLEAR_TYPES.includes(wd.type));
  const head = $('.w-head', el), colBtn = $('.w-col', el);
  // couleur de l'outil : petit menu flottant (grille de couleurs + « Sans fond »), au lieu d'une rangée dans l'en-tête
  colBtn.onclick = e => {
    e.stopPropagation(); const old = document.querySelector('.wc-pop'); if (old) { const same = old.dataset.for === wd.id; old.remove(); colBtn.setAttribute('aria-expanded', false); if (same) return; }
    const pop = h(`<div class="wc-pop" data-for="${wd.id}" role="dialog" aria-label="${T('wColor')}"><div class="wc-grid">${WCOLS.map(c => `<button class="sw" data-wc="${c}" style="background:var(--d-${c})" title="${T('bg_' + c)}" aria-label="${T('bg_' + c)}" aria-pressed="${(wd.color || 'blanc') === c}"></button>`).join('')}</div>
      ${CLEAR_TYPES.includes(wd.type) ? `<button class="wc-clear" data-wclear aria-pressed="${!!wd.clear}"><span class="sw sw-clear" aria-hidden="true"></span>${T('wClearShort')}<span class="wc-on" aria-hidden="true">${wd.clear ? '✓' : ''}</span></button>` : ''}</div>`);
    document.body.appendChild(pop);
    const r = colBtn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    pop.style.left = Math.max(6, Math.min(innerWidth - pw - 6, r.right - pw)) + 'px';
    pop.style.top = (r.bottom + 6 + ph > innerHeight ? Math.max(6, r.top - ph - 6) : r.bottom + 6) + 'px';
    colBtn.setAttribute('aria-expanded', true);
    const close = () => { pop.remove(); colBtn.setAttribute('aria-expanded', false); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', esc2, true); };
    const out = ev => { if (!pop.contains(ev.target) && ev.target !== colBtn) close(); };
    const esc2 = ev => { if (ev.key === 'Escape') { close(); colBtn.focus(); } };
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', esc2, true);
    pop.onclick = ev => {
      const cl = ev.target.closest('[data-wclear]'); if (cl) { wd.clear = !wd.clear; if (!wd.clear) delete wd.clear; el.classList.toggle('w--clear', !!wd.clear); save(); close(); return; }
      const b2 = ev.target.closest('[data-wc]'); if (!b2) return; wd.color = b2.dataset.wc; if (wd.color === 'blanc') { delete wd.color; delete el.dataset.col; } else el.dataset.col = wd.color; save(); close();
    };
    const f = pop.querySelector('[aria-pressed=true]') || pop.querySelector('button'); if (f) f.focus();
  };
  $('.w-cols', el).onclick = e => {
    const cl = e.target.closest('[data-wclear]'); if (cl) { wd.clear = !wd.clear; if (!wd.clear) delete wd.clear; el.classList.toggle('w--clear', !!wd.clear); cl.setAttribute('aria-pressed', !!wd.clear); head.classList.remove('is-pick'); colBtn.setAttribute('aria-expanded', false); save(); return; }
    const b2 = e.target.closest('[data-wc]'); if (!b2) return; wd.color = b2.dataset.wc; if (wd.color === 'blanc') { delete wd.color; delete el.dataset.col; } else el.dataset.col = wd.color;
    el.querySelectorAll('[data-wc]').forEach(x => x.setAttribute('aria-pressed', x === b2)); head.classList.remove('is-pick'); colBtn.setAttribute('aria-expanded', false); save(); };
  const mvb = $('.w-mv', el); mvb.onclick = () => { const on = !el.classList.contains('is-mv'); board.querySelectorAll('.w.is-mv').forEach(x => { x.classList.remove('is-mv'); const bb = $('.w-mv', x); if (bb) bb.setAttribute('aria-pressed', 'false'); }); el.classList.toggle('is-mv', on); mvb.setAttribute('aria-pressed', on); };
  const mxb = $('.w-max', el); if (mxb) mxb.onclick = () => { wd.max = !wd.max; save(); remount(wd); };
  const cleanup = def.mount(body, wd, ctx);
  mounted.set(wd.id, { el, cleanup });
  // réglages rangés derrière ⚙ : visibles seulement quand on les demande (et à l'ajout d'un outil)
  const sb = $('.w-set-btn', el);
  if (sb) {
    const showSet = on => { el.classList.toggle('show-set', on); sb.setAttribute('aria-pressed', on); };
    sb.onclick = () => { if (ctx.onSets) { ctx.onSets(); return; } showSet(!el.classList.contains('show-set')); };
    if (JUST_ADDED === wd.id && !ctx.onSets) showSet(true);
  }
  const opt = $('.w-opt[data-act=compact]', el);
  if (opt) opt.onclick = () => {
    wd.state.compact = !wd.state.compact;
    if (wd.state.compact) { wd.h = Math.min(wd.h, def.compactH || 200); wd.w = Math.min(wd.w, def.compactW || 380); } else { wd.h = Math.max(wd.h, def.h); wd.w = Math.max(wd.w, def.w); }
    save(); remount(wd);
  };

  el.addEventListener('pointerdown', () => { if ((wd.z || 0) < S.z) { wd.z = ++S.z; el.style.zIndex = wd.z; save(); } }, true);
  $('.w-x', el).onclick = () => removeWidget(wd.id);
  body.addEventListener('click', e => { if (e.target.closest('[data-act=openClasses]')) openClasses(); });
  // en mode téléphone, on déplace/redimensionne la disposition téléphone (wd.m) ; la page ordinateur ne bouge pas
  const phStart = () => { phFix(); PHL = phoneLayout(page()); phSnap = new Map(page().widgets.map(w => [w.id, Object.assign({}, w.m)])); return wd.m; };
  dragify($('.w-head', el), (dx, dy, start) => { if (wd.max) return; if (PH) { wd.m.x = start.x + dx; wd.m.y = start.y + dy; phClamp(wd.m); placeEl(el, Object.assign({ z: wd.z }, wd.m)); phPush(wd, false); return; } wd.x = start.x + dx; wd.y = start.y + dy; clampBox(wd); placeEl(el, wd); }, () => { if (PH) { const m = phStart(); return { x: m.x, y: m.y }; } const f = fit(wd); return { x: f.x, y: f.y }; }, () => trameSnap(wd));
  dragify($('.w-resize', el), (dx, dy, start) => { if (wd.max) return; if (PH) { wd.m.w = start.w + dx; wd.m.h = start.h + dy; phClamp(wd.m); placeEl(el, Object.assign({ z: wd.z }, wd.m)); phPush(wd, true); return; } wd.w = start.w + dx; wd.h = start.h + dy; clampBox(wd); placeEl(el, wd); }, () => { if (PH) { const m = phStart(); return { w: m.w, h: m.h }; } const f = fit(wd); return { w: f.w, h: f.h }; }, () => trameSnap(wd));
}
function dragify(handle, move, getStart, onEnd) {
  handle.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button !== 0) return;
    if (PH && !PHONE_PREV && e.pointerType === 'touch' && !handle.closest('.w.is-mv')) return; // vrai téléphone : le doigt fait défiler, sauf après ⤡ (déplacer / redimensionner)
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, start = getStart();
    handle.setPointerCapture(e.pointerId);
    const mv = ev => move((ev.clientX - sx) / ZS, (ev.clientY - sy) / ZS, start);
    const up = () => { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); if (onEnd) onEnd(); save(); };
    handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  });
}
// v1.81.9 : Échap réduit l'outil agrandi (sauf dialogue ou visualiseur PDF ouvert)
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || HOME || document.querySelector('dialog[open], .pdfv')) return; const p = page(), wd = p && p.widgets.find(w => w.max); if (!wd) return; wd.max = false; save(); remount(wd); });
function remount(wd) {
  const m = mounted.get(wd.id); if (m) { try { m.cleanup && m.cleanup(); } catch (e) { } m.el.remove(); mounted.delete(wd.id); }
  mountWidget(wd);
}
let JUST_ADDED = null;
function addWidget(type, state) {
  if (SPACE && !STUDENT_TOOLS.includes(type)) return;
  const def = WIDGETS[type], p = page(), v = viewBox(), r = PH && p.ref ? { width: p.ref.w, height: p.ref.h } : { width: v.W, height: v.H };
  const n = p.widgets.length;
  const wd = { id: uid(), type, w: def.w, h: def.h, x: Math.max(8, (r.width - def.w) / 2 + (n % 6) * 28 - 70), y: Math.max(8, (r.height - def.h) / 2 + (n % 6) * 28 - 70), z: ++S.z, state: Object.assign(def.init(), state || {}) };
  withCatColor(wd); p.widgets.push(wd); save(); JUST_ADDED = wd.id; mountWidget(wd); JUST_ADDED = null; $('#empty').hidden = true;
  if (PH) { phSpacer(); const m = mounted.get(wd.id); if (m) m.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } // téléphone : ajouté en bas de la colonne
}
function removeWidget(id) {
  const p = page(); p.widgets = p.widgets.filter(w => w.id !== id);
  const m = mounted.get(id); if (m) { try { m.cleanup && m.cleanup(); } catch (e) { } m.el.remove(); mounted.delete(id); }
  PHL.delete(id); phSpacer();
  $('#empty').hidden = p.widgets.length > 0; save();
}

/* ---------- Dock ---------- */
const BGS = [['blanc', '#FFFFFF'], ['gris1', '#DADADA'], ['rot', '#88004A'], ['gelb', '#F5C300'], ['orange', '#F07D00'], ['blau', '#29B8D8'], ['gruen', '#8CC63F'], ['pink', '#E8507A'],
  // trames de cahier (v1.37)
  ['lignes', 'linear-gradient(90deg, transparent 6px, rgba(232,80,122,.5) 6px 7px, transparent 7px), repeating-linear-gradient(#fff 0 6px, #b9dfee 6px 7px)'],
  ['carreaux', 'linear-gradient(90deg, transparent 6px, rgba(232,80,122,.5) 6px 7px, transparent 7px), repeating-linear-gradient(#fff 0 4px, #b9dfee 4px 5px), repeating-linear-gradient(90deg, transparent 0 4px, #b9dfee 4px 5px), #fff'],
  ['seyes', 'linear-gradient(90deg, transparent 6px, rgba(232,80,122,.5) 6px 7px, transparent 7px), repeating-linear-gradient(transparent 0 2px, #d8eef6 2px 3px), repeating-linear-gradient(transparent 0 11px, #8fc9e0 11px 12px), repeating-linear-gradient(90deg, transparent 0 11px, #8fc9e0 11px 12px), #fff'],
  ['points', 'linear-gradient(90deg, transparent 6px, rgba(232,80,122,.5) 6px 7px, transparent 7px), radial-gradient(circle, #8fc9e0 1px, transparent 1.3px) 0 0 / 6px 6px, #fff']];
const TRAME_BGS = ['lignes', 'carreaux', 'seyes', 'points'];
/* Plan de classe (v1.45) : dispositions prêtes = grille + allées (cases sans table) */
const SEAT_LAYOUTS = (() => {
  const mk = (id, rows, cols, on) => ({ id, rows, cols, off: Array.from({ length: rows * cols }, (_, i) => i).filter(i => !on(Math.floor(i / cols), i % cols, rows, cols)) });
  return [
    mk('rows', 4, 7, (r, c) => c !== 3),
    mk('u', 5, 8, (r, c, R, C) => c === 0 || c === C - 1 || r === R - 1),
    mk('uu', 6, 10, (r, c, R, C) => c === 0 || c === C - 1 || r === R - 1 || ((c === 2 || c === C - 3) && r >= 1 && r <= R - 3) || (r === R - 3 && c >= 2 && c <= C - 3)),
    mk('um', 6, 10, (r, c, R, C) => c === 0 || c === C - 1 || r === R - 1 || ((c === 4 || c === 5) && r >= 1 && r <= R - 3)),
    mk('isl', 5, 8, (r, c) => r % 3 !== 2 && c % 3 !== 2),
    mk('free', 6, 10, () => false)];
})();
/* Écrire sur la trame (v1.40) : interligne d'écriture en px du tableau (suit l'échelle --z comme les outils) */
const TX_H = { h2: 1.6, h3: 1.2 }, TX_FS = { s: .8, m: 1, l: 1.35, xl: 1.75 };
const TRAME_LINE = { lignes: 32, seyes: 32, carreaux: 38, points: 40 }, TRAME_MARGIN = 64;
const trameLine = () => TRAME_LINE[(page() || {}).bg] || 32;
const BASE_CACHE = new Map();
function baselineTop(fs, lh) { // position de la ligne de base dans la 1re ligne (police du site, graisse 300)
  const k = fs + ':' + lh; if (BASE_CACHE.has(k)) return BASE_CACHE.get(k);
  const d = document.createElement('div'); d.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;font-family:var(--d-font);font-weight:300;font-size:${fs}px;line-height:${lh}px;white-space:nowrap`;
  d.innerHTML = 'Hx<span style="display:inline-block;width:1px;height:0;vertical-align:baseline"></span>'; document.body.appendChild(d);
  const v = d.lastChild.offsetTop; d.remove(); if (document.fonts && document.fonts.status === 'loaded') BASE_CACHE.set(k, v); return v;
}
// outil Texte « sur la trame » : haut, hauteur aimantés aux lignes, bord gauche à la marge rose si proche
function trameSnap(wd) {
  if (wd.type !== 'text' || !wd.state || !wd.state.onTrame) return;
  const L = trameLine(), b = PH ? wd.m : wd; if (!b) return;
  b.y = Math.max(0, Math.round(b.y / L) * L); b.h = Math.max(L, Math.round(b.h / L) * L);
  if (Math.abs(b.x - TRAME_MARGIN) < 28) b.x = TRAME_MARGIN + 2;
  const m = mounted.get(wd.id); if (m) { placeEl(m.el, PH ? Object.assign({ z: wd.z }, wd.m) : wd); if (m.el.trame) m.el.trame(); }
}
/* v1.76 : mêmes 5 familles chez le prof (tous les outils) et l'élève (STUDENT_TOOLS), dans le même ordre :
   « ouvre Temps, puis Minuteur » est vrai des deux côtés. Chez le prof, les favoris (★) passent en tête de leur famille. */
const SPACE_FAM = [['write', 'gelb', ['text', 'mind', 'draw', 'image', 'sticker', 'pdf', 'embed']],
  ['play', 'gruen', ['flash', 'exo', 'jeo', 'guess', 'bac', 'story', 'dice', 'goose', 'spy', 'bingo', 'codes', 'score']],
  ['time', 'pink', ['clock', 'timer', 'stopwatch', 'pomodoro', 'countdown', 'schedule']],
  ['org', 'blau', ['kanban', 'plan', 'random', 'roster', 'groups', 'seats', 'work', 'homework', 'poll', 'exit', 'parking', 'light', 'noise']],
  ['tools', 'orange', ['calc', 'rec', 'cam', 'qr']]];
const FAM_ICON = { write: 'text', play: 'flash', time: 'timer', org: 'kanban', tools: 'calc' }; // même icône de famille des deux côtés
const DEFAULT_FAV = ['clock', 'timer', 'random', 'groups', 'flash', 'exo', 'text', 'image'];
const favs = () => SPACE ? STUDENT_TOOLS.filter(k => WIDGETS[k]) : (Array.isArray(S.favTools) ? S.favTools : DEFAULT_FAV).filter(k => WIDGETS[k]);
const toolVis = k => { const d = WIDGETS[k]; return d.icon ? ICON(d.icon) : `<span class="glyph" aria-hidden="true">${d.glyph}</span>`; };
const ALL_SVG = '<svg viewBox="0 0 20 20" width="32" height="32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><path d="M14.5 11.5v6M11.5 14.5h6" stroke-linecap="round"/></svg>';
function openTools() {
  let q = '';
  const card = k => `<div class="tl-card"><button class="tl-add" data-add="${k}">${toolVis(k)}<span>${T('w_' + k)}</span></button>${SPACE ? '</div>' : `
    <button class="tl-fav" data-fav="${k}" aria-pressed="${favs().includes(k)}" title="${favs().includes(k) ? T('favRemove') : T('favAdd')}" aria-label="${(favs().includes(k) ? T('favRemove') : T('favAdd'))} : ${T('w_' + k)}">${favs().includes(k) ? '★' : '☆'}</button></div>`}`;
  const body = () => { const w = fold(q).split(/\s+/).filter(Boolean), hit = k => !w.length || w.every(x => fold(T('w_' + k) + ' ' + k).includes(x));
    const html = toolFams().map(([f, c, L]) => { const M = L.filter(k => hit(k)); return M.length ? `<h3 class="tpl-h tl-fh"><span class="fam-dot" style="background:var(--d-${c})"></span>${T('sf_' + f)}</h3><div class="tl-grid">${M.map(card).join('')}</div>` : ''; }).join('');
    return html || `<p class="lbl-s">${T('noToolFound')}</p>`; };
  openDlg(`<h2>${T('allTools')}</h2>
    <div class="row"><input class="inp" type="search" id="tlQ" placeholder="${T('toolSearch')}" aria-label="${T('toolSearch')}" style="flex:1;min-width:180px">${SPACE ? '' : `<button class="btn btn--ghost btn--s" data-act="favReset">${T('resetFav')}</button>`}</div>
    ${SPACE ? '' : `<p class="lbl-s" style="margin:0">${T('favHint')}</p>`}
    <div id="tlBody">${body()}</div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button></div>`, root => {
    const inp = $('#tlQ', root); inp.focus();
    inp.oninput = () => { q = inp.value; $('#tlBody', root).innerHTML = body(); };
    inp.onkeydown = e => { if (e.key === 'Enter') { const f = $('[data-add]', root); if (f) f.click(); } };
    root.onclick = e => {
      const a = e.target.closest('[data-add]'); if (a) { closeDlg(); addWidget(a.dataset.add); return; }
      const fv = e.target.closest('[data-fav]');
      if (fv) { const k = fv.dataset.fav, F = favs(); S.favTools = F.includes(k) ? F.filter(x => x !== k) : [...F, k]; save(); renderDock(); $('#tlBody', root).innerHTML = body(); return; }
      if (e.target.closest('[data-act=favReset]')) { S.favTools = [...DEFAULT_FAV]; save(); renderDock(); $('#tlBody', root).innerHTML = body(); }
    };
  }, true);
}
document.addEventListener('pointerdown', e => { const pop = $('#bgPop'); if (pop && !pop.hidden && !e.target.closest('#bgPop, [data-act=bgpop]')) { pop.hidden = true; const b = $('[data-act=bgpop]'); if (b) b.setAttribute('aria-expanded', 'false'); } });
document.addEventListener('keydown', e => { const pop = $('#bgPop'); if (e.key === 'Escape' && pop && !pop.hidden) { pop.hidden = true; const b = $('[data-act=bgpop]'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); } } });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.w.is-mv')) board.querySelectorAll('.w.is-mv').forEach(x => { x.classList.remove('is-mv'); const bb = $('.w-mv', x); if (bb) bb.setAttribute('aria-pressed', 'false'); }); }, true);
const PHONE_SVG = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="1.5" width="10" height="17" rx="2.2"/><path d="M9 15.5h2" stroke-linecap="round"/></svg>';
/* page élève (espace créatif) : outils rangés en 5 familles, chacune ouvre un petit menu au-dessus de la barre,
   pour que Précédente / Suivante restent visibles même avec beaucoup d'outils */
function toolFams() {
  const ok = SPACE ? (k => STUDENT_TOOLS.includes(k)) : (() => true), F = SPACE ? [] : favs();
  const got = new Set(), fams = SPACE_FAM.map(([f, c, L]) => { const M = L.filter(k => WIDGETS[k] && ok(k)); M.forEach(k => got.add(k)); return [f, c, [...M.filter(k => F.includes(k)), ...M.filter(k => !F.includes(k))]]; });
  const rest = Object.keys(WIDGETS).filter(k => ok(k) && !got.has(k) && (!SPACE || STUDENT_TOOLS.includes(k))); if (rest.length) fams[fams.length - 1][2].push(...rest);
  return fams.filter(x => x[2].length);
}
function spaceFamBtns() {
  const fams = toolFams(), F = SPACE ? [] : favs();
  return fams.map(([f, c, M]) => `<button class="tool tool--fam" data-sfam="${f}" aria-expanded="false" aria-controls="famPop" title="${M.map(k => T('w_' + k)).join(', ')}"><span class="fam-dot" style="background:var(--d-${c})">${toolVis(FAM_ICON[f] && WIDGETS[FAM_ICON[f]] ? FAM_ICON[f] : M[0])}</span><span>${T('sf_' + f)}<span class="fam-ar"> ▴</span></span></button>`).join('')
    + `<div class="fam-pop" id="famPop" role="group" hidden>${fams.map(([f, c, M]) => `<div class="fam-list" data-fl="${f}" hidden>${M.map(k => `<button class="tool${F.includes(k) ? ' tool--favk' : ''}" data-add="${k}">${toolVis(k)}<span>${T('w_' + k)}</span></button>`).join('')}</div>`).join('')}</div>`;
}
function famClose() { const p = $('#famPop'); if (p) p.hidden = true; document.querySelectorAll('[data-sfam]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
document.addEventListener('pointerdown', e => { const p = $('#famPop'); if (p && !p.hidden && !e.target.closest('#famPop, [data-sfam]')) famClose(); });
function renderDock() {
  const p = page();
  $('#dock').innerHTML = `<button class="tool tool--hide" data-act="hideDock" title="${T('hideDock')}">${DOCK_SVG(false)}<span>${T('hideDockShort')}</span></button><button class="tool tool--pin" data-act="dockPin" aria-pressed="${S.dockAuto === false}" title="${S.dockAuto === false ? T('dockPinOn') : T('dockPinOff')}">${PIN_SVG}<span>${S.dockAuto === false ? T('dockPinned') : T('dockAuto')}</span></button><span class="dock-sep"></span>` + spaceFamBtns()
    + `<button class="tool tool--all" data-act="allTools" title="${T('allToolsHint')}">${ALL_SVG}<span>${T('allTools')}</span></button>` + `<span class="sp"></span><span id="dockNav" class="dock-nav"></span><span class="dock-sep"></span>
    <div class="bgpick"><button type="button" class="bg-cur" data-act="bgpop" aria-expanded="false" aria-controls="bgPop" title="${T('background')}"><span class="bg-dot" style="background:${p.bg === 'image' ? 'linear-gradient(135deg, #29B8D8, #8CC63F 50%, #F5C300)' : ((BGS.find(b => b[0] === p.bg) || BGS[0])[1])}"></span><span class="lbl-s">${T('background')}</span></button>
    <div class="bg-pop" id="bgPop" role="group" aria-label="${T('background')}" hidden>${BGS.map(([k, c]) => `<button class="sw" style="background:${c}" data-bg="${k}" aria-pressed="${p.bg === k}" aria-label="${T('bg_' + k)}" title="${T('bg_' + k)}"></button>`).join('')}
    <label class="btn btn--s btn--ghost" title="${T('bgImageHint')}" ${p.bg === 'image' ? 'style="background:var(--d-gris1)"' : ''}>${T('bg_image')}<input type="file" accept="image/*" hidden data-role="bgimg"></label>
    <button type="button" class="btn btn--s ${p.book ? '' : 'btn--ghost'} book-btn" data-act="book" aria-pressed="${!!p.book}" title="${T('bookHint')}">${T('bookView')}</button></div></div>
    <span class="dock-sep"></span><div class="phpick"><button class="btn btn--s ${PHONE_PREV ? '' : 'btn--ghost'}" data-act="phone" aria-pressed="${PHONE_PREV}" title="${T('phoneHint')}">${PHONE_SVG}<span>${T('phoneView')}</span></button>${PHONE_PREV && p.widgets.some(w => w.m) ? `<button class="btn btn--s btn--ghost" data-act="phoneReset" title="${T('phoneResetHint')}">${T('phoneReset')}</button>` : ''}</div>`;
  updStuNav();
}
/* Barre d'outils masquable : plus de place pour le tableau ; un petit bouton la fait revenir */
const DOCK_SVG = up => `<svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? 'M4 13l6-6 6 6' : 'M4 7l6 6 6-6'}"/></svg>`;
const PIN_SVG = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 14v7"/></svg>`;
/* masquage automatique de la barre d'outils : après 10 s loin de la barre, elle glisse vers le bas ;
   elle revient quand la souris (ou le doigt) s'approche du bas de l'écran. Épingle = toujours visible. */
let dockIdle = null;
const dockAutoOn = () => S.dockAuto !== false && !S.dockHidden && !(STUDENT && !SPACE);
function dockWake() {
  clearTimeout(dockIdle); if (document.body.classList.contains('dock-away')) { document.body.classList.remove('dock-away'); updStuNav(); }
  if (dockAutoOn()) dockIdle = setTimeout(dockSleep, 10000);
}
function dockSleep() {
  if (!dockAutoOn()) return;
  const d = $('#dock'); if (d && (d.matches(':hover') || d.querySelector(':focus-visible') || ($('#bgPop') && !$('#bgPop').hidden) || ($('#famPop') && !$('#famPop').hidden) || document.querySelector('.tools-dlg[open], dialog[open]'))) { dockIdle = setTimeout(dockSleep, 5000); return; }
  document.body.classList.add('dock-away'); updStuNav();
}
document.addEventListener('pointermove', e => { if (!dockAutoOn()) return; if (e.clientY > innerHeight - 70 || (e.target.closest && e.target.closest('#dock'))) dockWake(); }, { passive: true });
document.addEventListener('pointerdown', e => { if (dockAutoOn() && e.clientY > innerHeight - 90) dockWake(); }, { passive: true });
function applyDock() {
  document.body.classList.toggle('dock-auto', dockAutoOn());
  if (!dockAutoOn()) { clearTimeout(dockIdle); document.body.classList.remove('dock-away'); } else if (!dockIdle) dockWake();
  document.body.classList.toggle('dock-hidden', !!S.dockHidden || (!!STUDENT && !SPACE));
  let b = $('#dockShow');
  if (!b) { b = document.createElement('button'); b.id = 'dockShow'; b.className = 'dock-show'; b.onclick = () => { S.dockHidden = false; save(); applyDock(); updStuNav(); }; document.body.appendChild(b); }
  b.innerHTML = `${DOCK_SVG(true)}<span>${T('showDock')}</span>`; b.title = T('showDock'); b.hidden = !S.dockHidden;
  applyTop();
}
/* même chose pour le bandeau supérieur : il remonte après 10 s et revient quand on approche du haut de l'écran.
   Épingle propre au bandeau (S.topAuto). Jamais sur la page élève. */
let topIdle = null;
const topAutoOn = () => false; // v1.80.1 (Tony) : bandeau toujours fixe, le masquage auto cachait le contenu et cassait le rythme
function topWake() {
  clearTimeout(topIdle); document.body.classList.remove('top-away');
  if (topAutoOn()) topIdle = setTimeout(topSleep, 10000);
}
function topSleep() {
  if (!topAutoOn()) return;
  const t = document.querySelector('.top'), m = $('#topLangMenu');
  if (t && (t.matches(':hover') || t.querySelector(':focus-visible') || (m && !m.hidden) || document.querySelector('.prof, dialog[open]'))) { topIdle = setTimeout(topSleep, 5000); return; }
  document.body.classList.add('top-away');
}
document.addEventListener('pointermove', e => { if (!topAutoOn()) return; const away = document.body.classList.contains('top-away'); if ((away ? e.clientY < 16 : e.clientY < 64) || (e.target.closest && e.target.closest('.top'))) topWake(); }, { passive: true });
let topWokeAt = 0;
document.addEventListener('pointerdown', e => { if (!topAutoOn()) return; const away = document.body.classList.contains('top-away'); if (away ? e.clientY < 24 : e.clientY < 64) { if (away) topWokeAt = Date.now(); topWake(); } }, { passive: true });
document.addEventListener('keydown', e => { if (topAutoOn() && e.key === 'Tab') topWake(); });
document.addEventListener('click', e => { if ((document.body.classList.contains('top-away') || Date.now() - topWokeAt < 800) && e.target.closest && e.target.closest('.top')) { e.preventDefault(); e.stopPropagation(); topWake(); } }, true);
function applyTop() {
  if (STUDENT || STUDENT_PAGE || !topAutoOn()) { ['#topPin', '#topHide'].forEach(x => { const p = $(x); if (p) p.remove(); }); clearTimeout(topIdle); topIdle = null; document.body.classList.remove('top-auto', 'top-away'); return; }
  const box = document.querySelector('.top-actions'); if (!box) return;
  let b = $('#topPin');
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'topPin'; b.className = 'top-btn top-pin'; b.onclick = () => { S.topAuto = S.topAuto === false; save(); applyTop(); }; box.insertBefore(b, box.firstChild); }
  let h = $('#topHide');
  if (!h) { h = document.createElement('button'); h.type = 'button'; h.id = 'topHide'; h.className = 'top-btn top-pin'; h.innerHTML = DOCK_SVG(true); h.title = T('topHide'); h.setAttribute('aria-label', T('topHide'));
    h.onclick = e => { e.stopPropagation(); if (S.topAuto === false) { S.topAuto = true; save(); applyTop(); } clearTimeout(topIdle); topIdle = null; document.activeElement && document.activeElement.blur(); document.body.classList.add('top-away'); };
    box.insertBefore(h, b.nextSibling); }
  h.title = T('topHide'); h.setAttribute('aria-label', T('topHide'));
  const auto = topAutoOn();
  b.innerHTML = PIN_SVG; b.setAttribute('aria-pressed', String(!auto)); b.title = auto ? T('topPinOff') : T('topPinOn'); b.setAttribute('aria-label', b.title);
  document.body.classList.toggle('top-auto', auto);
  if (!auto) { clearTimeout(topIdle); topIdle = null; document.body.classList.remove('top-away'); } else if (!topIdle) topWake();
}
{ let lastProf = false; // l'espace prof (prof.js) bascule la classe prof-open : le bandeau y redevient fixe
  new MutationObserver(() => { const o = document.body.classList.contains('prof-open'); if (o !== lastProf) { lastProf = o; applyTop(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
$('#dock').addEventListener('click', e => {
  const a = e.target.closest('[data-add]'); if (a) { famClose(); addWidget(a.dataset.add); return; }
  const sf = e.target.closest('[data-sfam]');
  if (sf) { const pop = $('#famPop'), was = sf.getAttribute('aria-expanded') === 'true'; famClose(); if (was || !pop) return;
    pop.querySelectorAll('[data-fl]').forEach(l => l.hidden = l.dataset.fl !== sf.dataset.sfam); pop.hidden = false; sf.setAttribute('aria-expanded', 'true');
    const r = sf.getBoundingClientRect(); pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px'; pop.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))) + 'px'; return; }
  if (e.target.closest('[data-act=hideDock]')) { S.dockHidden = true; save(); applyDock(); updStuNav(); return; }
  if (e.target.closest('[data-act=dockPin]')) { S.dockAuto = S.dockAuto === false; save(); applyDock(); renderDock(); updStuNav(); return; }
  if (e.target.closest('[data-act=allTools]')) { openTools(); return; }
  const bp = e.target.closest('[data-act=bgpop]');
  if (bp) { const pop = $('#bgPop'), on = pop.hidden; pop.hidden = !on; bp.setAttribute('aria-expanded', on);
    if (on) { const r = bp.getBoundingClientRect(); pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px'; pop.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))) + 'px'; } return; }
  if (e.target.closest('[data-act=phone]')) { PHONE_PREV = !PHONE_PREV; document.body.classList.toggle('phone-prev', PHONE_PREV); renderBoard(); return; }
  if (e.target.closest('[data-act=phoneReset]')) { confirmBox(T('phoneResetQ'), T('phoneReset')).then(ok => { if (!ok) return; page().widgets.forEach(w => { delete w.m; }); save(); renderBoard(); }); return; }
  if (e.target.closest('[data-act=glass]')) { const p = page(); p.glass = !p.glass; if (!p.glass) delete p.glass; board.classList.toggle('glass', !!p.glass); save(); renderDock(); glassTune(); return; }
  if (e.target.closest('[data-act=book]')) { const p = page(); p.book = !p.book; if (!p.book) delete p.book; board.classList.toggle('book', !!p.book); save(); renderDock(); const pop = $('#bgPop'), bp = $('[data-act=bgpop]'); if (pop && bp) { pop.hidden = false; bp.setAttribute('aria-expanded', 'true'); const r = bp.getBoundingClientRect(); pop.style.bottom = Math.round(innerHeight - r.top + 8) + 'px'; pop.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))) + 'px'; } return; }
  const bg = e.target.closest('[data-bg]'); if (bg) { const p = page(); p.bg = bg.dataset.bg; delete p.bgImg; board.dataset.bg = p.bg; board.style.backgroundImage = ''; save(); renderDock(); glassTune(); if (p.widgets.some(w => w.type === 'text' && w.state.onTrame)) renderBoard(); }
});
$('#dock').addEventListener('change', async e => {
  if (e.target.dataset.role !== 'bgimg' || !e.target.files[0]) return;
  const p = page(), prev = [p.bg, p.bgImg];
  p.bgImg = await shrinkImage(e.target.files[0], 1920); p.bg = 'image';
  if (!save(true)) { [p.bg, p.bgImg] = prev; alertBox(T('storageFull')); }
  renderBoard();
});

/* ---------- Boîte de dialogue générique ---------- */
const dlg = $('#dlg');
dlg.addEventListener('close', () => { if (HOME) setTimeout(() => { if (HOME && !dlg.open) renderHome(); }, 0); });
function openDlg(html, onReady, wide) {
  dlg.classList.toggle('dlg--wide', !!wide); $('#dlgBody').innerHTML = html; if (!dlg.open) dlg.showModal(); onReady && onReady($('#dlgBody'));
}
function closeDlg() { if (dlg.open) dlg.close(); }
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); if (e.target.closest('[data-act=closeDlg]')) closeDlg(); });
function confirmBox(msg, okLabel) {
  return new Promise(res => {
    openDlg(`<h2>${T('confirm')}</h2><p>${msg}</p><div class="row row--end"><button class="btn btn--ghost" data-r="0">${T('cancel')}</button><button class="btn" data-r="1">${okLabel || T('ok')}</button></div>`, body => {
      body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { dlg.removeEventListener('close', onClose); closeDlg(); res(b.dataset.r === '1'); });
    });
    // un « close » en attente d'un dialogue précédent ne doit pas répondre « non » à la place de l'utilisateur
    function onClose() { if (dlg.open) return; dlg.removeEventListener('close', onClose); res(false); }
    dlg.addEventListener('close', onClose);
  });
}

function pageMenu(i) {
  const p = S.pages[i];
  const sib = d => { for (let j = i + d; j >= 0 && j < S.pages.length; j += d) if (S.pages[j].course === p.course) return j; return -1; };
  openDlg(`<h2>${T('pageSettings')}</h2>
    <label class="field"><span>${T('pageName')}</span><input class="inp" id="pgName" value="${esc(p.name)}" placeholder="${esc(pageName(p, i))}"></label>
    <label class="field"><span>${T('course')}</span><select class="inp" id="pgCourse">${S.courses.map(c => `<option value="${c.id}" ${c.id === p.course ? 'selected' : ''}>${esc(courseName(c))}</option>`).join('')}</select></label>
    <div class="pg-sec"><h3>${T('pgSecShare')}</h3>
      <div class="pg-main">
        <button class="pg-big" data-m="share"><b>${T('share')} ↗</b><span>${T('pgShareSub')}</span></button>
        <button class="pg-big" data-m="export"><b>${T('expBtn')} ↓</b><span>${T('pgExpSub')}</span></button>
      </div></div>
    <div class="pg-sec"><h3>${T('pgSecOrg')}</h3>
      <div class="field"><span>${T('tagsLbl')}</span><div class="tag-ed" id="pgTagEd"></div></div>
      <label class="field"><span>${T('chapter')}</span><select class="inp" id="pgChap"><option value="">${T('chapNone')}</option>${chapsOf(courseById(p.course)).map(h => `<option value="${h.id}" ${p.chap === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}<option value="__new">+ ${T('chapAdd')}…</option></select></label>
      <div class="row">
        <button class="btn btn--ghost btn--s" data-m="left" ${sib(-1) < 0 ? 'disabled' : ''}>↑ ${T('moveUp')}</button>
        <button class="btn btn--ghost btn--s" data-m="right" ${sib(1) < 0 ? 'disabled' : ''}>↓ ${T('moveDown')}</button>
        <button class="btn btn--ghost btn--s" data-m="pin">${isPinned(p) ? '★ ' + T('unpinTab') : '☆ ' + T('pinTab')}</button>
        <button class="btn btn--ghost btn--s" data-m="dup">${T('duplicate')}</button>
      </div></div>
    <details class="pg-more"><summary>${T('pgMore')}</summary>
      <div class="pg-sec"><h3>${T('pgSecTpl')}</h3><div class="row">
        <button class="btn btn--ghost btn--s" data-m="tpl" ${p.widgets.length ? '' : 'disabled'}>${T('saveTpl')}</button>
        <button class="btn btn--ghost btn--s" data-m="applyTpl">${T('tplApply')}</button>
      </div></div>
      <div class="pg-sec"><h3>${T('pgSecTools')}</h3><div class="row">
        <button class="btn btn--ghost btn--s" data-m="tidy" ${p.widgets.length ? '' : 'disabled'}>${T('tidyPage')}</button>
        <button class="btn btn--ghost btn--s" data-m="catcol" ${p.widgets.length ? '' : 'disabled'} title="${T('catColHint')}">${T('catCol')}</button>
      </div></div>
      <div class="pg-sec"><h3>${T('scaleTitle')}</h3><label class="chk"><input type="checkbox" id="pgScale" ${p.noScale ? '' : 'checked'}> ${T('scaleFit')}</label>
        <p class="lbl-s" style="margin:2px 0 6px">${T('scaleFitHint')}${p.ref && i === S.current && !p.noScale ? ` (${Math.round(ZS * 100)} %)` : ''}</p>
        <div class="row"><button class="btn btn--ghost btn--s" data-m="refHere" ${i === S.current ? '' : 'disabled'}>${T('scaleHere')}</button></div></div>
      <div class="pg-sec pg-danger"><h3>${T('pgSecDanger')}</h3><div class="row">
        <button class="btn btn--ghost btn--s" data-m="clear">${T('clearPage')}</button>
        <button class="btn btn--black btn--s" data-m="del" ${S.pages.length < 2 ? 'disabled' : ''}>${T('deletePage')}</button>
      </div></div>
    </details>
    <div class="row row--end"><button class="btn" data-m="ok">${T('ok')}</button></div>`, body => {
    const inp = $('#pgName', body); inp.focus(); inp.select();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-m=ok]', body).click(); } };
    // étiquettes : écrire un nom → « Ajouter » ; clic sur une étiquette = couleur (pour toutes les pages) ou retirer / supprimer
    let tagSel = '';
    const tagEd = () => { const mine = pgTags(p), others = allTags().filter(([t]) => !mine.some(m => fold(m) === fold(t))), sel = tagSel && mine.find(m => fold(m) === fold(tagSel));
      $('#pgTagEd', body).innerHTML = `<div class="tag-add"><input class="inp" id="pgTagIn" maxlength="30" placeholder="${T('tagNewPh')}" enterkeyhint="done"><button type="button" class="btn btn--s" data-tagnew="1">+ ${T('tagAdd')}</button></div>
        <div class="tag-row tag-mine">${mine.length ? mine.map(t => `<button type="button" class="tag ${tagCol(t)}" data-tagme="${esc(t)}" aria-pressed="${!!sel && fold(sel) === fold(t)}">${esc(t)} ▾</button>`).join('') : `<span class="lbl-s">${T('tagNone')}</span>`}</div>
        ${sel ? `<div class="tag-pop"><b>${esc(sel)}</b><span class="lbl-s">${T('tagColAll')}</span><span class="tag-cols">${TAG_COLS.map(c => `<button type="button" class="pdfv-sw" data-tagc="${c}" style="background:var(--d-${c})" aria-label="${c}" aria-pressed="${tagCol(sel) === 'tag--' + c}"></button>`).join('')}</span>
          <span class="row"><button type="button" class="btn btn--ghost btn--s" data-tagrm="1">${T('tagRemove')}</button><button type="button" class="btn btn--black btn--s" data-tagdel="1">${T('tagDelAll')}</button></span></div>` : ''}
        ${others.length ? `<p class="lbl-s tag-oth">${T('tagOthers')}</p><div class="tag-row">${others.slice(0, 40).map(([t]) => `<button type="button" class="tag ${tagCol(t)}" data-tagadd="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>` : ''}`;
      const ti = $('#pgTagIn', body); ti.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addTag(ti.value); } }; };
    const setTags = L => { if (L.length) p.tags = L; else delete p.tags; save(); };
    const addTag = v => { const t = parseTags(v)[0]; if (!t) { $('#pgTagIn', body).focus(); return; } const d = tagReg(t), L = pgTags(p); if (!L.some(x => fold(x) === fold(t)) && L.length < 12) L.push(d.n); setTags(L); tagSel = ''; tagEd(); $('#pgTagIn', body).focus(); };
    tagEd();
    body.onclick = async e => {
      if (e.target.closest('[data-tagnew]')) { addTag($('#pgTagIn', body).value); return; }
      const tme = e.target.closest('[data-tagme]'); if (tme) { tagSel = fold(tagSel) === fold(tme.dataset.tagme) ? '' : tme.dataset.tagme; tagEd(); return; }
      const tc = e.target.closest('[data-tagc]'); if (tc && tagSel) { tagReg(tagSel).c = tc.dataset.tagc; save(); tagEd(); return; }
      if (e.target.closest('[data-tagrm]') && tagSel) { setTags(pgTags(p).filter(x => fold(x) !== fold(tagSel))); tagSel = ''; tagEd(); return; }
      if (e.target.closest('[data-tagdel]') && tagSel) { const t = tagSel, n = S.pages.filter(x => pgTags(x).some(y => fold(y) === fold(t))).length;
        if (!(await confirmBox(T('tagDelQ').replace('{t}', esc(t)).replace('{n}', n), T('tagDelAll')))) { pageMenu(S.pages.indexOf(p)); return; }
        S.pages.forEach(x => { const L = pgTags(x).filter(y => fold(y) !== fold(t)); if (L.length) x.tags = L; else delete x.tags; }); S.tags = tagDB().filter(d => fold(d.n) !== fold(t)); save(); pageMenu(S.pages.indexOf(p)); return; }
      const ta = e.target.closest('[data-tagadd]'); if (ta) { addTag(ta.dataset.tagadd); return; }
      const b = e.target.closest('[data-m]'); if (!b) return;
      const oldCourse = p.course; p.name = inp.value.trim(); p.course = $('#pgCourse', body).value || p.course;
      const chv = $('#pgChap', body).value;
      if (p.course !== oldCourse) delete p.chap;
      else if (chv === '__new') { const h = addChap(p.course, ''); if (h) p.chap = h.id; }
      else if (chv) p.chap = chv; else delete p.chap;
      orderChaps(p.course); i = S.pages.indexOf(p);
      if ($('#pgScale', body).checked) delete p.noScale; else p.noScale = true;
      const m = b.dataset.m;
      if (m === 'refHere') { const r = board.getBoundingClientRect(); if (r.width >= 50 && r.height >= 50) p.ref = { w: Math.round(r.width), h: Math.round(r.height) }; }
      if (m === 'left' || m === 'right') { const j = sib(m === 'left' ? -1 : 1); if (j >= 0) { [S.pages[i], S.pages[j]] = [S.pages[j], S.pages[i]]; S.current = j; } }
      if (m === 'tpl') { save(); renderTabs(); saveAsTemplate(i); return; }
      if (m === 'applyTpl') { closeDlg(); save(); renderTabs(); openTemplates(i); return; }
      if (m === 'pin') p.pinned = !isPinned(p);
      if (m === 'tidy') tidyPage(p);
      if (m === 'catcol') p.widgets.forEach(w => { if (CAT_COLOR[w.type]) w.color = CAT_COLOR[w.type]; }); // couleurs seulement, positions inchangées
      if (m === 'share') { closeDlg(); save(); renderTabs(); shareDlg(p.course); return; }
      if (m === 'export') { closeDlg(); save(); renderTabs(); exportDlg(p.course); return; }
      if (m === 'dup') { const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.name = (p.name || pageName(p, i)) + ' (2)'; c.widgets.forEach(w => w.id = uid()); S.pages.splice(i + 1, 0, c); S.current = i + 1; }
      if (m === 'clear') { closeDlg(); if (await confirmBox(T('clearPageQ'))) { p.widgets = []; } }
      if (m === 'del') { closeDlg(); if (await confirmBox(T('deletePageQ').replace('{p}', esc(pageName(p, i))), T('deletePage'))) { S.pages.splice(i, 1); S.current = Math.max(0, Math.min(S.current, S.pages.length - 1)); } }
      closeDlg(); save(); renderTabs(); renderBoard();
    };
  });
}

/* ---------- Modèles de pages : fournis + enregistrés par chaque prof ----------
   Positions en fractions du tableau (x, y, w, h entre 0 et 1) pour s'adapter à tous les écrans. */
const BUILTIN_TPL = [
  { id: 'b-input', name: 'tpl_input', desc: 'tpl_input_d', widgets: [
    ['plan', .02, .03, .30, .62, () => ({ title: T('tpl_input'), mode: 'check', items: [{ t: T('tpl_i1'), d: false, icon: 'ear-hearing' }, { t: T('tpl_i2'), d: false, icon: 'collaborations-idea' }, { t: T('tpl_i3'), d: false, icon: 'chat-two-bubbles-oval' }, { t: T('tpl_i4'), d: false, icon: 'book-reading' }] })],
    ['timer', .34, .03, .30, .40, () => ({ dur: 600, remaining: 600 })],
    ['work', .66, .03, .32, .40, () => ({ vol: 0, soc: 0, act: 0 })],
    ['homework', .34, .47, .40, .48, () => ({})],
    ['clock', .76, .47, .22, .30, () => ({})]] },
  { id: 'b-groups', name: 'tpl_groups', desc: 'tpl_groups_d', widgets: [
    ['groups', .02, .03, .50, .70, () => ({})],
    ['timer', .54, .03, .26, .40, () => ({ dur: 1200, remaining: 1200 })],
    ['light', .82, .03, .16, .60, () => ({ on: 2 })],
    ['work', .54, .47, .26, .40, () => ({ vol: 1, soc: 2, act: null })]] },
  { id: 'b-start', name: 'tpl_start', desc: 'tpl_start_d', widgets: [
    ['clock', .02, .03, .26, .34, () => ({})],
    ['schedule', .02, .41, .34, .54, () => ({})],
    ['plan', .38, .03, .30, .62, () => ({ title: T('tpl_today'), mode: 'list', items: [] })],
    ['homework', .70, .03, .28, .50, () => ({})],
    ['random', .70, .57, .28, .38, () => ({})]] },
  { id: 'b-vocab', name: 'tpl_vocab', desc: 'tpl_vocab_d', widgets: [
    ['flash', .02, .03, .48, .62, () => ({})],
    ['random', .52, .03, .30, .45, () => ({ classId: '__list' })],
    ['timer', .52, .52, .30, .40, () => ({ dur: 300, remaining: 300 })]] },
  { id: 'b-test', name: 'tpl_test', desc: 'tpl_test_d', widgets: [
    ['clock', .02, .03, .30, .40, () => ({})],
    ['timer', .34, .03, .36, .50, () => ({ dur: 2700, remaining: 2700 })],
    ['work', .72, .03, .26, .40, () => ({ vol: 0, soc: 0, act: 2 })],
    ['light', .02, .47, .14, .48, () => ({ on: 0 })],
    ['text', .18, .57, .52, .38, () => ({})]] },
  { id: 'b-minute', name: 'tpl_minute', desc: 'tpl_minute_d', widgets: [
    ['text', .02, .03, .40, .40, () => ({ size: 22, html: T('tpl_minuteRules'), _color: 'orange' })],
    ['random', .44, .03, .32, .40, () => ({ classId: '__list', list: T('tpl_minuteTopics'), noRepeat: true })],
    ['timer', .78, .03, .20, .40, () => ({ dur: 60, remaining: 60 })],
    ['random', .02, .47, .30, .48, () => ({ noRepeat: true })],
    ['score', .34, .47, .64, .48, () => ({ teams: [{ n: T('tpl_team') + ' 1', p: 0 }, { n: T('tpl_team') + ' 2', p: 0 }], step: 1 })]] },
  { id: 'b-debate', name: 'tpl_debate', desc: 'tpl_debate_d', widgets: [
    ['random', .02, .03, .32, .42, () => ({ classId: '__list', list: T('tpl_debateTopics'), noRepeat: true })],
    ['poll', .02, .49, .32, .46, () => ({ kind: 'thumbs', q: T('tpl_debateQ') })],
    ['kanban', .36, .03, .40, .60, () => ({ cols: [{ t: T('tpl_for'), it: [] }, { t: T('tpl_against'), it: [] }], _color: 'gelb' })],
    ['timer', .36, .67, .40, .28, () => ({ dur: 120, remaining: 120 })],
    ['text', .78, .03, .20, .92, () => ({ size: 18, html: T('tpl_debatePhr') })]] },
  { id: 'b-kwl', name: 'tpl_kwl', desc: 'tpl_kwl_d', widgets: [
    ['kanban', .02, .03, .70, .92, () => ({ cols: [{ t: T('tpl_kwlK'), it: [] }, { t: T('tpl_kwlW'), it: [] }, { t: T('tpl_kwlL'), it: [] }], _color: 'gelb' })],
    ['plan', .74, .03, .24, .55, () => ({ title: T('tpl_steps'), mode: 'check', items: [1, 2, 3].map(i => ({ t: T('tpl_kwl' + i), d: false, icon: '' })) })],
    ['timer', .74, .62, .24, .33, () => ({ dur: 300, remaining: 300 })]] },
  { id: 'b-write', name: 'tpl_write', desc: 'tpl_write_d', widgets: [
    ['random', .02, .03, .34, .40, () => ({ classId: '__list', list: T('tpl_writePrompts'), noRepeat: true })],
    ['image', .02, .47, .34, .48, () => ({})],
    ['text', .38, .03, .38, .92, () => ({ size: 22, html: '', _color: 'gelb' })],
    ['timer', .78, .03, .20, .38, () => ({ dur: 600, remaining: 600 })],
    ['plan', .78, .45, .20, .50, () => ({ title: '', mode: 'crit', items: [1, 2, 3].map(i => ({ t: T('tpl_writeC' + i), d: false, icon: '' })) })]] },
  { id: 'b-end', name: 'tpl_end', desc: 'tpl_end_d', widgets: [
    ['homework', .02, .03, .40, .55, () => ({})],
    ['exit', .44, .03, .34, .55, () => ({})],
    ['plan', .80, .03, .18, .55, () => ({ title: T('tpl_endTidy'), mode: 'check', items: [1, 2, 3, 4].map(i => ({ t: T('tpl_endC' + i), d: false, icon: '' })) })],
    ['clock', .02, .62, .20, .33, () => ({})],
    ['timer', .24, .62, .20, .33, () => ({ dur: 180, remaining: 180 })],
    ['text', .46, .62, .52, .33, () => ({ size: 22, html: T('tpl_endTxt') })]] },
  { id: 'b-break', name: 'tpl_break', desc: 'tpl_break_d', widgets: [
    ['random', .02, .03, .48, .52, () => ({ classId: '__list', list: T('tpl_breakQs'), noRepeat: true })],
    ['poll', .52, .03, .46, .52, () => ({ kind: 'abcd', q: T('tpl_breakVote'), labels: ['A', 'B'] })],
    ['timer', .02, .59, .24, .36, () => ({ dur: 180, remaining: 180 })],
    ['text', .28, .59, .70, .36, () => ({ size: 22, html: T('tpl_breakOdd') })]] },
  { id: 'b-lignes', name: 'tpl_lignes', desc: 'tpl_lignes_d', bg: 'lignes', book: true, widgets: [
    ['text', .05, .04, .42, .88, () => ({ onTrame: true, size: 22, html: '' })],
    ['text', .55, .04, .42, .88, () => ({ onTrame: true, size: 22, html: '' })]] },
  { id: 'b-seyes', name: 'tpl_seyes', desc: 'tpl_seyes_d', bg: 'seyes', widgets: [
    ['text', .05, .04, .9, .14, () => ({ onTrame: true, size: 40, html: '' })],
    ['text', .05, .2, .9, .74, () => ({ onTrame: true, size: 22, html: '' })]] },
  { id: 'b-carreaux', name: 'tpl_carreaux', desc: 'tpl_carreaux_d', bg: 'carreaux', widgets: [
    ['text', .05, .04, .55, .88, () => ({ onTrame: true, size: 22, html: '' })],
    ['calc', .64, .04, .33, .6, () => ({})]] }];
function boardBox() { const r = board.getBoundingClientRect(); return { W: Math.max(600, r.width), H: Math.max(400, r.height) }; }
function tplWidgets(tpl, p, W, H) {
  return tpl.widgets.filter(w => WIDGETS[w[0]] && (!SPACE || STUDENT_TOOLS.includes(w[0]))).map(([type, x, y, w, h, st]) => {
    const wd = { id: uid(), type, x: Math.round(x * W), y: Math.round(y * H), w: Math.round(w * W), h: Math.round(h * H), z: ++S.z,
      state: Object.assign(WIDGETS[type].init(), typeof st === 'function' ? st() : JSON.parse(JSON.stringify(st || {}))) };
    if (wd.state._color) { wd.color = wd.state._color; delete wd.state._color; }
    clampBox(wd, { W, H }); if (wd.type === 'text' && wd.state.onTrame && (TRAME_LINE[p.bg])) { const L = TRAME_LINE[p.bg]; wd.y = Math.round(wd.y / L) * L; wd.h = Math.max(L, Math.round(wd.h / L) * L); if (Math.abs(wd.x - TRAME_MARGIN) < 40) wd.x = TRAME_MARGIN + 2; }
    return withCatColor(wd);
  });
}
// appliquer un modèle à une page existante : fond (+ cahier ouvert, verre) ; outils du modèle ajoutés par-dessus si demandé
function applyTemplate(p, tpl, withWidgets) {
  p.bg = tpl.bg || 'blanc'; if (tpl.bgImg) p.bgImg = tpl.bgImg; else delete p.bgImg;
  delete p.glass; if (OLD_BG[p.bg]) p.bg = OLD_BG[p.bg]; if (tpl.book) p.book = true; else delete p.book;
  if (withWidgets) { const r = p.ref && p.ref.w > 50 ? { W: p.ref.w, H: p.ref.h } : boardBox(); p.widgets.push(...tplWidgets(tpl, p, r.W, r.H)); }
}
function pageFromTemplate(tpl) {
  const { W, H } = boardBox();
  const p = newPage(tpl.builtin ? T(tpl.name) : tpl.name); p.bg = tpl.bg || 'blanc'; if (tpl.bgImg) p.bgImg = tpl.bgImg; sober(p); if (tpl.book) p.book = true; p.ref = { w: Math.round(W), h: Math.round(H) };
  p.widgets = tplWidgets(tpl, p, W, H);
  return p;
}
function saveAsTemplate(i) {
  const p = S.pages[i], bb = boardBox(), W = p.ref ? p.ref.w : bb.W, H = p.ref ? p.ref.h : bb.H;
  openDlg(`<h2>${T('saveTpl')}</h2>
    <label class="field"><span>${T('tplName')}</span><input class="inp" id="tplName" value="${esc(p.name || '')}" required></label>
    <p class="lbl-s" style="margin:0">${T('saveTplHint')}</p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="tplOk">${T('save')}</button></div>`, body => {
    const inp = $('#tplName', body); inp.focus(); inp.select();
    const ok = () => {
      const name = inp.value.trim() || pageName(p, i);
      // l'état des widgets est copié, sauf les résultats du moment (tirages, votes, chronos en cours)
      const reset = { random: { drawn: [], last: null }, poll: { counts: [0, 0, 0, 0] }, exit: { counts: [0, 0, 0] }, parking: { qs: [] }, bac: { letter: '', used: [], endAt: null, left: null }, spy: { g: null, used: [] }, jeo: { sc: [], done: {}, cur: null, rev: false, turn: 0 }, guess: { sc: [], g: null }, bingo: { drawn: [], cur: null, seed: '' }, codes: { g: null }, timer: { endAt: null }, stopwatch: { start: null, acc: 0, laps: [] }, pomodoro: { endAt: null }, flash: { pos: 0, known: [], flipped: false } };
      const widgets = p.widgets.map(w => [w.type, +(w.x / W).toFixed(3), +(w.y / H).toFixed(3), +(w.w / W).toFixed(3), +(w.h / H).toFixed(3), Object.assign(JSON.parse(JSON.stringify(w.state || {})), reset[w.type] || {}, w.color ? { _color: w.color } : {})]);
      S.templates = S.templates || []; S.templates.push({ id: uid(), name, bg: p.bg, bgImg: p.bg === 'image' ? p.bgImg : undefined, glass: p.glass || undefined, book: p.book || undefined, widgets, created: Date.now() });
      if (!save(true)) { S.templates.pop(); alertBox(T('storageFull')); return; }
      closeDlg(); toast(T('tplSaved').replace('{n}', esc(name)));
    };
    $('#tplOk', body).onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
  });
}
function openTemplates(applyIdx) {
  const ap = Number.isInteger(applyIdx) && S.pages[applyIdx] ? S.pages[applyIdx] : null;
  const card = (t, mine) => `<div class="tpl-card"><button class="tpl-use" data-tpl="${t.id}"><b>${esc(mine ? t.name : T(t.name))}</b><span class="lbl-s">${mine ? T('nTools').replace('{n}', t.widgets.length) : T(t.desc)}</span>${tplThumb(t)}</button>
    ${mine ? `<button class="w-x" data-tpldel="${t.id}" title="${T('delete')}" aria-label="${T('delete')} ${esc(t.name)}">×</button>` : ''}</div>`;
  const mine = S.templates || [];
  openDlg(`<h2>${ap ? T('tplApply') : T('templates')}</h2>
    <p class="lbl-s" style="margin:0">${ap ? T('tplApplyHint') : T('templatesHint')}</p>
    <h3 class="tpl-h">${T('tplBuiltin')}</h3><div class="tpl-grid">${BUILTIN_TPL.filter(t => !SPACE || t.widgets.every(w => STUDENT_TOOLS.includes(w[0]))).map(t => card(t, false)).join('')}</div>
    <h3 class="tpl-h">${T('tplMine')}</h3>${mine.length ? `<div class="tpl-grid">${mine.map(t => card(t, true)).join('')}</div>` : `<p class="lbl-s" style="margin:0">${T('tplMineEmpty')}</p>`}
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button></div>`, body => {
    body.onclick = async e => {
      const u = e.target.closest('[data-tpl]');
      if (u) { const id = u.dataset.tpl, b0 = BUILTIN_TPL.find(t => t.id === id), t = b0 ? Object.assign({ builtin: true }, b0) : mine.find(x => x.id === id); if (!t) return;
        closeDlg();
        if (ap) { let all = true; if (ap.widgets.length && t.widgets.length) { all = await choiceBox(T('tplApplyQ'), [[T('tplApplyAll'), true], [T('tplApplyBg'), false]]); if (all === null) return; }
          applyTemplate(ap, t, all); S.current = S.pages.indexOf(ap); save(); renderBoard(); renderTabs(); if (SPACE) spaceEvt(); return; }
        pageFromTemplate(t); S.current = S.pages.length - 1; save(); renderBoard(); renderTabs(); return; }
      const d = e.target.closest('[data-tpldel]');
      if (d) { const t = mine.find(x => x.id === d.dataset.tpldel); if (t && await confirmBox(T('tplDelQ').replace('{n}', esc(t.name)), T('delete'))) { S.templates = S.templates.filter(x => x !== t); save(); } openTemplates(applyIdx); }
    };
  }, true);
}

function choiceBox(q, opts) { // [[libellé, valeur]…] → promesse : valeur, ou null si annulé
  return new Promise(res => { let done = false; const fin = v => { if (done) return; done = true; res(v); };
    openDlg(`<p>${q}</p><div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button>${opts.map(([l], i) => `<button class="btn ${i ? 'btn--ghost' : ''}" data-ch="${i}">${esc(l)}</button>`).join('')}</div>`, body => {
      body.onclick = e => { const b = e.target.closest('[data-ch]'); if (b) { fin(opts[+b.dataset.ch][1]); closeDlg(); } };
      const onC = () => { if (dlg.open) return; dlg.removeEventListener('close', onC); fin(null); }; dlg.addEventListener('close', onC); }); }); // l'ancienne fenêtre peut encore envoyer son « close » : on l'ignore tant que celle-ci est ouverte
}
/* ---------- Rappel de sauvegarde (toutes les données vivent dans ce navigateur) ---------- */
const BACKUP_DAYS = 14, DAY = 864e5;
function toast(html, actions) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<span>${html}</span>${(actions || []).map((a, i) => `<button class="btn btn--s ${i ? 'btn--ghost' : ''}" data-ti="${i}">${a[0]}</button>`).join('')}${actions ? '' : ''}`;
  t.hidden = false; clearTimeout(t._h);
  t.onclick = e => { const b = e.target.closest('[data-ti]'); if (b) { t.hidden = true; actions[+b.dataset.ti][1](); } };
  if (!actions) t._h = setTimeout(() => { t.hidden = true; }, 3500);
}
function hasData() { return S.classes.length > 0 || S.pages.some(p => p.widgets.length) || !!LS.get('didac-tableau-vault', null); }
function checkBackup() {
  if (STUDENT_PAGE) return;
  const now = Date.now(); S.since = S.since || now;
  if (!hasData() || (S.backupSnooze || 0) > now) return;
  const last = S.lastBackup || 0, ref = last || S.since;
  if (now - ref < BACKUP_DAYS * DAY) return;
  const days = Math.floor((now - (last || S.since)) / DAY);
  toast(last ? T('backupOld').replace('{n}', days) : T('backupNever'),
    [[T('backupNow'), () => exportBoard()], [T('later'), () => { S.backupSnooze = now + 7 * DAY; save(); }]]);
}

/* ---------- Gestion des classes ---------- */
function openClasses(editId) {
  if (editId !== undefined) return editClass(editId);
  openDlg(`<h2>${T('classes')}</h2>
    <div class="note">${T('classesNote')}</div>
    <div class="cls-list">${S.classes.length ? S.classes.map(c => `<div class="cls-item"><b>${esc(c.name)}</b><span class="lbl-s">${c.students.length} ${T('students')}</span>
      <button class="btn btn--s btn--ghost" data-edit="${c.id}">${T('edit')}</button></div>`).join('') : `<p class="lbl-s">${T('noClass')}</p>`}</div>
    <div class="row"><button class="btn" data-edit="">${T('newClass')}</button><span style="flex:1"></span>
      <button class="btn btn--ghost btn--s" data-act="exportAll">${T('exportBoard')}</button>
      <label class="btn btn--ghost btn--s">${T('importBoard')}<input type="file" accept=".json,application/json" hidden data-role="import"></label></div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button></div>`, body => {
    body.onclick = e => {
      const ed = e.target.closest('[data-edit]'); if (ed) { editClass(ed.dataset.edit || null); return; }
      if (e.target.closest('[data-act=exportAll]')) exportBoard();
    };
    $('[data-role=import]', body).onchange = e => importBoard(e.target.files[0]);
  });
}
function editClass(id) {
  const c = id ? classById(id) : null;
  openDlg(`<h2>${c ? T('editClass') : T('newClass')}</h2>
    <label class="field"><span>${T('className')}</span><input class="inp" id="clsName" value="${esc(c ? c.name : '')}" placeholder="ÜFK 2026/27"></label>
    <label class="field"><span>${T('studentList')}</span><textarea class="inp" id="clsStudents" placeholder="Anna&#10;Luca&#10;Noah">${c ? esc(c.students.map(s => s.name).join('\n')) : ''}</textarea></label>
    <div class="note note--tip"><b>${T('tip')}</b> ${T('studentTip')}</div>
    <div class="row">${c ? `<button class="btn btn--black btn--s" data-act="del">${T('deleteClass')}</button>` : ''}<span style="flex:1"></span>
      <button class="btn btn--ghost" data-act="back">${T('cancel')}</button><button class="btn" data-act="save">${T('save')}</button></div>`, body => {
    $('#clsName', body).focus();
    body.onclick = async e => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'back') return openClasses();
      if (a.dataset.act === 'del') {
        closeDlg();
        if (await confirmBox(T('deleteClassQ').replace('{c}', esc(c.name)), T('deleteClass'))) { S.classes = S.classes.filter(x => x.id !== c.id); delete S.presence[c.id]; save(); renderBoard(); }
        return openClasses();
      }
      if (a.dataset.act === 'save') {
        const name = $('#clsName', body).value.trim() || T('class');
        const lines = $('#clsStudents', body).value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const cls = c || { id: uid(), name, students: [] };
        cls.name = name;
        // garder les identifiants des élèves déjà présents (notes, absences)
        const pool = cls.students.slice();
        cls.students = lines.map(n => { const k = pool.findIndex(s => s.name === n); if (k >= 0) return pool.splice(k, 1)[0]; return { id: uid(), name: n }; });
        if (!c) S.classes.push(cls);
        save(); renderBoard(); openClasses();
        window.dispatchEvent(new Event('didac-classes'));
      }
    };
  });
}
function download(name, text, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function exportBoard() {
  S.lastBackup = Date.now(); S.backupSnooze = 0; save();
  const data = { app: 'didac-tableau', v: 1, date: new Date().toISOString(), state: S, vault: LS.get('didac-tableau-vault', null), docs: window.DidacDocs ? await window.DidacDocs.exportAll() : [] };
  download(`didac-tableau-${todayISO()}.json`, JSON.stringify(data));
}
function importBoard(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = async () => {
    try {
      const d = JSON.parse(r.result); if (d.app !== 'didac-tableau' || !d.state) throw new Error('format');
      closeDlg();
      if (!(await confirmBox(T('importQ')))) return;
      S = d.state; S.classes = S.classes || []; S.presence = S.presence || {}; ensureCourses(); S.lists = Array.isArray(S.lists) ? S.lists : []; S.exos = Array.isArray(S.exos) ? S.exos : [];
      if (d.vault) LS.set('didac-tableau-vault', d.vault);
      if (d.docs && window.DidacDocs) await window.DidacDocs.importAll(d.docs);
      save(true); applyStatic(); renderTabs(); renderBoard();
      window.dispatchEvent(new Event('didac-vault-replaced'));
    } catch (e) { openDlg(`<h2>${T('error')}</h2><p>${T('importErr')}</p><div class="row row--end"><button class="btn" data-act="closeDlg">${T('ok')}</button></div>`); }
  };
  r.readAsText(file);
}

/* ---------- Bandeau ---------- */
// EN et IT sont chargés seulement quand on les choisit (le site reste léger)
function loadLang(l, done) {
  if (window.DIDAC_I18N[l]) return done();
  const sc = document.createElement('script'); sc.src = `i18n-${l}.js?v=${window.DIDAC_V || ''}`; sc.onload = done; sc.onerror = done; document.head.appendChild(sc);
}
// langue dans le bandeau (page prof) : seulement la langue active, la liste s'ouvre au clic
(() => {
  const btn = $('#topLang'), menu = $('#topLangMenu'); if (!btn || !menu) return;
  const NAMES = { fr: 'Français', de: 'Deutsch', en: 'English', it: 'Italiano' };
  const paint = () => { const l = NAMES[S.lang] ? S.lang : 'fr'; btn.innerHTML = `${l.toUpperCase()} <span aria-hidden="true">▾</span>`; btn.title = btn.ariaLabel = 'Langue / Sprache / Language / Lingua : ' + NAMES[l];
    menu.innerHTML = Object.keys(NAMES).map(k => `<button type="button" role="menuitemradio" aria-checked="${k === l}" data-tl="${k}">${k.toUpperCase()} · ${NAMES[k]}</button>`).join(''); };
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
  menu.onclick = e => { const x = e.target.closest('[data-tl]'); if (!x) return; close(); setLang(x.dataset.tl); };
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.lang-w')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { close(); btn.focus(); } });
  window.addEventListener('didac-lang', paint); paint();
})();
function setLang(l) { loadLang(l, () => { S.lang = l; save(); applyStatic(); renderTabs(); renderBoard(); window.dispatchEvent(new Event('didac-lang')); }); }
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));
if (!window.DIDAC_I18N[S.lang]) setLang(S.lang);
$('#btnClasses').onclick = () => openClasses();
$('#btnFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
document.addEventListener('fullscreenchange', applyStatic);
let rzT; new ResizeObserver(() => { clearTimeout(rzT); rzT = setTimeout(() => { if (HOME) return; if (phoneMode() !== PH) { renderBoard(); return; } applyScale(); page().widgets.forEach(wd => { const m = mounted.get(wd.id); if (m) placeEl(m.el, boxOf(wd)); }); phSpacer(); glassTune(); }, 150); }).observe(board);


/* =====================================================================
   PARTAGE SANS SERVEUR
   Le prof choisit des pages → lien (#share=… compressé, jamais envoyé à un serveur : le # reste dans le navigateur)
   ou fichier .didac. L'élève obtient sa propre copie (cours « partagé »), modifiable ou en lecture seule,
   puis « Renvoie au prof » sa version complétée de la même façon.
   ===================================================================== */
const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function packShare(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (window.CompressionStream) { const z = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return 'z' + b64u(z); }
  return 'j' + b64u(bytes);
}
async function unpackShare(code) {
  const kind = code[0], bytes = unb64u(code.slice(1));
  const raw = kind === 'z' ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : bytes;
  return JSON.parse(new TextDecoder().decode(raw));
}
const SHARE_LINK_MAX = 8000; // au-delà, Teams / e-mail coupent souvent les liens → fichier conseillé
const DATA_IMG = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/;
/* ---------- Images des flashcards ----------
   Format (dans la liste l.imgs ou l'outil st.imgs) : [{ k: recto de la carte, src, by: auteur, lic: licence, link: page source, from: 'arasaac'|'openverse'|'photo' }]
   Banques : on garde un LIEN (stockage et liens de partage légers). Photo de l'appareil : copie réduite (320 px, JPEG).
   Seul le mot-clé recherché part vers ARASAAC / Openverse ; contenus sensibles exclus (Openverse mature=false). */
const IMG_REMOTE = /^https:\/\/(static\.arasaac\.org\/pictograms\/\d{1,7}\/\d{1,7}_(300|500)\.png|api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/)$/;
function cleanImgs(a) {
  return (Array.isArray(a) ? a : []).slice(0, 300).map(x => x && typeof x.k === 'string' && typeof x.src === 'string' && (IMG_REMOTE.test(x.src) || (DATA_IMG.test(x.src) && x.src.length < 160000))
    ? { k: x.k.slice(0, 200), src: x.src, by: String(x.by || '').slice(0, 160), lic: String(x.lic || '').slice(0, 60), link: /^https:\/\/[^\s"<>]+$/.test(x.link || '') ? String(x.link).slice(0, 400) : '', from: ['arasaac', 'openverse', 'photo'].includes(x.from) ? x.from : 'photo' } : null).filter(Boolean);
}
const IMG_SRC = {
  // lang : 'fr' | 'de' | 'it' | 'en' | 'all' (les 4 en parallèle, sans doublons)
  arasaac: async (q, lang) => {
    const one = async l => { const r = await fetch(`https://api.arasaac.org/v1/pictograms/${l}/search/${encodeURIComponent(q)}`); if (r.status === 404) return []; if (!r.ok) throw new Error(r.status); return (await r.json()).map(p => Object.assign(p, { _l: l })); };
    let all;
    if (lang === 'all') { const R = await Promise.allSettled(['fr', 'de', 'it', 'en'].map(one)); if (R.every(x => x.status === 'rejected')) throw new Error('net'); all = R.flatMap(x => x.status === 'fulfilled' ? x.value : []); }
    else all = await one(lang);
    const seen = new Set(); all = all.filter(p => Number.isInteger(p._id) && !seen.has(p._id) && seen.add(p._id));
    return all.slice(0, 48).map(p => { const lang = p._l; return { src: `https://static.arasaac.org/pictograms/${p._id}/${p._id}_300.png`, by: 'Sergio Palao / ARASAAC (Gobierno de Aragón)', lic: 'CC BY-NC-SA 4.0', link: `https://arasaac.org/pictograms/${lang}/${p._id}`, from: 'arasaac', alt: ((p.keywords || [])[0] || {}).keyword || '' }; });
  },
  openverse: async q => {
    const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&mature=false`); if (!r.ok) throw new Error(r.status);
    const lic = x => { const l = String(x.license || '').toLowerCase(); return l === 'cc0' ? 'CC0' : l === 'pdm' ? 'Public Domain' : ('CC ' + l.toUpperCase() + ' ' + (x.license_version || '')).trim(); };
    return ((await r.json()).results || []).filter(x => /^[0-9a-f-]{36}$/.test(x.id || '')).map(x => ({ src: `https://api.openverse.org/v1/images/${x.id}/thumb/`, by: String(x.creator || '').slice(0, 120), lic: lic(x), link: String(x.foreign_landing_url || ''), from: 'openverse', alt: String(x.title || '') }));
  }
};
function shrinkPhoto(file) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, 320 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res(cv.toDataURL('image/jpeg', .8)); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; im.src = u; });
}
function imgPicker(q0, done, back) {
  let src = 'arasaac', res = [], lang = 'all';
  openDlg(`<h2>${T('fcImgTitle')}</h2>
    <form class="row ip-f"><input class="inp" id="ipQ" type="search" value="${esc(q0)}" enterkeyhint="search" aria-label="${T('search')}"><button class="btn">${T('search')}</button></form>
    <div class="seg-s ip-src" role="group"><button type="button" data-src="arasaac" aria-pressed="true">${T('fcImgPicto')}</button><button type="button" data-src="openverse" aria-pressed="false">${T('fcImgPhoto')}</button></div>
    <div class="seg-s ip-lang" role="group" aria-label="${T('fcImgLang')}"><span class="lbl-s">${T('fcImgLang')}</span>${['all', 'fr', 'de', 'it', 'en'].map(l => `<button type="button" data-ilang="${l}" aria-pressed="${l === lang}">${l === 'all' ? T('fcImgAllLang') : l.toUpperCase()}</button>`).join('')}</div>
    <div class="ip-grid" id="ipGrid" aria-live="polite"></div>
    <p class="lbl-s" id="ipLic"></p>
    <div class="row row--end"><label class="btn btn--ghost">${T('fcImgOwn')}<input type="file" accept="image/*" hidden id="ipFile"></label><button class="btn btn--ghost" ${back ? 'id="ipBack"' : 'data-act="closeDlg"'}>${back ? T('back') : T('cancel')}</button></div>`, body => {
    const grid = $('#ipGrid', body), q = $('#ipQ', body); if (back) $('#ipBack', body).onclick = back;
    const licTxt = () => { $('#ipLic', body).textContent = src === 'arasaac' ? T('fcImgLicA') : T('fcImgLicO'); };
    const run = async () => {
      const v = q.value.trim(); if (!v) return; grid.innerHTML = `<p class="lbl-s">…</p>`;
      try { res = await IMG_SRC[src](v.slice(0, 80), lang); } catch (e) { console.warn('images', src, e); grid.innerHTML = `<p class="lbl-s">${T('fcImgErr')} (${esc(String(e && e.message || e).slice(0, 40))})</p>`; return; }
      grid.innerHTML = res.length ? res.map((r, i) => `<button type="button" class="ip-it" data-i="${i}" title="${esc([r.alt, r.by, r.lic].filter(Boolean).join(' · '))}"><img src="${esc(r.src)}" alt="${esc(r.alt)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('') : `<p class="lbl-s">${T('fcImgNone')}</p>`;
      grid.querySelectorAll('img').forEach(i => i.onerror = () => i.parentElement.remove());
    };
    $('.ip-f', body).onsubmit = e => { e.preventDefault(); run(); };
    body.querySelectorAll('[data-src]').forEach(bt => bt.onclick = () => { src = bt.dataset.src; body.querySelectorAll('[data-src]').forEach(x => x.setAttribute('aria-pressed', x === bt)); $('.ip-lang', body).hidden = src !== 'arasaac'; licTxt(); run(); });
    body.querySelectorAll('[data-ilang]').forEach(bt => bt.onclick = () => { lang = bt.dataset.ilang; body.querySelectorAll('[data-ilang]').forEach(x => x.setAttribute('aria-pressed', x === bt)); run(); });
    grid.onclick = e => { const it = e.target.closest('[data-i]'); if (!it) return; const r = res[+it.dataset.i]; closeDlg(); const c = cleanImgs([Object.assign({ k: '_' }, r)])[0]; if (c) { delete c.k; done(c); } };
    $('#ipFile', body).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const d = await shrinkPhoto(f); closeDlg(); done({ src: d, by: '', lic: '', link: '', from: 'photo' }); } catch (err) { alertBox(T('importErr')); } };
    licTxt(); q.focus(); if (q.value.trim()) run();
  });
}
const SHARE_BGS = ['blanc', 'gris1', 'rot', 'gelb', 'orange', 'blau', 'gruen', 'pink', 'aurore', 'lagune', 'lignes', 'carreaux', 'seyes', 'points', 'image'];
const FREE_KEYS = new Set(['vals', 'text', 'title', 'label', 'q', 'list', 'name', 'n', 'url', 't', 'f', 'b', 'msg', 'labels', 'names', 'items', 'cls', 'topic']);
// nettoie l'état d'un outil reçu par lien : nombres → nombres, textes libres gardés (toujours affichés échappés), le reste limité à des mots simples
function cleanState(type, st) {
  const base = WIDGETS[type].init();
  if (type === 'seats' || type === 'rec') return base;
  const walk = (v, key, d) => {
    if (d > 5) return undefined;
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'string') return /^[\w.:-]{0,64}$/.test(v) || FREE_KEYS.has(key) ? v.slice(0, 20000) : undefined;
    if (Array.isArray(v)) return v.slice(0, 500).map(x => walk(x, key, d + 1)).filter(x => x !== undefined);
    if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 80)) { if (!/^[\w-]{1,40}$/.test(k)) continue; const w = walk(v[k], k, d + 1); if (w !== undefined) o[k] = w; } return o; }
    return undefined;
  };
  const out = Object.assign(base, walk(st || {}, '', 0) || {});
  if (type === 'text') out.html = cleanRich(st && st.html);
  if (type === 'image') out.src = st && DATA_IMG.test(st.src || '') ? st.src : '';
  if (type === 'pdf') return { id: st && typeof st.id === 'string' && /^[\w-]{1,40}$/.test(st.id) ? st.id : '', name: String((st && st.name) || '').slice(0, 120), ann: pvClean(st && st.ann) }; // le fichier vient de pkg.media (acceptShare → takeMedia), sinon id inconnu ici = « Choisis le fichier »
  if (type === 'draw') { out.img = st && DATA_IMG.test(st.img || '') ? st.img : ''; out.base = st && DATA_IMG.test(st.base || '') ? st.base : '';
    const num = v => typeof v === 'number' && isFinite(v) ? Math.max(-1e5, Math.min(1e5, v)) : 0;
    out.objs = (st && Array.isArray(st.objs) ? st.objs : []).slice(0, 2000).filter(o => o && Array.isArray(o.p) && (o.t === 's' ? DR_BRUSHES.includes(o.b) : o.t === 'sh' && DR_SHAPES.includes(o.k))).map(o => {
      const n = { t: o.t, c: /^#[0-9a-f]{6}$/i.test(o.c) ? o.c : '#000000', w: Math.max(1, Math.min(80, num(o.w) || 6)), p: o.p.slice(0, o.t === 's' ? 20000 : 4).map(num) };
      if (n.p.length % 2) n.p.pop(); if (o.t === 's') { n.b = o.b; n.sd = Math.floor(num(o.sd)); } else { n.k = o.k; n.f = !!o.f; if (n.p.length < 4) n.p = [0, 0, 0, 0]; }
      if (Array.isArray(o.tr)) n.tr = [num(o.tr[0]), num(o.tr[1]), num(o.tr[2]), Math.max(.05, Math.min(40, num(o.tr[3]) || 1))]; return n; }).filter(o => o.p.length >= 2);
    ['tool', 'brush', 'shape'].forEach(k2 => { if (st && typeof st[k2] === 'string' && /^[a-z]{1,12}$/.test(st[k2])) out[k2] = st[k2]; }); }
  if (type === 'embed') { out.url = embedUrlOf(st && st.url); out.src = embedSrc(out.url); }
  if (type === 'random' && out.classId !== '__list') { out.classId = '__list'; out.drawn = []; }
  if (type === 'groups') { out.groups = []; }
  if (type === 'flash') { const im = cleanImgs(st && st.imgs); if (im.length) out.imgs = im; else delete out.imgs; }
  if (type === 'flash') out.mags = (st && Array.isArray(st.mags) ? st.mags : []).slice(0, 120).filter(m => m && typeof m.t === 'string').map(m => ({ t: m.t.slice(0, 60), c: ['gelb', 'blau', 'gruen', 'orange', 'pink', 'gris1'].includes(m.c) ? m.c : 'gris1', x: Math.max(0, Math.min(100, +m.x || 0)), y: Math.max(0, Math.min(100, +m.y || 0)) }));
  if (type === 'spy') { out.g = null; out.classId = ''; }
  if (type === 'story') out.dw = (st && Array.isArray(st.dw) ? st.dw : []).slice(0, 9).map(x => String(x || '').slice(0, 2000));
  if (type === 'story') out.faces = (st && Array.isArray(st.faces) ? st.faces : []).slice(0, 80).map(f => f && typeof f === 'object' ? (typeof f.src === 'string' && (IMG_REMOTE.test(f.src) || (DATA_IMG.test(f.src) && f.src.length < 160000)) ? { src: f.src, by: String(f.by || '').slice(0, 160), lic: String(f.lic || '').slice(0, 60) } : typeof f.w === 'string' && f.w.trim() ? { w: f.w.slice(0, 40) } : null) : null).filter(Boolean);
  if (type === 'exo') { const im = st && st.pimg; out.pimg = typeof im === 'string' && ((DATA_IMG.test(im) && im.length < 3000000) || IMG_REMOTE.test(im)) ? im : ''; out.pcred = String((st && st.pcred) || '').slice(0, 200); }
  if (type === 'exo') { out.texts = {}; out.pick = false; Object.keys(out).forEach(k => { if (/^v_|^qcm$/.test(k)) delete out[k]; }); }
  return out;
}
// texte riche reçu : balises de mise en forme et tableaux seulement, aucun attribut sauf hl / colspan / rowspan
function cleanRich(html) {
  const doc = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html'), root = doc.body.firstChild;
  const KEEP = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'div', 'p', 'span', 'ul', 'ol', 'li', 'h2', 'h3', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
  (function w(n) {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1) { c.remove(); continue; }
      const tag = c.tagName.toLowerCase();
      if (['script', 'style', 'iframe', 'object', 'embed', 'img', 'svg', 'math', 'link', 'meta', 'form', 'input', 'button', 'textarea', 'select'].includes(tag)) { c.remove(); continue; }
      w(c);
      if (!KEEP.has(tag)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) {
        const ok = (a.name === 'class' && /^(hl( hl-(gelb|blau|gruen|orange|pink))?|tx-tbl|fs-(s|m|l|xl))$/.test(a.value)) || ((a.name === 'colspan' || a.name === 'rowspan') && /^\d{1,2}$/.test(a.value));
        if (!ok) c.removeAttribute(a.name);
      }
    }
  })(root);
  return root.innerHTML;
}
// paquet : pages + listes utilisées ; côté prof on remet à zéro les résultats du moment
function buildShare(pageIdx, meta) {
  const reset = { random: { drawn: [], last: null }, poll: { counts: [0, 0, 0, 0] }, timer: { endAt: null }, stopwatch: { start: null, acc: 0, laps: [], running: false }, pomodoro: { endAt: null }, flash: { pos: 0, known: [], flipped: false, order: [] }, exo: { play: null, view: 'play' }, goose: { teams: [], view: 'setup', winner: null, card: null, decks: {}, deck: [] } };
  const listIds = new Set(), pages = pageIdx.map(i => S.pages[i]).map(p => ({
    name: p.name || pageName(p, S.pages.indexOf(p)), chap: (chapsOf(courseById(p.course)).find(h => h.id === p.chap) || {}).name || undefined, bg: p.bg, bgImg: p.bg === 'image' ? p.bgImg : undefined, ref: p.ref, glass: p.glass ? true : undefined, book: p.book ? true : undefined, tags: pgTags(p).length ? pgTags(p) : undefined,
    widgets: p.widgets.filter(w => WIDGETS[w.type] && w.type !== 'rec').map(w => {
      const st = JSON.parse(JSON.stringify(w.state || {}));
      if (st.listId) listIds.add(st.listId); if (Array.isArray(st.types)) st.types.forEach(t => { if (t && t.listId) listIds.add(t.listId); });
      if (meta.from === 'prof') { Object.assign(st, reset[w.type] || {}); if (w.type === 'exo') { st.locked = true; if (meta.noCorr) st.noCorr = true; } if (w.type === 'seats') return null; }
      return { type: w.type, x: w.x, y: w.y, w: w.w, h: w.h, z: w.z, color: w.color, m: w.m, state: st };
    }).filter(Boolean)
  }));
  const lists = [...listIds].map(listById).filter(Boolean).map(l => Object.assign({ id: l.id, name: l.name, text: l.text }, l.imgs && l.imgs.length ? { imgs: l.imgs } : {}));
  const c0 = meta.from === 'prof' && pageIdx.length && S.pages[pageIdx[0]] && courseById(S.pages[pageIdx[0]].course); // matière du prof : Mon cahier range la leçon dans la matière du même nom
  return Object.assign({ app: 'didac-share', v: 1, at: Date.now(), pages, lists }, c0 && !c0.own && !c0.shared ? { subj: courseName(c0).slice(0, 80) } : {}, meta);
}
/* v1.81.2 : les PDF (outil PDF, IndexedDB) voyagent dans le fichier partagé (pkg.media, base64), jamais dans le lien (Tony 8.12) */
const MEDIA_MAX = 25e6;
const hasPdf = pkg => (pkg.pages || []).some(p => (p.widgets || []).some(w => w.type === 'pdf' && w.state && w.state.id));
const blobB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
async function addMedia(pkg) {
  const ids = new Set(); (pkg.pages || []).forEach(p => (p.widgets || []).forEach(w => { if (w.type === 'pdf' && w.state && w.state.id) ids.add(String(w.state.id)); }));
  const media = {}; let tot = 0;
  for (const id of ids) { const r = await AudioDB.get(id).catch(() => null); if (!r || !r.blob || tot + r.blob.size > MEDIA_MAX) continue; tot += r.blob.size; try { media[id] = { type: 'application/pdf', data: await blobB64(r.blob) }; } catch (e) { } }
  if (Object.keys(media).length) pkg.media = media; return pkg;
}
function b64Blob(d, type) { const bin = atob(d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); }
// réception : crée un cours avec sa propre copie des pages
function acceptShare(pkg, group, into) { // into = id d'une matière existante : les pages y sont ajoutées (un cours par chapitre reçu, sinon un cours au nom du partage)
  if (!pkg || pkg.app !== 'didac-share' || !Array.isArray(pkg.pages) || !pkg.pages.length) throw new Error('format');
  const fromStudent = pkg.from === 'eleve', title = String(pkg.title || T('sharedActivity')).slice(0, 120);
  const listMap = {};
  (pkg.lists || []).slice(0, 50).forEach(l => { if (!l || typeof l.text !== 'string') return; const nl = { id: uid(), name: String(l.name || '').slice(0, 120) || T('flashCards'), text: l.text.slice(0, 50000), created: Date.now() }; const im = cleanImgs(l.imgs); if (im.length) nl.imgs = im; S.lists.push(nl); listMap[l.id] = nl.id; });
  let c = { id: uid(), name: fromStudent ? `${title} · ${String(pkg.group || '?').slice(0, 60)}` : group ? `${title} · ${group}` : title, color: fromStudent ? 'orange' : 'blau', created: Date.now(),
    shared: { title, group: fromStudent ? String(pkg.group || '').slice(0, 60) : group, ro: !fromStudent && !!pkg.ro, from: fromStudent ? 'eleve' : 'prof', subj: fromStudent ? '' : String(pkg.subj || '').slice(0, 80), at: Date.now() } };
  const host = into && !fromStudent && courseById(into);
  const MD = pkg.media && typeof pkg.media === 'object' ? pkg.media : {}, mediaNew = {}, mediaPut = [];
  const takeMedia = st => { const old = String(st.id || ''), m = MD[old]; if (!m || typeof m.data !== 'string' || m.data.length > MEDIA_MAX * 1.4 || !/^[A-Za-z0-9+/=]+$/.test(m.data.slice(0, 200))) return;
    if (!mediaNew[old]) { mediaNew[old] = uid(); try { mediaPut.push(AudioDB.put({ id: mediaNew[old], blob: b64Blob(m.data, 'application/pdf') }).catch(() => { })); } catch (e) { delete mediaNew[old]; return; } }
    st.id = mediaNew[old]; };
  if (host) c = host; else S.courses.push(c);
  let first = -1; const newCh = {}; // matière existante : des cours neufs pour cet import (jamais mélangés avec les cours déjà là)
  pkg.pages.slice(0, 40).forEach(pg => {
    const p = newPage(String(pg.name || '').slice(0, 120), c.id); p.pinned = true;
    const chn = typeof pg.chap === 'string' && pg.chap.trim() ? pg.chap.trim().slice(0, 80) : host ? title.slice(0, 80) : '';
    if (chn) { c.chaps = chapsOf(c); const h = newCh[chn] || (host ? null : c.chaps.find(x => x.name === chn)) || addChap(c.id, chn); newCh[chn] = h; p.chap = h.id; }
    if (pg.ref && +pg.ref.w > 50 && +pg.ref.h > 50 && +pg.ref.w < 10000 && +pg.ref.h < 10000) p.ref = { w: Math.round(+pg.ref.w), h: Math.round(+pg.ref.h) };
    if (pg.book === true) p.book = true;
    if (Array.isArray(pg.tags)) { const tg = parseTags(pg.tags.filter(x => typeof x === 'string').join(',')); if (tg.length) { p.tags = tg.map(t => tagReg(t).n); } }
    p.bg = SHARE_BGS.includes(pg.bg) ? (OLD_BG[pg.bg] || pg.bg) : 'blanc'; if (p.bg === 'image') { if (DATA_IMG.test(pg.bgImg || '')) p.bgImg = pg.bgImg; else p.bg = 'blanc'; }
    p.widgets = (Array.isArray(pg.widgets) ? pg.widgets : []).slice(0, 60).filter(w => w && WIDGETS[w.type]).map(w => {
      const st = cleanState(w.type, w.state); if (w.type === 'pdf') takeMedia(st); if (st.listId) st.listId = listMap[st.listId] || ''; if (Array.isArray(st.types)) st.types.forEach(t => { if (t && t.listId) t.listId = listMap[t.listId] || ''; });
      if (fromStudent && w.type === 'exo') { st.locked = false; st.noCorr = false; }
      const n = v => Number.isFinite(+v) ? Math.round(+v) : 0;
      const m = w.m && typeof w.m === 'object' ? { x: n(w.m.x), y: n(w.m.y), w: n(w.m.w), h: n(w.m.h) } : null; if (m) phClamp(m);
      return Object.assign({ id: uid(), type: w.type, x: n(w.x), y: n(w.y), w: Math.max(180, n(w.w)), h: Math.max(120, n(w.h)), z: ++S.z, state: st }, WCOLS.includes(w.color) && w.color !== 'blanc' ? { color: w.color } : {}, w.clear === true && CLEAR_TYPES.includes(w.type) ? { clear: true } : {}, m ? { m } : {});
    });
    if (first < 0) first = S.pages.length - 1;
  });
  save(true);
  if (mediaPut.length) Promise.all(mediaPut).then(() => { if (!HOME) renderBoard(); else if (typeof renderHome === 'function') renderHome(); });
  return c.id;
}
/* Mon cahier : pages venues d'une sauvegarde (fichier importé) → copies nettoyées comme dans acceptShare.
   Rien n'est inséré : renvoie [{ id, name, pinned, ref?, glass?, book?, bg, bgImg?, widgets }] ou null. Les listes inconnues sont détachées. */
function cleanPages(pages) {
  if (!Array.isArray(pages) || !pages.length) return null;
  const n = v => Number.isFinite(+v) ? Math.round(+v) : 0;
  const out = pages.slice(0, 200).filter(pg => pg && typeof pg === 'object').map(pg => {
    const p = { id: uid(), name: String(pg.name || '').slice(0, 120), pinned: pg.pinned !== false, bg: SHARE_BGS.includes(pg.bg) ? (OLD_BG[pg.bg] || pg.bg) : 'blanc', widgets: [] };
    if (pg.ref && +pg.ref.w > 50 && +pg.ref.h > 50 && +pg.ref.w < 10000 && +pg.ref.h < 10000) p.ref = { w: Math.round(+pg.ref.w), h: Math.round(+pg.ref.h) };
    if (pg.book === true) p.book = true;
    if (p.bg === 'image') { if (DATA_IMG.test(pg.bgImg || '')) p.bgImg = pg.bgImg; else p.bg = 'blanc'; }
    p.widgets = (Array.isArray(pg.widgets) ? pg.widgets : []).slice(0, 60).filter(w => w && WIDGETS[w.type] && (!SPACE || STUDENT_TOOLS.includes(w.type))).map(w => {
      const st = cleanState(w.type, w.state); if (st.listId && !listById(st.listId)) st.listId = '';
      if (Array.isArray(st.types)) st.types.forEach(t => { if (t && t.listId && !listById(t.listId)) t.listId = ''; });
      const m = w.m && typeof w.m === 'object' ? { x: n(w.m.x), y: n(w.m.y), w: n(w.m.w), h: n(w.m.h) } : null; if (m) phClamp(m);
      return Object.assign({ id: uid(), type: w.type, x: n(w.x), y: n(w.y), w: Math.max(180, n(w.w)), h: Math.max(120, n(w.h)), z: ++S.z, state: st }, WCOLS.includes(w.color) && w.color !== 'blanc' ? { color: w.color } : {}, w.clear === true && CLEAR_TYPES.includes(w.type) ? { clear: true } : {}, m ? { m } : {});
    });
    return p;
  });
  return out.length ? out : null;
}
function shareDlg(courseId, pre) { // pre = { ids: [ids de pages cochées], title } (un cours d'une matière)
  pre = pre || {};
  const cid = courseId || curCourse(), c = courseById(cid), mineIdx = S.pages.map((p, i) => i).filter(i => S.pages[i].course === cid);
  const preOn = i => pre.ids ? pre.ids.includes(S.pages[i].id) : (i === S.current || mineIdx.length <= 6);
  const isStudent = c && c.shared && c.shared.from === 'prof';
  let ro = false;
  openDlg(`<h2>${isStudent ? T('sendBack') : T('share')}</h2>
    <p class="lbl-s" style="margin:0">${isStudent ? T('sendBackHint') : T('shareHint')}</p>
    ${isStudent ? `<label class="field"><span>${T('shareGroup')}</span><input class="inp" id="shGroup" value="${esc(c.shared.group || '')}" placeholder="${T('shareGroupPh')}"></label>`
      : `<label class="field"><span>${T('shareTitle')}</span><input class="inp" id="shTitle" value="${esc(pre.title || (c ? courseName(c) : ''))}"></label>
      <div class="field"><span>${T('sharePages')}</span><div class="sh-pages">${mineIdx.map(i => `<label class="chk"><input type="checkbox" data-pg="${i}" ${preOn(i) ? 'checked' : ''}> ${esc(pageName(S.pages[i], i))}</label>`).join('')}</div></div>
      <div class="field"><span>${T('shareMode')}</span><div class="seg-s" role="group"><button data-ro="0" aria-pressed="true">${T('shareEdit')}</button><button data-ro="1" aria-pressed="false">${T('shareRO')}</button></div></div>
      <label class="chk"><input type="checkbox" id="shCorr" checked> ${T('shareCorr')}</label><p class="lbl-s" style="margin:-4px 0 0">${T('shareCorrHint')}</p>`}
    <div class="sh-out" id="shOut"></div>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('close')}</button><button class="btn" id="shGo">${T('shareCreate')}</button></div>`, body => {
    body.querySelectorAll('[data-ro]').forEach(bt => bt.onclick = () => { ro = bt.dataset.ro === '1'; body.querySelectorAll('[data-ro]').forEach(x => x.setAttribute('aria-pressed', x === bt)); });
    $('#shGo', body).onclick = async () => {
      let pkg, fname;
      if (isStudent) {
        const g = $('#shGroup', body).value.trim(); if (!g) { $('#shGroup', body).focus(); return; }
        c.shared.group = g; save();
        pkg = buildShare(mineIdx, { from: 'eleve', title: c.shared.title, group: g, ro: false }); fname = `${c.shared.title} - ${g}`;
      } else {
        const idx = [...body.querySelectorAll('[data-pg]:checked')].map(x => +x.dataset.pg); if (!idx.length) return;
        const title = $('#shTitle', body).value.trim() || courseName(c);
        pkg = buildShare(idx, { from: 'prof', title, ro, noCorr: !$('#shCorr', body).checked }); fname = title;
      }
      const code = await packShare(pkg), link = shareBase(isStudent) + '#share=' + code, long = link.length > SHARE_LINK_MAX;
      const safe = fname.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'activite';
      $('#shOut', body).innerHTML = `<label class="field"><span>${T('shareLink')} (${Math.ceil(link.length / 1000)} k)</span><textarea class="inp sh-link" readonly rows="3">${esc(link)}</textarea></label>
        ${long ? `<p class="lbl-s sh-warn">${T('shareTooLong')}</p>` : ''}${hasPdf(pkg) ? `<p class="lbl-s sh-warn">${T('sharePdfFile').replace('{ext}', SHARE_EXT)}</p>` : ''}
        <div class="row"><button class="btn ${long ? 'btn--ghost' : ''}" data-sh="copy">${T('shareCopy')}</button><button class="btn ${long ? '' : 'btn--ghost'}" data-sh="file">${T('shareFile')}</button></div>
        <p class="lbl-s" style="margin:0">${isStudent ? T('sendBackHow') : T('shareHow')}</p>`;
      $('[data-sh=copy]', body).onclick = async e => { try { await navigator.clipboard.writeText(link); e.target.textContent = '✓ ' + T('shareCopied'); } catch (err) { const ta = $('.sh-link', body); ta.focus(); ta.select(); } };
      $('[data-sh=file]', body).onclick = async () => download(`${safe}${SHARE_EXT}`, JSON.stringify(await addMedia(pkg)), 'application/json');
    };
  }, true);
}
function receiveDlg(pkg, opt) {
  opt = opt || {};
  const fromStudent = pkg.from === 'eleve';
  if (opt.student && !fromStudent) { studentReceive(pkg, opt); return; }
  openDlg(`<h2>${fromStudent ? T('recvBackTitle') : T('recvTitle')}</h2>
    <p><b>${esc(String(pkg.title || ''))}</b>${fromStudent && pkg.group ? ` · ${esc(String(pkg.group))}` : ''} · ${T('nPages').replace('{n}', (pkg.pages || []).length)}${pkg.ro && !fromStudent ? ` · ${T('shareRO')}` : ''}</p>
    ${fromStudent || opt.into ? '' : `<label class="field"><span>${T('shareGroup')} (${T('optionalLbl')})</span><input class="inp" id="rvGroup" placeholder="${T('shareGroupPh')}" enterkeyhint="go"></label>`}
    <p class="lbl-s" style="margin:0">${opt.into ? T('recvIntoHint').replace('{m}', esc(courseName(courseById(opt.into)))) : fromStudent ? T('recvBackHint') : T('recvHint')}</p>
    <div class="row row--end"><button class="btn btn--ghost" data-act="closeDlg">${T('cancel')}</button><button class="btn" id="rvOk">${opt.into ? T('recvInto') : T('recvOpen')}</button></div>`, body => {
    const g = $('#rvGroup', body); if (g) { g.focus(); g.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#rvOk', body).click(); } }; } // nom facultatif ; Entrée (« OK » du clavier iPhone) ouvre aussi
    $('#rvOk', body).onclick = () => {
      try { const id = acceptShare(pkg, g ? g.value.trim() : '', opt.into); const c = courseById(id); if (opt.src && c && c.shared) { c.shared.src = opt.src; save(); }
        if (opt.into && id === opt.into) { closeDlg(); orderChaps(id); save(); HOME_CRS = id; const L = chapsOf(c); if (L.length) HOME_CH.set(id, L[L.length - 1].id); if (HOME) renderHome(); else openCourse(id); toast(T('recvDone')); return; }
        closeDlg(); if (opt.student) enterStudent(id); else openCourse(id); toast(T('recvDone')); }
      catch (e) { closeDlg(); alertBox(T('importErr')); }
    };
  });
}
/* mode élève : le cours est ouvert TOUT DE SUITE (aucun chemin vers l'interface prof) ;
   le nom de groupe est demandé ensuite, facultatif : fermer la fenêtre (clic à côté, Échap, Annuler) ne change rien */
function studentReceive(pkg, opt) {
  let id;
  try { id = acceptShare(pkg, ''); } catch (e) { if (!STUDENT_PAGE) document.body.classList.remove('student', 'dock-hidden'); alertBox(T('importErr')); return null; }
  const c = courseById(id); if (opt.src && c) { c.shared.src = opt.src; save(); }
  enterStudent(id);
  openDlg(`<h2>${T('recvTitle')}</h2><p><b>${esc(String(pkg.title || ''))}</b> · ${T('nPages').replace('{n}', (pkg.pages || []).length)}</p>
    <label class="field"><span>${T('shareGroup')} (${T('optionalLbl')})</span><input class="inp" id="rvGroup" placeholder="${T('shareGroupPh')}" enterkeyhint="go"></label>
    <p class="lbl-s" style="margin:0">${T('recvHint')}</p>
    <div class="row row--end"><button class="btn" id="rvOk">${T('recvOpen')}</button></div>`, body => {
    const g = $('#rvGroup', body); g.focus();
    const done = () => { const v = g.value.trim().slice(0, 60); const cc = courseById(id);
      if (v && cc) { cc.shared.group = v; cc.name = `${cc.shared.title} · ${v}`; save(); renderTabs(); }
      closeDlg(); toast(T('recvDone')); };
    g.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); done(); } };
    $('#rvOk', body).onclick = done;
    g.onchange = () => { const v = g.value.trim().slice(0, 60), cc = courseById(id); if (v && cc) { cc.shared.group = v; cc.name = `${cc.shared.title} · ${v}`; save(); } }; // gardé même si la fenêtre se ferme autrement
  });
  return id;
}
/* Page élève : importer le fichier .didac envoyé par le prof (copie hors ligne, utilisé par Mon cahier). Promesse : id du cours ou null. */
async function receiveFile(file) {
  if (!STUDENT_PAGE || !file) return null;
  let pkg; try { pkg = JSON.parse(await readTextFile(file)); } catch (e) { pkg = null; }
  if (!pkg || pkg.app !== 'didac-share' || !Array.isArray(pkg.pages)) { alertBox(T('importErr')); return null; }
  if (pkg.from === 'eleve') { alertBox(T('fileFromStudent')); return null; }
  return studentReceive(pkg, {}) || null;
}
/* adresse des liens : prof → page élève (eleve/), élève qui renvoie → page prof */
/* v1.78 : « Voir comme un élève » : ouvre la page élève dans un nouvel onglet avec le lien qu'un élève recevrait
   (pages du cours choisi, ou toute la matière), pour voir exactement son écran avant d'expliquer */
async function seeAsStudent(cid) {
  const c = courseById(cid); if (!c) return;
  const sel = HOME_CH.get(cid), h = chapsOf(c).find(x => x.id === sel);
  let idx = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === cid && (!h || p.chap === h.id)).map(x => x.i);
  if (!idx.length) idx = S.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.course === cid).map(x => x.i);
  if (!idx.length) { toast(T('seeStuEmpty')); return; }
  const w = window.open('about:blank', '_blank'); // ouvert tout de suite (sinon bloqué comme fenêtre surgissante)
  try { const code = await packShare(buildShare(idx, { from: 'prof', title: h && idx.every(i => S.pages[i].chap === h.id) ? h.name : courseName(c), ro: false }));
    const url = shareBase(false) + '#share=' + code; if (w) w.location.href = url; else location.href = url;
  } catch (e) { if (w) w.close(); alertBox(T('error')); }
}
function shareBase(toProf) {
  const u = new URL(STUDENT_PAGE ? '../' : (toProf ? './' : 'eleve/'), location.href); u.search = ''; u.hash = '';
  return u.href;
}
async function checkShareHash() {
  const m = location.hash.match(/^#share=([zj][A-Za-z0-9_-]+)$/); if (!m) return;
  if (!STUDENT_PAGE) document.body.classList.add('student', 'dock-hidden');
  let pkg; try { pkg = await unpackShare(m[1]); } catch (e) { history.replaceState(null, '', location.pathname); if (!STUDENT_PAGE) document.body.classList.remove('student', 'dock-hidden'); alertBox(T('shareBroken')); stuNone(); return; }
  // un partage du prof s'ouvre toujours sur la page élève, un renvoi d'élève sur la page prof
  if (!STUDENT_PAGE && pkg.from === 'prof') { location.replace(new URL('eleve/#share=' + m[1], location.href).href); return; }
  if (STUDENT_PAGE && pkg.from !== 'prof') { location.replace(new URL('../#share=' + m[1], location.href).href); return; }
  history.replaceState(null, '', location.pathname);
  if (STUDENT_PAGE) receiveDlg(pkg, { student: true }); else { document.body.classList.remove('student', 'dock-hidden'); receiveDlg(pkg); }
}
/* ---------- Mode élève ----------
   Un lien de cours (?cours=nom) ou un lien de partage du prof ouvre le cours SEUL dans cet onglet :
   pas d'accueil, pas d'espace prof, pas de classes, pas de barre d'outils, pas d'autres cours.
   Le mode vit dans l'onglet (sessionStorage) : il reste au rechargement, et l'adresse normale du site
   rouvre l'interface habituelle. Pour importer un cours chez soi (prof) : ?cours=nom&prof=1. */
function enterStudent(courseId) {
  if (!STUDENT_PAGE || !courseById(courseId)) return;
  const n = $('#stuNone'); if (n) n.remove();
  if (SPACE) leaveSpace(true);
  STUDENT = courseId; S.lastStudent = courseId; save(); try { sessionStorage.setItem('student-course', courseId); } catch (e) { }
  document.body.classList.add('student', 'dock-hidden');
  if ($('#btnProf').getAttribute('aria-pressed') === 'true') $('#btnProf').click();
  closeDlg(); openCourse(courseId); setSide(true); applyDock();
}
/* Lien court : ?cours=nom ouvre cours/nom.didac (fichier déposé dans le dossier « cours » du site), comme un partage normal */
async function checkCourseParam() {
  const P = new URLSearchParams(location.search), q = P.get('cours'), asProf = P.has('prof'); if (q === null) return;
  history.replaceState(null, '', location.pathname + location.hash);
  if (!asProf && !STUDENT_PAGE) { document.body.classList.add('student', 'dock-hidden'); location.replace(new URL('eleve/?cours=' + encodeURIComponent(q), location.href).href); return; } // les élèves vont sur la page élève
  if (asProf && STUDENT_PAGE) { location.replace(new URL('../?cours=' + encodeURIComponent(q) + '&prof=1', location.href).href); return; }
  const name = q.trim().toLowerCase();
  const fail = () => { if (!STUDENT_PAGE) document.body.classList.remove('student', 'dock-hidden'); alertBox(T('courseLinkBad')); stuNone(); };
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/.test(name)) { fail(); return; }
  try {
    const r = await fetch(new URL((STUDENT_PAGE ? '../' : '') + 'cours/' + name, location.href).href + '.didac', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
    const pkg = await r.json(); if (pkg.app !== 'didac-share') throw new Error('format');
    if (asProf) { receiveDlg(pkg); return; }
    const had = S.courses.find(c => c.shared && c.shared.src === name); // l'élève revient : on rouvre sa copie (ses réponses restent)
    if (had) { enterStudent(had.id); return; }
    receiveDlg(pkg, { student: true, src: name });
  } catch (e) { fail(); }
}
function openShareFile(file, into) {
  readTextFile(file).then(t => { try { const pkg = JSON.parse(t); if (pkg.app !== 'didac-share') throw 0; receiveDlg(pkg, into && pkg.from !== 'eleve' ? { into } : {}); } catch (e) { alertBox(T('importErr')); } });
}
const isRO = () => { const c = courseById((S.pages[S.current] || {}).course); return !!(c && c.shared && c.shared.ro); };
function applyRO() { document.body.classList.toggle('ro', !HOME && isRO()); }

/* ---------- API partagée avec prof.js ---------- */
window.DidacApp = {
  chapsOn,
  CAT_COLOR, thumbHTML, pageThumb, tplThumb,
  T, esc, cleanHTML, uid, h, $, LS, ICON, pad, todayISO, locale, download, openDlg,
  exportPDF(a, t) { return Array.isArray(a) ? exportPdfPages(a, t) : exportPDF(a, t); }, // (html, titre) : texte ; ([ids de pages], { name }) : pages en PDF 16:9
  exportPptx, exportDlg, shareDlg, openShareFile,
  mediaIds(pages) { const ids = new Set(); (pages || []).forEach(p => (p && p.widgets || []).forEach(w => { const st = w && w.state || {}; // fichiers locaux (IndexedDB) d'un ensemble de pages : PDF, dictaphone, audio/vidéo d'exercice
    if (w.type === 'pdf' && st.id) ids.add(String(st.id)); if (Array.isArray(st.recs)) st.recs.forEach(r => r && r.id && ids.add(String(r.id)));
    (JSON.stringify(st).match(/fichier:[\w-]+/g) || []).forEach(m => ids.add(m.slice(8))); })); return [...ids]; },
  mediaDel(ids) { return Promise.all((ids || []).map(id => AudioDB.del(String(id)).catch(() => { }))); }, // Mon cahier : effacer ces fichiers (déconnexion, Effacer mon cahier) SHARE_EXT, // Mon cahier : partager / importer dans une matière de l’élève (cours own-*)
  openTemplates, applyTemplate(pageId, tpl, withWidgets) { const p = S.pages.find(x => x.id === pageId); if (!p || !tpl) return false; applyTemplate(p, Object.assign({ widgets: [] }, tpl), !!withWidgets); save(); if (p === page()) renderBoard(); return true; }, // openTemplates(indexDePage) = appliquer à cette page
 // ([ids de pages], { name }) → promesse true/false ; fenêtre de choix des pages d'un cours
 closeDlg, confirmBox, openClasses,
  get state() { return S; }, WIDGETS, classById, save, addWidget, iconPicker, exportBoard,
  mountCalc, SciCalc, // calculatrice scientifique réutilisable (Mon cahier)
  receiveFile, // page élève : importer un fichier .didac du prof
  cleanPages, // Mon cahier : pages d'une sauvegarde importée, nettoyées comme à la réception d'un partage
  openSpace, ownSpaces, leaveSpace, get space() { return SPACE; }, STUDENT_TOOLS, // espace créatif de l'élève (Mon cahier)
  exoLibrary, exoUse, listLibrary, listUse, // Mes exercices et Mes listes (onglet Exercices de l'espace prof)
  imgPicker, cleanImgs, // recherche d'images (flashcards), réutilisée par Mon cahier (eleve/cahier.js)
  // addPage(nom) : page vide (non ouverte). addPage(nom, { bg, book, widgets: [{ type, box: [x, y, w, h] en fractions 0-1, state }] }) : modèle de page, créée dans le cours courant et ouverte.
  addPage(name, o) {
    if (!o || typeof o !== 'object') { const p = newPage(name); p.pinned = true; save(); renderTabs(); return p.id; }
    const ok = t => WIDGETS[t] && (!SPACE || STUDENT_TOOLS.includes(t)), f = v => Math.max(0, Math.min(1, +v || 0));
    const tpl = { name: String(name || '').slice(0, 120), bg: SHARE_BGS.includes(o.bg) && o.bg !== 'image' ? o.bg : 'blanc', book: !!o.book,
      widgets: (Array.isArray(o.widgets) ? o.widgets : []).slice(0, 40).filter(w => w && ok(w.type)).map(w => { const b = Array.isArray(w.box) ? w.box : [.05, .05, .4, .4]; return [w.type, f(b[0]), f(b[1]), Math.max(.05, f(b[2])), Math.max(.05, f(b[3])), cleanState(w.type, w.state || {})]; }) };
    const p = pageFromTemplate(tpl); p.pinned = true; S.current = S.pages.indexOf(p); HOME = false; applyHome(); $('#sideQ').value = ''; save(); renderBoard(); renderTabs(); if (SPACE) spaceEvt(); return p.id;
  },
  TRAME_BGS,
  // lien de l'agenda : une page (id) ou un chapitre (« ch:<id> ») → première page du chapitre, chapitre ouvert dans le volet
  linkOk(id) { id = String(id || ''); if (id.startsWith('ch:')) return S.courses.some(c => chapsOf(c).some(h => h.id === id.slice(3))); return S.pages.some(p => p.id === id); },
  linkLabel(id) { id = String(id || ''); const c = S.courses.find(c => chapsOf(c).some(h => h.id === id.slice(3))); if (!c) return ''; return courseName(c) + ' · ' + chapsOf(c).find(h => h.id === id.slice(3)).name; },
  chapOptions(sel) { return S.courses.filter(c => chapsOf(c).length).map(c => `<optgroup label="${esc(courseName(c))} · ${T('chapters')}">${chapsOf(c).map(h => `<option value="ch:${h.id}" ${sel === 'ch:' + h.id ? 'selected' : ''}>▸ ${esc(h.name)}</option>`).join('')}</optgroup>`).join(''); },
  goPage(id) { id = String(id || '');
    if (id.startsWith('ch:')) { const hid = id.slice(3), c = S.courses.find(c => chapsOf(c).some(h => h.id === hid)); if (!c) return; CH_OPEN.add(chKey(c.id, hid));
      let i = S.pages.findIndex(p => p.course === c.id && p.chap === hid); if (i < 0) { const np = newPage('', c.id); np.chap = hid; orderChaps(c.id); i = S.pages.indexOf(np); }
      S.current = i; HOME = false; applyHome(); save(); renderTabs(); renderBoard(); setSide(false); return; }
    const i = S.pages.findIndex(p => p.id === id); if (i < 0) return; S.current = i; HOME = false; applyHome(); save(); renderTabs(); renderBoard(); },
  pageLabel(p, j) { return (S.courses.length > 1 ? courseName(courseById(p.course)) + ' · ' : '') + pageName(p, j); }
};

S.sideHidden = true; // volet fermé à l'ouverture
applyStatic(); renderTabs(); renderBoard(); applyDock();
/* ---------- Plusieurs onglets ouverts : chacun reprend ce que l'autre a enregistré ----------
   Sans ça, un onglet resté ouvert réécrivait à la fermeture ses anciennes données par-dessus les nouvelles.
   La page affichée, le volet et la barre restent propres à chaque onglet. Si on est en train d'écrire
   dans un champ, la mise à jour attend qu'on le quitte. */
function busyTyping() { if (document.hidden) return false; if (dlg.open) return true; const a = document.activeElement; return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))); }
function applyRemote() {
  if (remoteRaw === null) return;
  let n; try { n = JSON.parse(remoteRaw); } catch (e) { remoteRaw = null; return; }
  remoteRaw = null; if (!n || !Array.isArray(n.pages) || !n.pages.length) return;
  clearTimeout(saveT);
  const curId = (S.pages[S.current] || {}).id, keep = { sideHidden: S.sideHidden, dockHidden: S.dockHidden };
  S = n; Object.assign(S, keep); S.classes = S.classes || []; S.presence = S.presence || {}; ensureCourses();
  const i = S.pages.findIndex(p => p.id === curId); S.current = i >= 0 ? i : Math.min(S.current || 0, S.pages.length - 1);
  applying = true;
  try { applyStatic(); renderTabs(); renderDock(); if (!HOME) renderBoard(); window.dispatchEvent(new Event('didac-schedule')); window.dispatchEvent(new Event('didac-homework')); }
  finally { applying = false; }
}
window.addEventListener('storage', e => {
  if (e.key !== KEY || e.newValue === null) return;
  remoteRaw = e.newValue; if (!busyTyping()) applyRemote();
});
document.addEventListener('focusout', () => { if (remoteRaw !== null) setTimeout(() => { if (!busyTyping()) applyRemote(); }, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && remoteRaw !== null) applyRemote(); });
dlg.addEventListener('close', () => { if (remoteRaw !== null) setTimeout(() => { if (!busyTyping()) applyRemote(); }, 0); });
/* ---------- Espace créatif de l'élève (page élève, utilisé par Mon cahier) ----------
   Un cours « own-<id> » (own:true) que l'élève remplit lui-même : barre d'outils limitée à STUDENT_TOOLS,
   pages qu'il ajoute, renomme et supprime ; rien du prof (classes, groupes, plan de classe, présences, devoirs, espace prof).
   Le mode tient au rechargement (sessionStorage 'student-space'). Événement window 'didac-space' à chaque changement. */
const spaceEvt = () => window.dispatchEvent(new CustomEvent('didac-space', { detail: { open: SPACE, spaces: ownSpaces() } }));
function ownSpaces() { return S.courses.filter(c => c.own).map(c => ({ id: String(c.id).replace(/^own-/, ''), courseId: c.id, name: c.name || '', pages: S.pages.filter(p => p.course === c.id).length, open: SPACE === c.id })); }
function openSpace(o) {
  if (!STUDENT_PAGE) return null;
  o = o || {}; const raw = String(o.id || '').replace(/[^\w-]/g, '').slice(0, 60); if (!raw) return null;
  const cid = 'own-' + raw; let c = courseById(cid);
  if (!c) { c = { id: cid, name: String(o.name || '').slice(0, 80), color: 'rot', own: true, created: Date.now() }; S.courses.push(c); }
  else if (o.name && !c.name) c.name = String(o.name).slice(0, 80);
  if (!S.pages.some(p => p.course === cid)) newPage('', cid);
  const n = $('#stuNone'); if (n) n.remove();
  SPACE = cid; STUDENT = cid; try { sessionStorage.setItem('student-space', cid); sessionStorage.removeItem('student-course'); } catch (e) { }
  document.body.classList.add('student', 'space'); closeDlg();
  openCourse(cid); setSide(true); applyDock(); renderDock(); updStuNav(); spaceEvt();
  return cid;
}
function leaveSpace(quiet) {
  if (!SPACE) return;
  SPACE = null; STUDENT = null; try { sessionStorage.removeItem('student-space'); } catch (e) { }
  document.body.classList.remove('space'); applyDock(); renderDock(); updStuNav();
  if (!quiet) { stuNone(); spaceEvt(); }
}
function spaceMenu(i) {
  const p = S.pages[i]; if (!p || p.course !== SPACE) return;
  const L = S.pages.map((q, j) => j).filter(j => S.pages[j].course === SPACE), k = L.indexOf(i);
  openDlg(`<h2>${T('pageSettings')}</h2>
    <label class="field"><span>${T('pageName')}</span><input class="inp" id="pgName" maxlength="80" value="${esc(p.name)}" placeholder="${esc(pageName(p, i))}"></label>
    <div class="row">
      <button class="btn btn--ghost btn--s" data-m="up" ${k <= 0 ? 'disabled' : ''}>↑ ${T('moveUp')}</button>
      <button class="btn btn--ghost btn--s" data-m="down" ${k >= L.length - 1 ? 'disabled' : ''}>↓ ${T('moveDown')}</button>
      <button class="btn btn--ghost btn--s" data-m="applyTpl">${T('tplApply')}</button>
      <button class="btn btn--ghost btn--s" data-m="saveTpl" ${p.widgets.length ? '' : 'disabled'}>${T('saveTpl')}</button>
      <button class="btn btn--ghost btn--s" data-m="export">${T('expBtn')} ↓</button>
      <button class="btn btn--ghost btn--s" data-m="clear" ${p.widgets.length ? '' : 'disabled'}>${T('clearPage')}</button>
      <button class="btn btn--black btn--s" data-m="del" ${L.length < 2 ? 'disabled' : ''}>${T('deletePage')}</button>
    </div>
    <div class="row row--end"><button class="btn" data-m="ok">${T('ok')}</button></div>`, body => {
    const inp = $('#pgName', body); inp.focus(); inp.select();
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-m=ok]', body).click(); } };
    body.onclick = async e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      p.name = inp.value.trim().slice(0, 80); const m = b.dataset.m;
      if (m === 'export') { closeDlg(); save(); renderTabs(); exportDlg(SPACE); return; }
      if (m === 'applyTpl') { closeDlg(); save(); renderTabs(); openTemplates(i); return; }
      if (m === 'saveTpl') { closeDlg(); save(); renderTabs(); saveAsTemplate(i); return; }
      if (m === 'up' || m === 'down') { const j = L[k + (m === 'up' ? -1 : 1)]; if (j !== undefined) { [S.pages[i], S.pages[j]] = [S.pages[j], S.pages[i]]; S.current = j; } }
      if (m === 'clear') { closeDlg(); if (await confirmBox(T('clearPageQ'))) p.widgets = []; }
      if (m === 'del') { closeDlg(); if (await confirmBox(T('deletePageQ').replace('{p}', esc(pageName(p, i))), T('deletePage'))) { S.pages.splice(i, 1); const R = S.pages.map((q, j) => j).filter(j => S.pages[j].course === SPACE); S.current = R[Math.max(0, Math.min(k, R.length - 1))] ?? 0; } }
      closeDlg(); save(); renderTabs(); renderBoard(); spaceEvt();
    };
  });
}
/* Page élève : au rechargement, on rouvre le cours de l'onglet ; sinon le dernier cours reçu ; sinon un mot d'accueil */
function stuNone() {
  if (!STUDENT_PAGE || STUDENT || $('#stuNone')) return;
  const L = S.courses.filter(c => c.shared && c.shared.from === 'prof');
  const n = h(`<div class="stu-none" id="stuNone"><div class="empty-card"><h2>${T('stuNoneTitle')}</h2><p>${T('stuNoneText')}</p>
    ${L.length ? `<p class="lbl-s">${T('stuMyCourses')}</p><div class="stu-none-l">${L.map(c => `<button type="button" class="btn btn--ghost" data-c="${esc(c.id)}">${esc(courseName(c))}</button>`).join('')}</div>` : ''}
    <div class="stu-none-lang" role="group" aria-label="Langue / Sprache">${['fr', 'de', 'en', 'it'].map(l => `<button type="button" class="btn btn--s ${S.lang === l ? '' : 'btn--ghost'}" data-l="${l}" aria-pressed="${S.lang === l}">${l.toUpperCase()}</button>`).join('')}</div></div></div>`);
  n.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { enterStudent(b.dataset.c); return; }
    const l = e.target.closest('[data-l]'); if (l) { setLang(l.dataset.l); n.remove(); setTimeout(stuNone, 300); } });
  document.body.appendChild(n);
}
if (STUDENT_PAGE) {
  document.body.classList.add('student', 'dock-hidden');
  const P = new URLSearchParams(location.search);
  if (P.has('cours')) checkCourseParam();
  else if (/^#share=/.test(location.hash)) checkShareHash();
  else { let id = null, sp = null; try { id = sessionStorage.getItem('student-course'); sp = sessionStorage.getItem('student-space'); } catch (e) { }
    if (sp && courseById(sp) && courseById(sp).own) { openSpace({ id: sp.replace(/^own-/, '') }); id = 'space'; } else
    { if (!(id && courseById(id))) { const c = S.courses.find(c => c.id === S.lastStudent && !c.own) ; id = c ? c.id : null; }
    if (id && courseById(id)) enterStudent(id); else stuNone(); } }
  window.addEventListener('hashchange', checkShareHash);
} else {
  try { sessionStorage.removeItem('student-course'); } catch (e) { }
  checkShareHash(); window.addEventListener('hashchange', checkShareHash); checkCourseParam();
}
setTimeout(checkBackup, 4000);
$('#emptyTpl').addEventListener('click', openTemplates);
/* ---------- Mise à jour automatique ----------
   Safari et Chrome gardent la page en mémoire quelques minutes : un collègue pouvait rester sur
   une ancienne version (ex. lien ?cours= ignoré). Au chargement et au retour sur l'onglet, on relit
   index.html sans cache ; si la version a changé, on recharge une seule fois (jamais pendant une saisie,
   une boîte de dialogue ouverte ou l'espace prof ouvert). */
(function autoUpdate() {
  if (/[?&]u=/.test(location.search)) { const q = new URLSearchParams(location.search); q.delete('u'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  const me = (document.querySelector('script[src*="app.js?v="]') || {}).src || '', cur = (me.match(/v=([\d.]+)/) || [])[1];
  if (!cur || !window.fetch) return;
  let busy = false;
  const check = () => {
    if (busy || document.hidden) return; busy = true;
    fetch(location.pathname, { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').then(t => {
      const v = (t.match(/app\.js\?v=([\d.]+)/) || [])[1];
      if (!v || v === cur || dlg.open || busyTyping() || document.body.classList.contains('prof-open')) return;
      const k = 'upd-v' + v; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) { return; }
      clearTimeout(saveT); if (remoteRaw === null) LS.set(KEY, S);
      location.replace(location.pathname + '?u=' + v + location.hash); // nouvelle adresse = pas de copie en mémoire
    }).catch(e => console.warn("autoUpdate", e)).finally(() => { busy = false; });
  };
  setTimeout(check, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
})();
