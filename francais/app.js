/* Français au quotidien – application élève + espace prof. */
(function () {
  'use strict';
  var D = window.FQ_DATA, C = window.Conj, CFG = window.FQ_CONFIG || {};
  var PROF = !!window.FQ_PROF;
  var VERSION = '1.3.1';
  /* Mise à jour automatique : le navigateur garde l'ancienne page jusqu'à 10 min. On lit version.txt sans cache ;
     si une version plus récente existe, on recharge une fois avec ?v=… (nouvelle adresse = fichiers frais). */
  (function () {
    try {
      fetch((window.FQ_PROF ? '../' : '') + 'version.txt?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (v) {
          v = (v || '').trim();
          if (!v || v === VERSION || sessionStorage.getItem('fq-upd') === v) return;
          sessionStorage.setItem('fq-upd', v);
          var u = new URL(location.href); u.searchParams.set('v', v); location.replace(u.toString());
        }).catch(function () {});
    } catch (e) {}
  })();
  var app = document.getElementById('app');
  var LANG = localStorage.getItem('fq-lang') || 'fr';
  function L(fr, de) { return LANG === 'de' && de != null ? de : fr; }

  /* ---------- Outils ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dkey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function addDays(k, n) { var p = k.split('-'); var d = new Date(+p[0], p[1] - 1, +p[2] + n); return dkey(d); }
  function today() { return dkey(); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function fmtDate(k, long) {
    if (!k) return '';
    var p = String(k).slice(0, 10).split('-'); var d = new Date(+p[0], p[1] - 1, +p[2]);
    var o = long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: '2-digit', month: '2-digit', year: 'numeric' };
    return d.toLocaleDateString(LANG === 'de' ? 'de-CH' : 'fr-CH', o);
  }
  function fmtDT(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString(LANG === 'de' ? 'de-CH' : 'fr-CH', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('fr-CH', { hour: '2-digit', minute: '2-digit' });
  }
  function pct(ok, n) { return n ? Math.round(100 * ok / n) : null; }
  function pill(p) {
    if (p == null) return '<span class="pill p-none">–</span>';
    return '<span class="pill ' + (p >= 80 ? 'p-ok' : p >= 50 ? 'p-mid' : 'p-no') + '">' + p + ' %</span>';
  }
  function toast(m) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }
  function copy(txt) {
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast(L('Copié !', 'Kopiert!')); }, function () {
      var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(L('Copié !', 'Kopiert!')); } catch (e) {} ta.remove();
    });
  }
  function errText(e) {
    var m = e && e.message;
    return ({
      CLASSE_INCONNUE: L('Ce code de classe n’existe pas. Vérifie-le avec ton prof.', 'Diesen Klassencode gibt es nicht. Frag deine Lehrperson.'),
      CODE_PROF_FAUX: L('Le code prof est faux.', 'Der Lehrpersonen-Code ist falsch.'),
      LOGIN_FAUX: L('Adresse e-mail ou mot de passe incorrect.', 'E-Mail-Adresse oder Passwort falsch.'),
      DEJA_INSCRIT: L('Cette adresse a déjà un compte. Connecte-toi.', 'Diese Adresse hat schon ein Konto. Melde dich an.'),
      MDP_TROP_COURT: L('Le mot de passe doit avoir au moins 6 caractères.', 'Das Passwort braucht mindestens 6 Zeichen.'),
      HORS_LIGNE: L('Pas de connexion internet.', 'Keine Internetverbindung.'),
      CONFIRMER_EMAIL: L('Le serveur demande de confirmer l’adresse e-mail : le prof doit désactiver « Confirm email » dans Supabase.', 'Der Server verlangt eine E-Mail-Bestätigung: „Confirm email“ in Supabase ausschalten.'),
      PRENOM_MANQUANT: L('Écris ton prénom.', 'Schreib deinen Vornamen.')
    })[m] || (L('Erreur : ', 'Fehler: ') + m);
  }

  /* ---------- Voix ---------- */
  var voice = null;
  function pickVoice() {
    if (!window.speechSynthesis) return;
    var vs = speechSynthesis.getVoices().filter(function (v) { return /^fr/i.test(v.lang); });
    var rank = function (v) { return (/natural|online/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/fr-FR/i.test(v.lang) ? 1 : 0); };
    vs.sort(function (a, b) { return rank(b) - rank(a); });
    voice = vs[0] || null;
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  var lastU = null, unlocked = false;
  /* iPhone : la voix doit être « débloquée » par un premier toucher, et cancel() juste avant speak() avale la phrase. */
  function unlock() {
    if (unlocked || !window.speechSynthesis) return;
    unlocked = true;
    try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'fr-FR'; speechSynthesis.speak(u); } catch (e) {}
  }
  document.addEventListener('touchend', unlock, { once: true, passive: true });
  document.addEventListener('click', unlock, { once: true });
  function say(txt) {
    if (!window.speechSynthesis || !txt) return;
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    if (!voice) pickVoice();
    var u = new SpeechSynthesisUtterance(String(txt).replace(/\(.*?\)/g, '').replace(/\bqn\b/g, 'quelqu’un').replace(/\bqc\b/g, 'quelque chose'));
    u.lang = 'fr-FR'; if (voice) u.voice = voice; u.rate = .95;
    lastU = u;   // garder une référence (sinon Safari peut l'oublier)
    speechSynthesis.speak(u);
    if (speechSynthesis.paused) speechSynthesis.resume();
  }

  /* ---------- Correction des réponses écrites ---------- */
  function norm(s) {
    return String(s || '').normalize('NFC').toLowerCase()
      .replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .replace(/…|\.\.\./g, ' ').replace(/[.,!?;:«»"¡¿()]/g, ' ')
      .replace(/\s*'\s*/g, "'").replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
  }
  function bare(s) { return norm(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  /* « ne… aucun(e) » → ne aucun / ne aucune ; « comme (au début) » → comme ; « a / b » → a, b */
  function variants(ans) {
    var out = [];
    (Array.isArray(ans) ? ans : [ans]).forEach(function (a) {
      String(a).split(/\s+\/\s+/).forEach(function (v) {
        var list = [v];
        if (/\(/.test(v)) {
          list = [v.replace(/\s*\([^)]*\)/g, '')];
          var suf = v.replace(/\(([a-z/]{1,4})\)/g, function (m, x) { return x.split('/')[0]; });
          if (suf !== v) list.push(suf.replace(/\s*\([^)]*\)/g, ''));
        }
        list.forEach(function (x) {
          out.push(x);
          if (/\bqn\b|\bqc\b/.test(x)) out.push(x.replace(/\bqn\b/g, "quelqu'un").replace(/\bqc\b/g, 'quelque chose'));
        });
      });
    });
    return out;
  }
  function checkText(input, answers) {
    var n = norm(input); if (!n) return 'no';
    var vs = variants(answers), i;
    for (i = 0; i < vs.length; i++) if (norm(vs[i]) === n) return 'ok';
    var b = bare(input);
    for (i = 0; i < vs.length; i++) if (bare(vs[i]) === b) return 'acc';
    return 'no';
  }

  /* ---------- État de l'élève ---------- */
  var KEY = 'fq-eleve-v1';
  var DEF = { v: 1, prenom: '', classe: '', goal: 20, newPer: 5, srs: {}, days: {}, stat: {}, mist: [], newDay: {}, acts: [], hw: [], upd: 0 };
  var S = null, saveT = null;
  function load() { var o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) {} S = Object.assign(JSON.parse(JSON.stringify(DEF)), o || {}); }
  function save() {
    S.upd = Date.now();
    clearTimeout(saveT);
    saveT = setTimeout(saveNow, 400);
  }
  function saveNow() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  window.addEventListener('pagehide', function () { if (S) saveNow(); });
  function logAct(a) {
    a.at = new Date().toISOString();
    S.acts.unshift(a); S.acts = S.acts.slice(0, 400); save();
  }
  var INT = [0, 1, 3, 7, 14, 30];
  function allWords() { var a = []; D.VOCAB.forEach(function (p) { p.words.forEach(function (w) { w.pack = p.id; a.push(w); }); }); return a; }
  var WORDS = allWords();
  function cid(w) { return 'w' + w.n; }
  function seen(w) { return !!S.srs[cid(w)]; }
  function due(w) { var s = S.srs[cid(w)]; return s && s[1] <= today(); }
  function learned(w) { var s = S.srs[cid(w)]; return s && s[0] >= 3; }
  function srsAnswer(w, ok) {
    var s = S.srs[cid(w)] || [0, today()];
    var b = ok ? Math.min(s[0] + 1, INT.length - 1) : 0;
    S.srs[cid(w)] = [b, addDays(today(), ok ? INT[b] : 0)];
  }
  function stat(ref, ok) {
    var s = S.stat[ref] || [0, 0];
    S.stat[ref] = [s[0] + (ok ? 1 : 0), s[1] + 1];
  }
  function countAnswer() { var k = today(); S.days[k] = (S.days[k] || 0) + 1; }
  function streak() {
    var n = 0, k = today();
    if (!(S.days[k] >= 1)) k = addDays(k, -1);
    while (S.days[k] >= 1) { n++; k = addDays(k, -1); }
    return n;
  }
  function newLeft() { return Math.max(0, S.newPer - (S.newDay[today()] || 0)); }

  /* ---------- Fabrique de questions ---------- */
  /* Mélange : la carte d'un mot nouveau vient d'abord, mais sa question arrive au moins 2 étapes plus tard,
     entre des mots à réviser (avant : carte puis question tout de suite, dans l'ordre de la liste). */
  function vocabQs(words, opts) {
    var cards = [], newW = [], rev = [];
    shuffle(words).forEach(function (w) {
      var p = D.VOCAB.filter(function (x) { return x.id === w.pack; })[0];
      var isNew = !seen(w);
      if (isNew) { cards.push({ k: 'card', w: w, tag: p.fr }); S.newDay[today()] = (S.newDay[today()] || 0) + 1; }
      (isNew ? newW : rev).push({ k: 'write', w: w, ref: w.pack, tag: p.fr + (p.def ? '' : ' · n° ' + w.n),
        q: '<span class="big">' + esc(w.de || w.def) + '</span>' + (w.def && w.de ? '<span class="def">' + esc(w.def) + '</span>' : ''),
        sub: L('Écris le mot en français.', 'Schreib das Wort auf Französisch.'),
        a: [w.fr], say: w.fr });
    });
    var seq = [], pend = [];
    cards.forEach(function (c, i) {
      seq.push(c); pend.push(newW[i]);
      if (pend.length > 2) seq.push(pend.shift());
      else if (rev.length) seq.push(rev.shift());
    });
    var rest = shuffle(pend.concat(rev));
    var last = cards.length ? newW[cards.length - 1] : null;   // pas la question du dernier mot juste après sa carte
    if (last && rest[0] === last && rest.length > 1) rest.push(rest.shift());
    return seq.concat(rest);
  }
  /* Insère b au hasard dans a, sans changer l'ordre de a. */
  function interleave(a, b) {
    var out = a.slice();
    b.forEach(function (q) { var pos = Math.floor(Math.random() * (out.length + 1)); out.splice(pos, 0, q); });
    return out;
  }
  /* Grammaire : chaque item a sa boîte (comme le vocabulaire). Ratés et jamais vus d'abord, réussis seulement quand ils sont dus. */
  var GINT = [0, 1, 3, 7, 14, 30];
  /* Clé de l'item : les nouvelles banques (bank:2) ont leurs propres clés, pour ne pas mélanger avec l'ancienne numérotation. */
  function gkey(id, i) { var g = D.GRAM[id]; return id + (g && g.bank ? '@' + g.bank : '') + ':' + i; }
  function gAnswer(k, ok) {
    S.gsrs = S.gsrs || {};
    var s = S.gsrs[k] || [0, today()], b = ok ? Math.min(s[0] + 1, GINT.length - 1) : 0;
    S.gsrs[k] = [b, addDays(today(), ok ? GINT[b] : 1)];
  }
  function gMastered(id) {
    var g = D.GRAM[id]; S.gsrs = S.gsrs || {};
    return g.items.filter(function (it, i) { var s = S.gsrs[gkey(id, i)]; return s && s[0] >= 2; }).length;
  }
  /* Niveaux : 1 reconnaître (choix), 2 compléter (trou), 3 écrire la phrase.
     Le niveau suivant s'ouvre quand la moitié des items du niveau d'avant a été réussie au moins une fois. */
  function lvOf(it) { return it.lv || 1; }
  function gLevel(id) {
    var g = D.GRAM[id], lv = 1; S.gsrs = S.gsrs || {};
    for (var L2 = 2; L2 <= 3; L2++) {
      var prev = [], has = false;
      g.items.forEach(function (it, i) { if (lvOf(it) === L2 - 1) prev.push(i); if (lvOf(it) === L2) has = true; });
      if (!has) break;
      var okN = prev.filter(function (i) { var s = S.gsrs[gkey(id, i)]; return s && s[0] >= 1; }).length;
      if (prev.length && okN * 2 >= prev.length) lv = L2; else break;
    }
    return lv;
  }
  /* « j’___ » ou « je ___ » trahit la réponse (voyelle ou pas) : on affiche toujours « je / j’ ___ ». */
  function jeJ(q) { return q.replace(/(^|[^A-Za-zÀ-ÿ])([Jj])(?:’|'|e )___/g, function (m, b, j) { return b + (j === 'J' ? 'Je / J’ ' : 'je / j’ ') + '___'; }); }
  function gramQs(id, n) {
    var g = D.GRAM[id], t = today(); S.gsrs = S.gsrs || {};
    var open = gLevel(id);
    var idx = g.items.map(function (it, i) { return i; });
    var rank = function (i) {
      var s = S.gsrs[gkey(id, i)], lv = lvOf(g.items[i]);
      if (!s) return lv <= open ? 1 + lv / 10 : 9;   // jamais vu : niveau ouvert le plus bas d'abord ; niveaux fermés à la fin
      if (s[1] <= t) return s[0] === 0 ? 0 : 2;      // raté (0) ou dû (2)
      return 3;                                      // pas encore dû
    };
    var order = shuffle(idx).sort(function (a, b) {
      var ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 3) return S.gsrs[gkey(id, a)][1] < S.gsrs[gkey(id, b)][1] ? -1 : 1;
      return 0;
    });
    return order.slice(0, n).map(function (i) {
      var it = g.items[i];
      var o = it.o ? it.o.map(function (x, j) { return { t: x, ok: j === it.a }; }) : null;
      var full = it.g ? it.q.replace('___', it.a[0].split(/\s+\/\s+/)[0]).replace(/\s*\([^)]*\)\s*$/, '') : '';
      return { k: it.o ? 'mc' : 'write', gid: gkey(id, i), ref: id, tag: g.letter + '. ' + g.fr, lv: lvOf(it),
        q: jeJ(esc(it.q)).replace('___', '<span class="gap">___</span>'),
        sub: it.w ? L('Écris la phrase.', 'Schreib den Satz.') : it.g ? L('Complète le trou.', 'Ergänze die Lücke.') : '',
        a: it.a, o: o ? shuffle(o) : null, ex: it.ex, exde: it.exde,
        say: it.w ? it.a[0].split(/\s+\/\s+/)[0] : it.g ? full : /___/.test(it.q) ? it.q.replace('___', it.o[it.a]).replace(/\s*\([^)]*\)\s*$/, '') : it.o[it.a] };
    }).sort(function (a, b) { return a.lv - b.lv; });
  }
  function conjQs(id, n) {
    var g = D.CONJ[id], out = [], tries = 0, tn = C.TENSES.filter(function (t) { return t.id === id; })[0];
    while (out.length < n && tries++ < 200) {
      var v = pick(g.verbs), k = Math.floor(Math.random() * 6), tb = C.table(v, id);
      if (!tb || !tb[k]) continue;
      var cell = tb[k], fem = (k === 2 || k === 5) && Math.random() < .5;
      var ans = fem ? cell.f : ((k === 2 || k === 5) ? cell.m : cell.m.concat(cell.f));
      var subj = C.subject(k, ans[0], { fem: fem });
      var key = v + k + fem;
      if (out.some(function (q) { return q.key === key; })) continue;
      out.push({ k: 'conj', key: key, ref: id, tag: g.letter + '. ' + g.fr,
        q: '<span class="big">' + esc(k === 0 ? 'je / j’' : subj) + ' … </span><span class="mid">(' + esc(v) + ')</span>',
        sub: tn.fr + (LANG === 'de' ? ' – ' + tn.de : ''), a: ans, subj: subj, say: C.subject(k, ans[0], { fem: fem }).replace(/'$/, "'") + (/'$/.test(subj) ? '' : ' ') + ans[0] });
    }
    return out;
  }
  function themeQs(id, n) { return D.GRAM[id] ? gramQs(id, n) : conjQs(id, n); }
  function themeName(id, lang) { var g = D.GRAM[id] || D.CONJ[id]; return (lang || LANG) === 'de' ? g.de : g.fr; }
  function packOf(id) { return D.VOCAB.filter(function (p) { return p.id === id; })[0]; }

  function dailyQs() {
    var dueW = shuffle(WORDS.filter(function (w) { return seen(w) && due(w); })).slice(0, 10);
    var nw = WORDS.filter(function (w) { return !seen(w); }).slice(0, Math.min(newLeft(), 5));
    var qs = vocabQs(dueW.concat(nw));
    // grammaire : le thème le plus faible (ou jamais fait) + un thème au hasard
    var th = D.THEMES.map(function (t) { var s = S.stat[t.id]; return { id: t.id, p: s ? s[0] / s[1] : -1 }; })
      .sort(function (a, b) { return a.p - b.p; });
    var g1 = th[0].id, g2 = pick(th.slice(1)).id;
    var nG = qs.filter(function (q) { return q.k !== 'card'; }).length < 8 ? 6 : 4;
    return interleave(qs, themeQs(g1, nG).concat(themeQs(g2, 3)));
  }
  function packQs(id) {
    var p = packOf(id);
    var ws = p.words.slice();
    var nw = ws.filter(function (w) { return !seen(w); });
    var old = shuffle(ws.filter(seen)).sort(function (a, b) { return (due(b) ? 1 : 0) - (due(a) ? 1 : 0); });
    return vocabQs(nw.concat(old).slice(0, 15));
  }

  /* ---------- Séance d'exercices ---------- */
  var R = null;   // séance en cours
  function startSession(o) {
    var qs = o.qs.filter(Boolean);
    if (!qs.length) { toast(L('Rien à réviser pour l’instant !', 'Gerade nichts zu wiederholen!')); return; }
    R = { title: o.title, type: o.type, ref: o.ref, devoir: o.devoir || null, tache: o.tache, back: o.back || home,
      queue: qs, i: 0, ok: 0, n: 0, errs: [], tried: {}, state: 'ask', noLog: o.noLog };
    R.total = qs.filter(function (q) { return q.k !== 'card'; }).length;
    renderQ();
  }
  function progressBar() {
    var done = R.queue.slice(0, R.i).filter(function (q) { return q.k !== 'card' && !q.retry; }).length;
    return '<div class="bar"><button class="x" data-act="quit" aria-label="' + L('Arrêter', 'Beenden') + '">×</button>' +
      '<div class="prog"><i style="width:' + Math.round(100 * done / Math.max(1, R.total)) + '%"></i></div>' +
      '<span class="cnt">' + done + ' / ' + R.total + '</span></div>';
  }
  var KEYS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ù', 'î', 'ô', 'ë', 'œ', '’'];
  function renderQ() {
    window.scrollTo(0, 0);
    if (R.i >= R.queue.length) return endSession();
    var q = R.queue[R.i], h = '<div class="wrap">' + progressBar();
    h += '<span class="tag c-' + tagColor(q.ref) + '">' + esc(q.tag || '') + '</span>' + (q.retry ? ' <span class="tag c-grau">↻ ' + L('Encore une fois', 'Noch einmal') + '</span>' : '');
    if (q.k === 'card') {
      h += '<div class="card"><p class="hint">' + L('Nouveau mot', 'Neues Wort') + '</p><p class="big">' + esc(q.w.fr) + '</p>' +
        '<p class="mid">' + esc(q.w.de || q.w.def) + '</p>' + (q.w.def && q.w.de ? '<p class="def">' + esc(q.w.def) + '</p>' : '') + '<button class="spk" data-act="say" data-t="' + esc(q.w.fr) + '">🔊 ' + L('Écouter', 'Anhören') + '</button></div>' +
        '<button class="btn full" style="margin-top:16px" data-act="next" id="nextBtn">' + L('Je l’ai noté, continuer', 'Gemerkt, weiter') + '</button>';
      app.innerHTML = h + '</div>';
      say(q.w.fr);
      document.getElementById('nextBtn').focus();
      return;
    }
    h += '<div class="prompt"><p class="q">' + q.q + '</p>' + (q.sub ? '<p class="hint">' + esc(q.sub) + '</p>' : '') + '</div>';
    if (q.k === 'mc') {
      h += '<div class="opts">' + q.o.map(function (o, i) { return '<button data-act="opt" data-i="' + i + '">' + esc(o.t) + '</button>'; }).join('') + '</div>';
    } else {
      h += '<form class="inrow" data-act="answer" autocomplete="off"><input id="ans" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="' + L('Ta réponse', 'Deine Antwort') + '">' +
        '<button class="btn">' + L('Valider', 'Prüfen') + '</button></form>' +
        '<div class="keys">' + KEYS.map(function (k) { return '<button type="button" data-act="key" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>';
    }
    h += '<div id="fb"></div>';
    app.innerHTML = h + '</div>';
    var inp = document.getElementById('ans'); if (inp) inp.focus();
  }
  function tagColor(ref) {
    if (!ref) return 'grau';
    if (ref[0] === 'v') return 'gelb';
    return ({ pres: 'blau', impf: 'blau', pc: 'blau', interro: 'orange', pcimp: 'gruen', neg: 'pink', cause: 'gruen' })[ref] || 'grau';
  }
  function grade(res, given) {
    var q = R.queue[R.i], first = !q.retry, ok = res !== 'no';
    if (first) {
      R.n++; if (ok) R.ok++;
      countAnswer();
      stat(q.ref, ok);
      if (q.w) srsAnswer(q.w, ok);
      if (q.gid) gAnswer(q.gid, ok);
      if (!ok) {
        q.given = given;
        R.errs.push(q);
        S.mist.unshift({ q: q.w ? (q.w.de || q.w.def) : q.q.replace(/<[^>]+>/g, ''), a: given, r: correctText(q), d: today() });
        S.mist = S.mist.slice(0, 40);
      }
      save();
    }
    if (!ok && !q.retry) {   // la question revient une fois en fin de série
      var copyQ = Object.assign({}, q, { retry: true });
      if (copyQ.o) copyQ.o = shuffle(copyQ.o);
      R.queue.push(copyQ);
    }
    var fb = document.getElementById('fb'), ex = LANG === 'de' && q.exde ? q.exde : q.ex;
    var cls = res === 'ok' ? 'ok' : res === 'acc' ? 'acc' : 'no';
    var html = '<div class="fb ' + cls + '">';
    if (res === 'ok') html += '<p class="res">✓ ' + pick([L('Juste !', 'Richtig!'), L('Bravo !', 'Super!'), L('Parfait !', 'Perfekt!')]) + '</p>';
    else if (res === 'acc') html += '<p class="res">✓ ' + L('Juste, mais attention aux accents :', 'Richtig, aber achte auf die Akzente:') + '</p><p><b>' + esc(correctText(q)) + '</b></p>';
    else html += '<p class="res">✗ ' + L('Pas encore. La bonne réponse :', 'Noch nicht. Die richtige Antwort:') + '</p><p><b>' + esc(correctText(q)) + '</b>' +
      (given && q.k !== 'mc' ? ' <span class="muted">(' + L('toi', 'du') + ' : <s>' + esc(given) + '</s>)</span>' : '') + '</p>';
    if (ex) html += '<p>' + esc(ex) + '</p>';
    if (res === 'no' && q.k !== 'mc' && first) html += '<p><button class="linkbtn" data-act="override">' + L('J’avais juste (autre réponse correcte)', 'Meine Antwort war auch richtig') + '</button></p>';
    html += '</div><button class="btn full" style="margin-top:12px" data-act="next" id="nextBtn">' + L('Continuer', 'Weiter') + ' →</button>';
    fb.innerHTML = html;
    if (q.say) say(q.say);
    R.state = 'shown';
    document.getElementById('nextBtn').focus();
  }
  function correctText(q) {
    if (q.k === 'mc') { var o = q.o.filter(function (x) { return x.ok; })[0]; return o.t; }
    if (q.k === 'conj') { var s = q.subj; return (/'$/.test(s) ? s : s + ' ') + q.a[0]; }
    return Array.isArray(q.a) ? q.a[0] : q.a;
  }
  function promptText(q) {
    if (q.w) return q.w.de || q.w.def;
    return q.q.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }
  function endSession() {
    var p = pct(R.ok, R.n), sc = R;
    var msg = p >= 90 ? L('Excellent !', 'Ausgezeichnet!') : p >= 70 ? L('Bien joué !', 'Gut gemacht!') : p >= 50 ? L('Pas mal, continue !', 'Nicht schlecht, weiter so!') : L('Courage, ça va venir !', 'Kopf hoch, das kommt!');
    var h = '<div class="wrap done"><h1>' + msg + '</h1><p class="muted">' + esc(sc.title) + '</p>' +
      '<p class="score">' + sc.ok + ' / ' + sc.n + '</p>' +
      '<p>' + L('Aujourd’hui : ', 'Heute: ') + (S.days[today()] || 0) + ' / ' + S.goal + ' ' + L('réponses', 'Antworten') +
      ((S.days[today()] || 0) >= S.goal ? ' 🎉 ' + L('Objectif atteint !', 'Ziel erreicht!') : '') + '</p>';
    if (sc.errs.length) {
      h += '<div class="errs"><h3>' + L('À revoir', 'Noch einmal anschauen') + '</h3>' + sc.errs.map(function (q) {
        return '<div class="er"><span>' + (q.w ? esc(q.w.de || q.w.def) : q.q.replace('<span class="gap">___</span>', '___')) + '</span><b>' + esc(correctText(q)) + '</b></div>';
      }).join('') + '</div><button class="btn full" data-act="redo">' + L('Refaire mes erreurs', 'Meine Fehler wiederholen') + '</button>';
    }
    h += '<button class="btn ghost full" data-act="back">' + L('Retour', 'Zurück') + '</button></div>';
    app.innerHTML = h;
    if (!sc.noLog && sc.n) logAct({ type: sc.type, ref: sc.ref, titre: sc.title, score: sc.ok, total: sc.n, devoir: sc.devoir, tache: sc.tache,
      errs: sc.errs.slice(0, 12).map(function (q) { return [promptText(q), q.given || '', correctText(q)]; }) });
    R.finished = true;
  }

  /* ---------- Codes (liens de devoirs, bilans) ---------- */
  function b64e(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return JSON.parse(decodeURIComponent(escape(atob(s)))); }
  function siteURL() { return new URL(PROF ? '../' : './', location.href).href.split('?')[0].split('#')[0]; }
  function rid() { var A = 'abcdefghjkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }

  /* ---------- Devoirs (élève) ---------- */
  function taskLabel(t, lang) {
    lang = lang || LANG;
    var de = lang === 'de';
    if (t.t === 'vocab') {
      var p = packOf(t.ref); if (!p) return '?';
      return p.def ? (de ? 'Wortschatz « ' + p.de + ' » (' + p.src + ')' : 'Vocabulaire « ' + p.fr + ' » (' + p.src + ')')
        : (de ? 'Wortschatz Nr. ' : 'Vocabulaire ') + p.from + '–' + p.to + ' « ' + (de ? p.de : p.fr) + ' »';
    }
    if (t.t === 'gram' || t.t === 'conj') return (de ? 'Grammatik: ' : 'Grammaire : ') + themeName(t.ref, lang) + ' (' + (t.n || 10) + (de ? ' Fragen)' : ' questions)');
    if (t.t === 'jour') return de ? 'Training des Tages an ' + t.n + ' Tagen' : 'Entraînement du jour, ' + t.n + ' jours';
    if (t.t === 'libre') return de ? (t.de || t.fr) : (t.fr || t.de);
    return '';
  }
  function taskDone(h, i) {
    var t = h.k[i];
    if (t.t === 'jour') {
      var from = (h.added || '').slice(0, 10), to = h.e || '9999', days = {};
      S.acts.forEach(function (a) { var d = dkey(new Date(a.at)); if (a.type === 'jour' && d >= from && d <= to) days[d] = 1; });
      var n = Object.keys(days).length;
      return { done: n >= t.n, info: n + ' / ' + t.n, n: n };
    }
    var best = null, any = false, when = null;
    S.acts.forEach(function (a) {
      if (a.devoir === h.i && a.tache === i) { any = true; when = when || a.at; var p = pct(a.score, a.total); if (p != null && (best == null || p > best)) best = p; }
    });
    return { done: any, score: best, at: when };
  }
  function hwDone(h) { return h.k.every(function (t, i) { return taskDone(h, i).done; }); }
  function visibleHW() { var lim = addDays(today(), -14); return S.hw.filter(function (h) { return !h.e || h.e >= lim; }); }
  function hwHTML() {
    var list = visibleHW();
    if (!list.length) return '';
    return list.map(function (h) {
      var late = h.e && h.e < today(), all = hwDone(h);
      return '<section class="hw"><div class="hw-h"><b>' + (all ? '✅ ' : '📌 ') + esc(h.t || L('Devoirs', 'Hausaufgaben')) + '</b>' +
        (h.e ? '<span class="due' + (late && !all ? ' late' : '') + '">' + L('pour le ', 'bis ') + fmtDate(h.e, true) + '</span>' : '') + '</div>' +
        h.k.map(function (t, i) {
          var st = taskDone(h, i);
          var btn = t.t === 'libre' ? (st.done ? '' : '<button class="btn sm ghost" data-act="hwfree" data-h="' + h.i + '" data-i="' + i + '">' + L('C’est fait', 'Erledigt') + '</button>')
            : t.t === 'jour' ? (st.done ? '' : '<button class="btn sm ghost" data-act="daily">' + L('S’entraîner', 'Üben') + '</button>')
            : '<button class="btn sm' + (st.done ? ' ghost' : '') + '" data-act="hwgo" data-h="' + h.i + '" data-i="' + i + '">' + (st.done ? L('Refaire', 'Nochmal') : L('Commencer', 'Starten')) + '</button>';
          return '<div class="task' + (st.done ? ' on' : '') + '"><span class="ck">' + (st.done ? '✓' : '') + '</span><span>' + esc(taskLabel(t)) +
            (st.info ? '<small>' + st.info + ' ' + L('jours', 'Tage') + '</small>' : st.score != null ? '<small>' + L('Meilleur score : ', 'Bestes Ergebnis: ') + st.score + ' %</small>' : '') + '</span>' + btn + '</div>';
        }).join('') +
        ((LANG === 'de' ? h.nd || h.nf : h.nf || h.nd) ? '<div class="note">' + esc(LANG === 'de' ? h.nd || h.nf : h.nf || h.nd) + '</div>' : '') +
        '<div class="btns" style="margin-top:12px"><button class="btn' + (all ? '' : ' ghost') + '" data-act="rendre" data-h="' + h.i + '">📨 ' + L('Rendre mes devoirs', 'Hausaufgaben abgeben') + '</button>' +
        (h.sent ? '<span class="small muted" style="align-self:center">' + L('Déjà rendu le ', 'Abgegeben am ') + fmtDT(h.sent) + '</span>' : '') + '</div>' +
        '</section>';
    }).join('');
  }

  /* ---------- Bilan envoyé au prof ---------- */
  function bilanObj(h) {
    var d = [], k = today();
    for (var i = 13; i >= 0; i--) d.push(S.days[addDays(k, -i)] || 0);
    var hws = (h ? [h] : visibleHW()).map(function (x) {
      return { i: x.i, t: x.t, e: x.e, k: x.k.map(function (t, j) { var s = taskDone(x, j); return [s.done ? 1 : 0, s.score, s.n]; }) };
    });
    return { v: 1, p: S.prenom, c: S.classe, t: new Date().toISOString(), j: k, s: streak(), d: d, h: hws };
  }
  function bilanText(h) {
    var b = bilanObj(h), n14 = b.d.slice(-14).reduce(function (a, x) { return a + x; }, 0), a14 = b.d.slice(-14).filter(Boolean).length;
    var s = 'Bonjour,\n\n' + (h ? 'Je rends mes devoirs.' : 'Voici mon bilan d’entraînement.') + '\n\nÉlève : ' + S.prenom + (S.classe ? ' (' + S.classe + ')' : '') + '\n';
    b.h.forEach(function (x) {
      var hw = S.hw.filter(function (y) { return y.i === x.i; })[0];
      s += '\nDevoirs « ' + (x.t || 'Devoirs') + ' »' + (x.e ? ' pour le ' + x.e.split('-').reverse().join('.') : '') + ' :\n';
      x.k.forEach(function (r, j) {
        s += (r[0] ? '  ✓ ' : '  ✗ ') + taskLabel(hw.k[j], 'fr') + (r[1] != null ? ' – ' + r[1] + ' %' : r[2] != null ? ' – ' + r[2] + ' jour(s)' : '') + (r[0] ? '' : ' – pas encore fait') + '\n';
        var last = S.acts.filter(function (a) { return a.devoir === x.i && a.tache === j; })[0];
        if (last && last.errs && last.errs.length) {
          s += '     Erreurs (dernier essai, ' + last.score + '/' + last.total + ') :\n';
          last.errs.slice(0, 5).forEach(function (e) { s += '     • ' + e[0] + ' → « ' + (e[1] || '–') + ' » ✗ « ' + e[2] + ' » ✓\n'; });
        }
      });
    });
    if (!h && S.mist.length) {
      s += '\nMes dernières erreurs :\n';
      S.mist.slice(0, 6).forEach(function (e) { s += '  • ' + e.q + ' → « ' + (e.a || '–') + ' » ✗ « ' + e.r + ' » ✓\n'; });
    }
    s += '\nEntraînement : ' + b.s + ' jour(s) de suite, ' + a14 + ' jour(s) actif(s) et ' + n14 + ' réponses sur les 14 derniers jours.\n';
    s += '\nCode pour la page prof (ne pas modifier) :\nFQ1-' + b64e(b) + '\n';
    return s;
  }
  function sendBilan(h) {
    window.scrollTo(0, 0);
    var subj = (CFG.tag ? CFG.tag + ' ' : '') + (h ? 'Devoirs' : 'Bilan') + ' – ' + S.prenom + (S.classe ? ' (' + S.classe + ')' : '') + (h && h.t ? ' – ' + h.t : '');
    var body = bilanText(h);
    if (h) { h.sent = new Date().toISOString(); save(); }
    var to = CFG.mail || '';
    var href = 'mailto:' + encodeURIComponent(to).replace('%40', '@') + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
    var fname = (h ? 'devoirs' : 'bilan') + '-' + (S.prenom || 'eleve').replace(/[^\wÀ-ÿ-]+/g, '-') + '-' + today() + '.txt';
    nav._bilan = body; nav._bilanSubj = subj; nav._bilanFile = fname;
    app.innerHTML = '<div class="wrap"><button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>📨 ' + (h ? L('Rendre mes devoirs', 'Hausaufgaben abgeben') : L('Envoyer mon bilan', 'Meine Bilanz senden')) + '</h2>' +
      '<p>' + L('Ton rapport est prêt (réussites et erreurs). Choisis comment tu le rends :', 'Dein Bericht ist bereit (Erfolge und Fehler). Wähle, wie du ihn abgibst:') + '</p><div class="tiles">' +
      (to ? '<a class="tile" href="' + esc(href) + '"><span class="ic c-gelb">✉</span><span><b>' + L('Par mail', 'Per Mail') + '</b><small>' + L('Ta messagerie s’ouvre avec le message prêt : appuie sur « Envoyer ».', 'Dein Mailprogramm öffnet sich mit der fertigen Nachricht: auf „Senden“ drücken.') + '</small></span><span class="go">›</span></a>' : '') +
      '<button class="tile" data-act="dlbilan"><span class="ic c-blau">⬇</span><span><b>' + L('Télécharger le rapport (devoir Teams)', 'Bericht herunterladen (Teams-Aufgabe)') + '</b><small>' + L('Joins le fichier au devoir dans Teams, puis clique sur « Rendre ».', 'Hänge die Datei an die Aufgabe in Teams und klicke auf „Abgeben“.') + '</small></span><span class="go">›</span></button>' +
      '<button class="tile" data-act="copybilan"><span class="ic c-gruen">⧉</span><span><b>' + L('Copier le rapport', 'Bericht kopieren') + '</b><small>' + L('Colle-le dans un message Teams ou un mail à ton prof.', 'Füge ihn in eine Teams-Nachricht oder eine Mail ein.') + '</small></span><span class="go">›</span></button></div>' +
      '<h3>' + L('Aperçu', 'Vorschau') + '</h3><div class="teams">' + esc(body) + '</div></div>';
  }

  /* ---------- Écrans élève ---------- */
  function ringSVG(v, max) {
    var r = 50, c = 2 * Math.PI * r, f = Math.min(1, v / max);
    return '<div class="ring"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="' + r + '"/><circle class="rf" cx="60" cy="60" r="' + r + '" stroke-dasharray="' + (c * f) + ' ' + c + '"/></svg>' +
      '<div><b>' + v + '</b><span>/ ' + max + '</span></div></div>';
  }
  function weekHTML() {
    var names = LANG === 'de' ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] : ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    var wd = (new Date().getDay() + 6) % 7, k0 = addDays(today(), -wd), h = '';
    for (var i = 0; i < 7; i++) {
      var k = addDays(k0, i), n = S.days[k] || 0;
      h += '<span class="' + (n >= S.goal ? 'full' : n > 0 ? 'part' : '') + '" title="' + k + '">' + names[i] + '</span>';
    }
    return '<div class="week">' + h + '</div>';
  }
  function tile(act, ic, cls, title, sub, extra) {
    return '<button class="tile ' + (extra || '') + '" data-act="' + act + '"><span class="ic ' + cls + '">' + ic + '</span><span><b>' + title + '</b><small>' + sub + '</small></span><span class="go">›</span></button>';
  }
  function home() {
    window.scrollTo(0, 0);
    R = null;
    var nDue = WORDS.filter(function (w) { return seen(w) && due(w); }).length;
    var nT = S.days[today()] || 0, st = streak();
    app.innerHTML = '<div class="wrap">' +
      '<section class="hero">' + ringSVG(nT, S.goal) + '<div><p class="hello">' + L('Salut ', 'Hallo ') + esc(S.prenom) + ' 👋</p>' +
      '<p class="streak">' + (st ? '🔥 ' + st + ' ' + (st > 1 ? L('jours de suite', 'Tage in Folge') : L('jour', 'Tag')) : L('C’est parti !', 'Los geht’s!')) + '</p>' +
      '<p class="small muted" style="margin:4px 0 0">' + (nT >= S.goal ? L('Objectif du jour atteint. Bravo !', 'Tagesziel erreicht. Bravo!') : L('Objectif : ', 'Ziel: ') + S.goal + ' ' + L('réponses par jour', 'Antworten pro Tag')) + '</p>' +
      weekHTML() + '</div></section>' + hwHTML() +
      '<div class="tiles">' +
      tile('daily', '▶', '', L('Entraînement du jour', 'Training des Tages'), L('5 à 10 minutes : mots à réviser, nouveaux mots et grammaire', '5–10 Minuten: Wörter wiederholen, neue Wörter und Grammatik') + (nDue ? ' · ' + nDue + ' ' + L('à réviser', 'zu wiederholen') : ''), 'main') +
      tile('vocab', 'Aa', 'c-gelb', L('Vocabulaire', 'Wortschatz'), L('Les thèmes du semestre et les mots 1 à 100', 'Die Themen des Semesters und die Wörter 1–100')) +
      tile('gram', 'A–G', 'c-blau', L('Grammaire', 'Grammatik'), L('Les 7 thèmes de l’examen', 'Die 7 Prüfungsthemen')) +
      tile('stats', '📈', 'c-gruen', L('Mes progrès', 'Meine Fortschritte'), L('Série, résultats, erreurs, bilan pour le prof', 'Serie, Ergebnisse, Fehler, Bilanz für die Lehrperson')) +
      '</div>' + footer() + '</div>';
  }
  function footer() {
    return '<div class="btns" style="margin-top:22px;align-items:center"><label class="small muted">' + L('Objectif par jour', 'Tagesziel') + ' <select data-act="goal" class="field" style="width:auto;min-height:38px;padding:4px 8px">' +
      [10, 20, 30, 50].map(function (g) { return '<option' + (g === S.goal ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></label>' +
      '<button class="iconbtn" data-act="profile">' + L('Mon nom et ma classe', 'Name und Klasse') + '</button><button class="iconbtn" data-act="backup">' + L('Sauvegarde', 'Sicherung') + '</button></div>' +
      '<p class="small muted" style="margin-top:14px">' + L('Ta progression est enregistrée sur cet appareil et dans ce navigateur.', 'Dein Fortschritt wird auf diesem Gerät und in diesem Browser gespeichert.') + ' v' + VERSION + '</p>';
  }
  function vocabView() {
    window.scrollTo(0, 0);
    var h = '<div class="wrap"><button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>' + L('Vocabulaire', 'Wortschatz') + '</h2>' +
      '<p class="muted">' + L('Les nouveaux mots apparaissent d’abord en carte, ensuite tu les écris. Ils reviennent au bon moment (après 1, 3, 7, 14 et 30 jours).', 'Neue Wörter siehst du zuerst als Karte, dann schreibst du sie. Sie kommen im richtigen Moment zurück (nach 1, 3, 7, 14 und 30 Tagen).') + '</p>';
    var groups = [[L('1er quartal', '1. Quartal'), D.VOCAB.filter(function (p) { return p.def; })],
      [L('Vocabulaire numéroté 1 à 100', 'Nummerierter Wortschatz 1–100'), D.VOCAB.filter(function (p) { return !p.def; })]];
    groups.forEach(function (g) {
      h += '<h3>' + g[0] + '</h3><div class="list">';
      g[1].forEach(function (p) {
        var nL = p.words.filter(learned).length, nS = p.words.filter(seen).length, nD = p.words.filter(function (w) { return seen(w) && due(w); }).length;
        h += '<div class="li"><div><b>' + esc(L(p.fr, p.de)) + '</b><small>' + esc(p.src) + ' · ' + nL + ' / ' + p.words.length + ' ' + L('appris', 'gelernt') +
          (nS < p.words.length ? ' · ' + (p.words.length - nS) + ' ' + L('nouveaux', 'neu') : '') + (nD ? ' · ' + nD + ' ' + L('à réviser', 'zu wiederholen') : '') + '</small>' +
          '<span class="mbar"><i style="width:' + Math.round(100 * nL / p.words.length) + '%"></i></span></div>' +
          '<div class="btns"><button class="btn sm ghost" data-act="vlist" data-p="' + p.id + '">' + L('Liste', 'Liste') + '</button><button class="btn sm" data-act="vgo" data-p="' + p.id + '">' + L('S’entraîner', 'Üben') + '</button></div></div>';
      });
      h += '</div>';
    });
    app.innerHTML = h + '</div>';
  }
  function vlistView(id) {
    window.scrollTo(0, 0);
    var p = packOf(id);
    app.innerHTML = '<div class="wrap"><button class="linkbtn" data-act="vocab">← ' + L('Vocabulaire', 'Wortschatz') + '</button><h2>' + esc(L(p.fr, p.de)) + '</h2><p class="muted">' + esc(p.src) + '</p>' +
      '<table class="vt"><tr><th>#</th><th>' + L('Français', 'Französisch') + '</th><th>' + L('Allemand', 'Deutsch') + '</th><th></th></tr>' +
      p.words.map(function (w, i) { return '<tr><td class="n">' + (p.def ? i + 1 : w.n) + '</td><td><b>' + esc(w.fr) + '</b></td><td>' + esc(w.de || w.def) + (w.def && w.de ? '<br><small class="muted">' + esc(w.def) + '</small>' : '') + '</td><td><button class="spk" style="margin:0" data-act="say" data-t="' + esc(w.fr) + '" aria-label="' + L('Écouter', 'Anhören') + '">🔊</button></td></tr>'; }).join('') +
      '</table><button class="btn full" style="margin-top:16px" data-act="vgo" data-p="' + p.id + '">' + L('S’entraîner', 'Üben') + '</button></div>';
  }
  var RAPPEL = {
    pres: ['<p><b>-er</b> : je parle, tu parles, il parle, nous parlons, vous parlez, ils parlent. <b>-ir</b> (finir) : nous finissons, ils finissent. <b>-re</b> (attendre) : j’attends, il attend.</p><p>Irréguliers : être, avoir, aller, faire, prendre, venir, pouvoir, vouloir, devoir, savoir. Pronominaux : je me lève, nous nous reposons.</p>',
      '<p><b>-er</b>: je parle, tu parles, il parle, nous parlons, vous parlez, ils parlent. <b>-ir</b> (finir): nous finissons, ils finissent. <b>-re</b> (attendre): j’attends, il attend.</p><p>Unregelmässig: être, avoir, aller, faire, prendre, venir, pouvoir, vouloir, devoir, savoir. Reflexiv: je me lève, nous nous reposons.</p>'],
    interro: ['<p>3 façons : <b>Tu viens ?</b> (intonation) · <b>Est-ce que tu viens ?</b> · <b>Viens-tu ?</b> (inversion, avec -t- entre deux voyelles : aime-t-il).</p><p>Mots : qui, que / qu’est-ce que, où, quand, comment, combien, pourquoi, quel / quelle / quels / quelles.</p>',
      '<p>3 Arten: <b>Tu viens ?</b> (Intonation) · <b>Est-ce que tu viens ?</b> · <b>Viens-tu ?</b> (Inversion, mit -t- zwischen zwei Vokalen: aime-t-il).</p><p>Fragewörter: qui (wer), que / qu’est-ce que (was), où (wo), quand (wann), comment (wie), combien (wie viel), pourquoi (warum), quel(le)(s) (welche/r/s).</p>'],
    impf: ['<p>Radical de <b>nous</b> au présent + <b>-ais, -ais, -ait, -ions, -iez, -aient</b>. nous finissons → je finissais. Exception : être → j’étais.</p><p>Pour les habitudes, les descriptions, la météo, les souvenirs.</p>',
      '<p>Stamm von <b>nous</b> im Präsens + <b>-ais, -ais, -ait, -ions, -iez, -aient</b>. nous finissons → je finissais. Ausnahme: être → j’étais.</p><p>Für Gewohnheiten, Beschreibungen, Wetter, Erinnerungen.</p>'],
    pc: ['<p><b>avoir / être</b> au présent + <b>participe passé</b>. j’ai pris, j’ai fait, j’ai vu, j’ai mis.</p><p>Avec <b>être</b> (aller, venir, partir, arriver, rester, tomber… et les verbes pronominaux), le participe s’accorde : elle est partie, nous nous sommes reposés.</p>',
      '<p><b>avoir / être</b> im Präsens + <b>Partizip</b>. j’ai pris, j’ai fait, j’ai vu, j’ai mis.</p><p>Mit <b>être</b> (aller, venir, partir, arriver, rester, tomber… und reflexive Verben) wird das Partizip angeglichen: elle est partie, nous nous sommes reposés.</p>'],
    pcimp: ['<p><b>Imparfait</b> = le décor : description, météo, habitude (d’habitude, chaque été, souvent, pendant que).</p><p><b>Passé composé</b> = les actions de l’histoire (un jour, soudain, tout à coup, le lendemain, finalement).</p>',
      '<p><b>Imparfait</b> = Hintergrund: Beschreibung, Wetter, Gewohnheit (d’habitude, chaque été, souvent, pendant que).</p><p><b>Passé composé</b> = die Handlungen der Geschichte (un jour, soudain, tout à coup, le lendemain, finalement).</p>'],
    neg: ['<p><b>ne + verbe + pas / plus / jamais / rien / personne / aucun / nulle part / pas encore / pas du tout / plus jamais</b>. ne → n’ devant une voyelle.</p><p>Passé composé : je n’ai <b>rien</b> vu, mais je n’ai vu <b>personne</b>. Après la négation : un / une / des → <b>de</b> (je n’ai pas de portable).</p>',
      '<p><b>ne + Verb + pas / plus / jamais / rien / personne / aucun / nulle part / pas encore / pas du tout / plus jamais</b>. ne → n’ vor Vokal.</p><p>Passé composé: je n’ai <b>rien</b> vu, aber je n’ai vu <b>personne</b>. Nach der Verneinung: un / une / des → <b>de</b> (je n’ai pas de portable).</p>'],
    cause: ['<p>+ phrase : <b>parce que</b> (réponse à « Pourquoi ? »), <b>car</b> (au milieu, à l’écrit), <b>comme</b> (au début), <b>puisque</b> (raison connue).</p><p>+ nom : <b>à cause de</b> (négatif), <b>grâce à</b> (positif). de + le = du, de + les = des, à + le = au, à + les = aux.</p>',
      '<p>+ Satz: <b>parce que</b> (Antwort auf « Pourquoi? »), <b>car</b> (Satzmitte, schriftlich), <b>comme</b> (am Satzanfang), <b>puisque</b> (bekannter Grund).</p><p>+ Nomen: <b>à cause de</b> (negativ), <b>grâce à</b> (positiv). de + le = du, de + les = des, à + le = au, à + les = aux.</p>']
  };
  var openRappel = {};
  function gramView() {
    window.scrollTo(0, 0);
    var h = '<div class="wrap"><button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>' + L('Grammaire', 'Grammatik') + '</h2>' +
      '<p class="muted">' + L('Les questions ratées reviennent le lendemain, les nouvelles passent d’abord. Une question est « maîtrisée » quand tu l’as réussie 2 fois, à des jours différents. 3 niveaux : 1 choisir, 2 compléter, 3 écrire la phrase. Le niveau suivant s’ouvre quand tu as réussi la moitié du niveau d’avant.', 'Falsche Fragen kommen am nächsten Tag zurück, neue kommen zuerst. Eine Frage ist « sicher », wenn du sie zweimal an verschiedenen Tagen richtig hattest. 3 Stufen: 1 wählen, 2 ergänzen, 3 den Satz schreiben. Die nächste Stufe öffnet sich, wenn du die Hälfte der Stufe davor richtig hattest.') + '</p><div class="tiles">';
    D.THEMES.forEach(function (t) {
      var g = D.GRAM[t.id] || D.CONJ[t.id], s = S.stat[t.id];
      h += '<div class="box" style="margin:0"><div class="li" style="padding:0;border:0"><div><b>' + g.letter + '. ' + esc(L(g.fr, g.de)) + '</b><small>' +
        (D.GRAM[t.id] ? L('niveau ', 'Stufe ') + gLevel(t.id) + ' / 3 · ' + gMastered(t.id) + ' / ' + D.GRAM[t.id].items.length + ' ' + L('maîtrisés', 'sicher') + (s ? ' · ' : '') : '') +
        (s ? L('réussite : ', 'Erfolg: ') + pct(s[0], s[1]) + ' %' : D.GRAM[t.id] ? '' : L('Pas encore fait', 'Noch nicht geübt')) + '</small>' +
        '<span class="mbar"><i style="width:' + (D.GRAM[t.id] ? Math.round(100 * gMastered(t.id) / D.GRAM[t.id].items.length) : s ? pct(s[0], s[1]) : 0) + '%"></i></span></div>' +
        '<div class="btns"><button class="btn sm ghost" data-act="rappel" data-t="' + t.id + '">' + L('Rappel', 'Regel') + '</button><button class="btn sm" data-act="ggo" data-t="' + t.id + '">' + L('S’entraîner', 'Üben') + '</button></div></div>' +
        (openRappel[t.id] ? '<div class="rappel">' + RAPPEL[t.id][LANG === 'de' ? 1 : 0] + '</div>' : '') + '</div>';
    });
    app.innerHTML = h + '</div></div>';
  }
  function statsView() {
    window.scrollTo(0, 0);
    var k = today(), n7 = 0, d30 = 0;
    for (var i = 0; i < 30; i++) { var v = S.days[addDays(k, -i)] || 0; if (i < 7) n7 += v; if (v) d30++; }
    var h = '<div class="wrap"><button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>' + L('Mes progrès', 'Meine Fortschritte') + '</h2>' +
      '<div class="stats"><div><b>' + streak() + '</b><span>' + L('jours de suite', 'Tage in Folge') + '</span></div><div><b>' + n7 + '</b><span>' + L('réponses en 7 jours', 'Antworten in 7 Tagen') + '</span></div><div><b>' + d30 + '</b><span>' + L('jours actifs (30 j)', 'aktive Tage (30 T.)') + '</span></div></div>' +
      '<button class="btn ghost full" data-act="bilan">📨 ' + L('Envoyer mon bilan au prof', 'Meine Bilanz an die Lehrperson senden') + '</button>' +
      '<h3>' + L('Vocabulaire', 'Wortschatz') + '</h3><div class="list">' + D.VOCAB.map(function (p) {
        var nL = p.words.filter(learned).length;
        return '<div class="li"><div><b>' + esc(L(p.fr, p.de)) + '</b><small>' + esc(p.src) + '</small><span class="mbar"><i style="width:' + Math.round(100 * nL / p.words.length) + '%"></i></span></div><span>' + nL + ' / ' + p.words.length + '</span></div>';
      }).join('') + '</div><h3>' + L('Grammaire', 'Grammatik') + '</h3><div class="list">' + D.THEMES.map(function (t) {
        var s = S.stat[t.id], g = D.GRAM[t.id] || D.CONJ[t.id];
        return '<div class="li"><div><b>' + g.letter + '. ' + esc(L(g.fr, g.de)) + '</b></div>' + pill(s ? pct(s[0], s[1]) : null) + '</div>';
      }).join('') + '</div>';
    if (S.mist.length) h += '<h3>' + L('Mes dernières erreurs', 'Meine letzten Fehler') + '</h3><div class="errs" style="margin-top:0">' + S.mist.slice(0, 12).map(function (m) {
      return '<div class="er"><span>' + esc(m.q) + (m.a ? ' <s class="muted">' + esc(m.a) + '</s>' : '') + '</span><b>' + esc(m.r) + '</b></div>';
    }).join('') + '</div>';
    h += '<h3>' + L('Mes activités', 'Meine Aktivitäten') + '</h3>' + (S.acts.length ? '<div class="list">' + S.acts.slice(0, 30).map(function (a) {
      return '<div class="li"><div><b>' + esc(a.titre || a.type) + '</b><small>' + fmtDT(a.at) + (a.devoir ? ' · ' + L('devoirs', 'Hausaufgabe') : '') + '</small></div>' + (a.total ? pill(pct(a.score, a.total)) : '✓') + '</div>';
    }).join('') + '</div>' : '<p class="muted">' + L('Pas encore d’activité.', 'Noch keine Aktivität.') + '</p>');
    app.innerHTML = h + '</div>';
  }

  /* ---------- Premier lancement, profil, sauvegarde ---------- */
  function profileView(first) {
    app.innerHTML = '<div class="wrap" style="max-width:460px">' + (first ? '<h1 style="color:var(--rot);margin-top:10px">' + L('Français au quotidien', 'Französisch jeden Tag') + '</h1>' +
      '<p>' + L('Un peu de français chaque jour : vocabulaire, grammaire et devoirs. 5 à 10 minutes suffisent !', 'Jeden Tag ein bisschen Französisch: Wortschatz, Grammatik und Hausaufgaben. 5–10 Minuten reichen!') + '</p>' : '<button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>' + L('Mon nom et ma classe', 'Name und Klasse') + '</h2>') +
      '<form class="form" data-act="profile"><label>' + L('Prénom et nom', 'Vor- und Nachname') + '<input name="prenom" required autocomplete="name" value="' + esc(S.prenom) + '"></label>' +
      '<label>' + L('Classe', 'Klasse') + '<input name="classe" value="' + esc(S.classe || '') + '" placeholder="FrE"></label>' +
      '<p class="small muted" style="margin:0">' + L('Ton nom sert seulement pour les bilans que tu envoies à ton prof. Rien n’est envoyé sans toi.', 'Dein Name steht nur in den Bilanzen, die du deiner Lehrperson schickst. Nichts wird ohne dich gesendet.') + '</p>' +
      '<button class="btn full">' + (first ? L('Commencer', 'Starten') : L('Enregistrer', 'Speichern')) + '</button></form>' +
      (first ? '<p class="small" style="margin-top:14px"><button class="linkbtn" data-act="restore">' + L('J’ai une sauvegarde (autre appareil)', 'Ich habe eine Sicherung (anderes Gerät)') + '</button></p>' : '') + '</div>';
  }
  function backupView() {
    window.scrollTo(0, 0);
    var code = 'FQS-' + b64e(S);
    app.innerHTML = '<div class="wrap"><button class="linkbtn" data-act="home">← ' + L('Accueil', 'Start') + '</button><h2>' + L('Sauvegarde', 'Sicherung') + '</h2>' +
      '<p>' + L('Ta progression reste dans ce navigateur. Pour continuer sur un autre appareil : télécharge le fichier ici, puis ouvre-le là-bas avec « Charger une sauvegarde ».', 'Dein Fortschritt bleibt in diesem Browser. Für ein anderes Gerät: Datei hier herunterladen und dort mit „Sicherung laden“ öffnen.') + '</p>' +
      '<div class="btns"><button class="btn" data-act="dlbackup">' + L('Télécharger ma sauvegarde', 'Sicherung herunterladen') + '</button><button class="btn ghost" data-act="restore">' + L('Charger une sauvegarde', 'Sicherung laden') + '</button></div>' +
      '<input type="file" id="restoreFile" accept=".txt,.json,text/plain" hidden><span hidden>' + code.length + '</span></div>';
  }
  function restorePick() {
    var inp = document.getElementById('restoreFile');
    if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 'restoreFile'; inp.accept = '.txt,.json,text/plain'; inp.hidden = true; document.body.appendChild(inp); }
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      f.text().then(function (t) {
        try {
          var m = t.match(/FQS-([A-Za-z0-9_-]+)/); var o = b64d(m[1]);
          if (!confirm(L('Remplacer la progression de cet appareil par la sauvegarde de ', 'Fortschritt auf diesem Gerät durch die Sicherung ersetzen von ') + (o.prenom || '?') + ' ?')) return;
          S = Object.assign(JSON.parse(JSON.stringify(DEF)), o); saveNow(); toast('✓'); home();
        } catch (e) { alert(L('Ce fichier n’est pas une sauvegarde valable.', 'Diese Datei ist keine gültige Sicherung.')); }
      });
    };
    inp.click();
  }
  function importHWFromURL() {
    var m = location.search.match(/[?&]d=([A-Za-z0-9_-]+)/);
    if (!m) return;
    try {
      var h = b64d(m[1]);
      if (h && h.i && h.k) {
        var old = S.hw.filter(function (x) { return x.i === h.i; })[0];
        if (old) { old.t = h.t; old.e = h.e; old.k = h.k; old.nf = h.nf; old.nd = h.nd; }
        else { h.added = new Date().toISOString(); S.hw.unshift(h); S.hw = S.hw.slice(0, 30); toast(L('Devoirs ajoutés !', 'Hausaufgaben hinzugefügt!')); }
        if (h.c && !S.classe) S.classe = h.c;
        saveNow();
      }
    } catch (e) { toast(L('Lien de devoirs illisible.', 'Hausaufgaben-Link ungültig.')); }
    history.replaceState(null, '', location.pathname);
  }

  /* ---------- Page prof (sans serveur) ---------- */
  var PKEY = 'fq-prof-v1';
  var PS = null, P = { tab: 'new', edit: null, cls: '', bcls: '', stu: null, last: null };
  function pload() { try { PS = JSON.parse(localStorage.getItem(PKEY)); } catch (e) {} PS = Object.assign({ hw: [], bil: {} }, PS || {}); }
  function psave() { localStorage.setItem(PKEY, JSON.stringify(PS)); }
  function hwLink(w) { return siteURL() + '?d=' + b64e({ i: w.i, t: w.t, e: w.e, c: w.c || undefined, k: w.k, nf: w.nf, nd: w.nd }); }
  function fmtDateLang(k, lang) { var s = LANG; LANG = lang; var r = fmtDate(k, true); LANG = s; return r; }
  function teamsText(w, lang) {
    var de = lang === 'de';
    var s = (de ? '📚 Hausaufgaben' : '📚 Devoirs') + (w.e ? (de ? ' bis ' : ' pour le ') + fmtDateLang(w.e, lang) : '') + (w.t ? ' – ' + w.t : '') + '\n';
    w.k.forEach(function (t, i) { s += (i + 1) + '. ' + taskLabel(t, lang) + '\n'; });
    var note = de ? w.nd : w.nf; if (note) s += note + '\n';
    s += de ? 'Wenn du fertig bist: auf „Hausaufgaben abgeben“ klicken.\n➡ Link: ' : 'À la fin : clique sur « Rendre mes devoirs ».\n➡ Lien : ';
    return s + hwLink(w);
  }
  var CATALOG = function () {
    var c = [{ t: 'jour', n: 3 }];
    D.VOCAB.forEach(function (p) { c.push({ t: 'vocab', ref: p.id }); });
    D.THEMES.forEach(function (t) { c.push({ t: t.kind, ref: t.id, n: 10 }); });
    c.push({ t: 'libre', fr: '', de: '' });
    return c;
  };
  function catLabel(t) {
    if (t.t === 'jour') return L('Entraînement du jour (x jours)', 'Training des Tages (x Tage)');
    if (t.t === 'libre') return L('Autre consigne (texte libre FR / DE)', 'Andere Aufgabe (freier Text FR / DE)');
    return taskLabel(t).replace(/ \(10 (questions|Fragen)\)$/, '');
  }
  function profView() {
    var h = '<div class="wrap wide"><h2 style="margin-top:0">' + L('Page prof', 'Lehrpersonenseite') + '</h2>' +
      '<div class="tabs"><button data-act="ptab" data-t="new" aria-pressed="' + (P.tab === 'new') + '">' + L('Créer des devoirs', 'Hausaufgaben erstellen') + '</button>' +
      '<button data-act="ptab" data-t="list" aria-pressed="' + (P.tab === 'list') + '">' + L('Mes devoirs', 'Meine Hausaufgaben') + ' (' + PS.hw.length + ')</button>' +
      '<button data-act="ptab" data-t="bil" aria-pressed="' + (P.tab === 'bil') + '">' + L('Bilans reçus', 'Erhaltene Bilanzen') + ' (' + Object.keys(PS.bil).length + ')</button></div>';
    if (P.tab === 'new') h += editHTML(); else if (P.tab === 'list') h += listHTML(); else h += P.stu ? bilDetailHTML() : bilHTML();
    app.innerHTML = h + '<p class="small muted" style="margin-top:24px">' + L('Tout reste dans ce navigateur (aucun serveur). Lien élèves : ', 'Alles bleibt in diesem Browser (kein Server). Link für Schüler/innen: ') + '<a href="' + esc(siteURL()) + '">' + esc(siteURL()) + '</a> · v' + VERSION + '</p></div>';
  }
  function hwCard(w) {
    return '<div class="box"><div class="hw-h"><b>' + esc(w.t || L('Devoirs', 'Hausaufgaben')) + (w.c ? ' · ' + esc(w.c) : '') + '</b>' + (w.e ? '<span class="due">' + fmtDate(w.e, true) + '</span>' : '') + '</div>' +
      '<div class="grid2" style="margin-top:10px"><div><p class="small muted" style="margin:0">Teams · FR</p><div class="teams">' + esc(teamsText(w, 'fr')) + '</div></div>' +
      '<div><p class="small muted" style="margin:0">Teams · DE</p><div class="teams">' + esc(teamsText(w, 'de')) + '</div></div></div>' +
      '<div class="btns" style="margin-top:10px"><button class="btn sm" data-act="tcopy" data-id="' + w.i + '" data-l="both">' + L('Copier FR + DE pour Teams', 'FR + DE für Teams kopieren') + '</button>' +
      '<button class="btn sm ghost" data-act="tcopy" data-id="' + w.i + '" data-l="fr">' + L('Copier FR', 'FR kopieren') + '</button><button class="btn sm ghost" data-act="tcopy" data-id="' + w.i + '" data-l="de">' + L('Copier DE', 'DE kopieren') + '</button>' +
      '<button class="btn sm ghost" data-act="tcopy" data-id="' + w.i + '" data-l="link">' + L('Copier le lien seul', 'Nur Link kopieren') + '</button>' +
      '<a class="btn sm ghost" href="' + esc(hwLink(w)) + '" target="_blank" rel="noopener">' + L('Tester', 'Testen') + '</a>' +
      '<button class="btn sm ghost" data-act="hwedit" data-id="' + w.i + '">' + L('Modifier', 'Bearbeiten') + '</button><button class="btn sm ghost" data-act="hwdel" data-id="' + w.i + '">' + L('Supprimer', 'Löschen') + '</button></div></div>';
  }
  function editHTML() {
    if (!P.edit) P.edit = { i: null, c: P.cls || '', t: '', e: addDays(today(), 7), k: [], nf: '', nd: '' };
    var w = P.edit, cat = CATALOG(), h = '';
    if (P.last) { var lw = PS.hw.filter(function (x) { return x.i === P.last; })[0]; if (lw) h += '<div class="msg ok" style="margin-bottom:14px">' + L('Devoirs enregistrés. Copie le texte dans Teams :', 'Hausaufgaben gespeichert. Kopiere den Text in Teams:') + '</div>' + hwCard(lw); }
    h += '<div class="box"><h3 style="margin-top:0">' + (w.i ? L('Modifier les devoirs', 'Hausaufgaben bearbeiten') : L('Nouveaux devoirs', 'Neue Hausaufgaben')) + '</h3><div class="form">' +
      '<div class="grid2"><label>' + L('Pour le', 'Bis') + '<input type="date" data-f="e" value="' + esc(w.e || '') + '"></label>' +
      '<label>' + L('Classe', 'Klasse') + '<input data-f="c" value="' + esc(w.c || '') + '" placeholder="FrE"></label></div>' +
      '<label>' + L('Titre (facultatif)', 'Titel (optional)') + '<input data-f="t" value="' + esc(w.t || '') + '" placeholder="' + L('ex. Révisions de Noël', 'z. B. Weihnachtsrepetition') + '"></label>' +
      '<div><b>' + L('Tâches', 'Aufgaben') + '</b>';
    w.k.forEach(function (t, i) {
      h += '<div class="trow"><span>' + (i + 1) + '. ' + esc(t.t === 'libre' ? L('Autre consigne', 'Andere Aufgabe') : taskLabel(t)) + '</span>' +
        (t.t === 'gram' || t.t === 'conj' ? '<select class="field" data-tn="' + i + '">' + [5, 10, 15, 20].map(function (n) { return '<option' + (n === t.n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>'
          : t.t === 'jour' ? '<select class="field" data-tn="' + i + '">' + [1, 2, 3, 4, 5, 6, 7, 10, 14].map(function (n) { return '<option' + (n === t.n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' : '<span></span>') +
        '<button class="iconbtn" data-act="tdel" data-i="' + i + '" aria-label="' + L('Retirer', 'Entfernen') + '">✕</button></div>';
      if (t.t === 'libre') h += '<div class="grid2" style="margin-bottom:10px"><label>FR<textarea data-tf="' + i + '" data-l="fr" placeholder="' + L('ex. Écrire 60–80 mots sur tes vacances', 'z. B. 60–80 Wörter über deine Ferien schreiben') + '">' + esc(t.fr) + '</textarea></label><label>DE<textarea data-tf="' + i + '" data-l="de">' + esc(t.de) + '</textarea></label></div>';
    });
    h += '<select class="field" data-act="tadd" style="margin-top:6px"><option value="">+ ' + L('Ajouter une tâche…', 'Aufgabe hinzufügen…') + '</option>' +
      cat.map(function (t, i) { return '<option value="' + i + '">' + esc(catLabel(t)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="grid2"><label>' + L('Remarque en français (facultatif)', 'Bemerkung auf Französisch (optional)') + '<textarea data-f="nf">' + esc(w.nf || '') + '</textarea></label>' +
      '<label>' + L('Remarque en allemand (facultatif)', 'Bemerkung auf Deutsch (optional)') + '<textarea data-f="nd">' + esc(w.nd || '') + '</textarea></label></div>' +
      '<div class="btns"><button class="btn" data-act="hwsave">' + L('Créer le lien et le texte pour Teams', 'Link und Teams-Text erstellen') + '</button>' + (w.i ? '<button class="btn ghost" data-act="hwcancel">' + L('Annuler', 'Abbrechen') + '</button>' : '') + '</div></div></div>';
    return h;
  }
  function listHTML() {
    if (!PS.hw.length) return '<p class="muted">' + L('Pas encore de devoirs.', 'Noch keine Hausaufgaben.') + '</p>';
    return PS.hw.map(hwCard).join('');
  }
  function bilHTML() {
    var keys = Object.keys(PS.bil), classes = {};
    keys.forEach(function (k) { classes[PS.bil[k].c || ''] = 1; });
    var h = '<div class="box"><p style="margin-top:0">' + L('Copie ici un ou plusieurs mails reçus (même tout le texte) : l’app trouve les codes et remplit le tableau.', 'Füge hier eine oder mehrere erhaltene Mails ein (gern der ganze Text): Die App findet die Codes und füllt die Tabelle.') + '</p>' +
      '<textarea class="field" id="bilIn" placeholder="FQ1-…"></textarea><div class="btns" style="margin-top:8px"><button class="btn sm" data-act="bilAdd">' + L('Ajouter au tableau', 'Zur Tabelle hinzufügen') + '</button></div></div>';
    if (!keys.length) return h;
    var cl = Object.keys(classes).sort();
    if (cl.length > 1) h += '<div class="btns" style="margin-bottom:10px"><select class="field" style="width:auto" data-act="bcls"><option value="">' + L('Toutes les classes', 'Alle Klassen') + '</option>' + cl.map(function (c) { return '<option' + (c === P.bcls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>';
    var hws = PS.hw.filter(function (w) { return !P.bcls || !w.c || w.c === P.bcls; }).slice(0, 4);
    h += '<div class="tbl-wrap"><table class="pt"><tr><th>' + L('Élève', 'Name') + '</th><th>' + L('Classe', 'Klasse') + '</th><th>' + L('Bilan du', 'Bilanz vom') + '</th><th>' + L('Série', 'Serie') + '</th><th>' + L('Jours actifs (14 j)', 'Aktive Tage (14 T.)') + '</th><th>' + L('Réponses (14 j)', 'Antworten (14 T.)') + '</th>' +
      hws.map(function (w) { return '<th title="' + esc(w.t || '') + '">' + esc((w.t || L('Devoirs', 'HA')).slice(0, 18)) + (w.e ? ' ' + fmtDate(w.e).slice(0, 5) : '') + '</th>'; }).join('') + '</tr>';
    keys.sort(function (a, b) { return a.localeCompare(b, 'fr'); }).forEach(function (k) {
      var b = PS.bil[k]; if (P.bcls && (b.c || '') !== P.bcls) return;
      var d14 = b.d.slice(-14), n = d14.reduce(function (a, x) { return a + x; }, 0);
      h += '<tr class="click" data-act="bstu" data-k="' + esc(k) + '"><td><b>' + esc(b.p) + '</b></td><td>' + esc(b.c || '') + '</td><td>' + fmtDT(b.t) + '</td><td>' + b.s + '</td><td>' + d14.filter(Boolean).length + '</td><td>' + n + '</td>' +
        hws.map(function (w) {
          var x = (b.hw || {})[w.i];
          if (!x) return '<td><span class="pill p-none">–</span></td>';
          var nd = x.k.filter(function (r) { return r[0]; }).length, sc = x.k.filter(function (r) { return r[1] != null; }).map(function (r) { return r[1]; });
          var avg = sc.length ? Math.round(sc.reduce(function (a, y) { return a + y; }, 0) / sc.length) : null;
          return '<td><span class="pill ' + (nd === x.k.length ? 'p-ok' : nd ? 'p-mid' : 'p-no') + '">' + nd + '/' + x.k.length + '</span>' + (avg != null ? ' ' + avg + ' %' : '') + '</td>';
        }).join('') + '</tr>';
    });
    return h + '</table></div><p class="small muted">' + L('Clique sur un élève pour le détail. Le tableau reste dans ce navigateur.', 'Klicke auf einen Namen für Details. Die Tabelle bleibt in diesem Browser.') + '</p>';
  }
  function bilDetailHTML() {
    var b = PS.bil[P.stu];
    var h = '<button class="linkbtn" data-act="bback">← ' + L('Tous les bilans', 'Alle Bilanzen') + '</button><h2>' + esc(b.p) + (b.c ? ' · ' + esc(b.c) : '') + '</h2>' +
      '<p class="muted">' + L('Dernier bilan : ', 'Letzte Bilanz: ') + fmtDT(b.t) + ' · ' + L('série : ', 'Serie: ') + b.s + '</p><h3>' + L('Réponses par jour (14 derniers jours)', 'Antworten pro Tag (letzte 14 Tage)') + '</h3>' +
      '<div style="display:flex;gap:3px;align-items:flex-end;height:70px">' + b.d.map(function (x) { var m = Math.max.apply(null, b.d.concat([1])); return '<span title="' + x + '" style="flex:1;background:' + (x ? 'var(--rot)' : 'var(--g1)') + ';height:' + Math.max(4, Math.round(66 * x / m)) + 'px;border-radius:3px"></span>'; }).join('') + '</div>' +
      '<h3>' + L('Devoirs', 'Hausaufgaben') + '</h3>';
    var ids = Object.keys(b.hw || {});
    h += ids.length ? '<div class="list">' + ids.map(function (id) {
      var x = b.hw[id], w = PS.hw.filter(function (y) { return y.i === id; })[0];
      return '<div class="li"><div><b>' + esc(x.t || L('Devoirs', 'Hausaufgaben')) + '</b><small>' + (x.e ? fmtDate(x.e) : '') + '</small>' + x.k.map(function (r, j) {
        return '<small style="display:block">' + (r[0] ? '✅ ' : '⬜ ') + esc(w ? taskLabel(w.k[j]) : L('Tâche ', 'Aufgabe ') + (j + 1)) + (r[1] != null ? ' · ' + r[1] + ' %' : r[2] != null ? ' · ' + r[2] + ' ' + L('jours', 'Tage') : '') + '</small>';
      }).join('') + '</div></div>';
    }).join('') + '</div>' : '<p class="muted">–</p>';
    return h + '<p class="small muted">' + L('Le détail des erreurs se trouve dans le mail de l’élève.', 'Die Fehler im Detail stehen in der Mail der Person.') + '</p><button class="btn sm ghost" data-act="bdel">' + L('Retirer cet élève du tableau', 'Aus der Tabelle entfernen') + '</button>';
  }
  function addBilans(txt) {
    var re = /FQ1-([A-Za-z0-9_-]+)/g, m, n = 0, bad = 0;
    txt = txt.replace(/\s*\n\s*/g, '\n').replace(/(FQ1-[A-Za-z0-9_-]*)\n([A-Za-z0-9_-]+)/g, '$1$2');   // codes coupés par le mail
    while ((m = re.exec(txt))) {
      try {
        var b = b64d(m[1]), k = (b.p + '|' + (b.c || '')).toLowerCase();
        var old = PS.bil[k], hw = old ? old.hw || {} : {};
        (b.h || []).forEach(function (x) { if (!hw[x.i] || !old || old.t <= b.t) hw[x.i] = x; });
        if (!old || old.t <= b.t) PS.bil[k] = { p: b.p, c: b.c, t: b.t, s: b.s, d: b.d, hw: hw };
        else old.hw = hw;
        n++;
      } catch (e) { bad++; }
    }
    psave();
    toast(n + ' ' + L('bilan(s) ajouté(s)', 'Bilanz(en) hinzugefügt') + (bad ? ', ' + bad + ' ' + L('illisible(s)', 'ungültig') : ''));
  }

  /* ---------- Événements ---------- */
  function readEdit() {
    if (!P.edit) return;
    app.querySelectorAll('[data-f]').forEach(function (el) { P.edit[el.dataset.f] = el.value; });
    app.querySelectorAll('[data-tn]').forEach(function (el) { P.edit.k[+el.dataset.tn].n = +el.value; });
    app.querySelectorAll('[data-tf]').forEach(function (el) { P.edit.k[+el.dataset.tf][el.dataset.l] = el.value; });
  }
  function findHW(id) { return S.hw.filter(function (x) { return x.i === id; })[0]; }
  var nav = {
    home: home, vocab: vocabView, gram: gramView, stats: statsView, backup: backupView,
    profile: function () { profileView(false); },
    daily: function () { startSession({ title: L('Entraînement du jour', 'Training des Tages'), type: 'jour', ref: 'jour', qs: dailyQs() }); },
    vgo: function (el) { var p = packOf(el.dataset.p); startSession({ title: L('Vocabulaire', 'Wortschatz') + ' « ' + L(p.fr, p.de) + ' »', type: 'vocab', ref: p.id, qs: packQs(p.id), back: vocabView }); },
    vlist: function (el) { vlistView(el.dataset.p); },
    ggo: function (el) { var id = el.dataset.t; startSession({ title: themeName(id), type: D.GRAM[id] ? 'gram' : 'conj', ref: id, qs: themeQs(id, 10), back: gramView }); },
    rappel: function (el) { openRappel[el.dataset.t] = !openRappel[el.dataset.t]; gramView(); },
    say: function (el) { say(el.dataset.t); },
    next: function () { R.i++; R.state = 'ask'; renderQ(); },
    quit: function () { if (!R.n || confirm(L('Arrêter la série ? Tes réponses sont déjà comptées.', 'Serie beenden? Deine Antworten sind schon gezählt.'))) { var b = R.back; R = null; b(); } },
    back: function () { var b = R.back; R = null; b(); },
    redo: function () { var e = R.errs.map(function (q) { var c = Object.assign({}, q); delete c.retry; if (c.o) c.o = shuffle(c.o); return c; }); startSession({ title: R.title + ' – ' + L('erreurs', 'Fehler'), type: R.type, ref: R.ref, qs: e, back: R.back, noLog: true }); },
    opt: function (el) {
      if (R.state !== 'ask') return;
      var q = R.queue[R.i], o = q.o[+el.dataset.i];
      app.querySelectorAll('.opts button').forEach(function (b, i) { b.disabled = true; if (q.o[i].ok) b.classList.add('ok'); });
      if (!o.ok) el.classList.add('no');
      grade(o.ok ? 'ok' : 'no', o.t);
    },
    key: function (el) { var i = document.getElementById('ans'); if (!i || i.readOnly) return; var s = i.selectionStart == null ? i.value.length : i.selectionStart; i.value = i.value.slice(0, s) + el.dataset.k + i.value.slice(i.selectionEnd == null ? s : i.selectionEnd); i.focus(); i.selectionStart = i.selectionEnd = s + 1; },
    override: function () {
      var q = R.queue[R.i]; R.ok++; R.errs.pop(); S.mist.shift();
      var s = S.stat[q.ref]; if (s) s[0]++;
      if (q.w) { var c = S.srs[cid(q.w)]; c[0] = 1; c[1] = addDays(today(), 1); }
      if (q.gid) { S.gsrs[q.gid] = [1, addDays(today(), 1)]; }
      R.queue.pop();
      save(); toast(L('D’accord, compté juste.', 'Okay, als richtig gezählt.'));
      var b = app.querySelector('[data-act="override"]'); if (b) b.remove();
    },
    hwgo: function (el) {
      var h = findHW(el.dataset.h), i = +el.dataset.i, t = h.k[i];
      var qs = t.t === 'vocab' ? vocabQs(shuffle(packOf(t.ref).words)) : themeQs(t.ref, t.n || 10);
      startSession({ title: taskLabel(t), type: t.t, ref: t.ref, qs: qs, devoir: h.i, tache: i });
    },
    hwfree: function (el) { var h = findHW(el.dataset.h), i = +el.dataset.i; logAct({ type: 'libre', ref: 'libre', titre: taskLabel(h.k[i]).slice(0, 80), score: null, total: null, devoir: h.i, tache: i }); home(); },
    rendre: function (el) {
      var h = findHW(el.dataset.h);
      if (!hwDone(h) && !confirm(L('Tout n’est pas encore fait. Rendre quand même ?', 'Noch nicht alles erledigt. Trotzdem abgeben?'))) return;
      sendBilan(h);
    },
    bilan: function () { sendBilan(null); },
    copybilan: function () { copy((nav._bilanSubj ? nav._bilanSubj + '\n\n' : '') + (nav._bilan || '')); },
    dlbilan: function () {
      var blob = new Blob([nav._bilanSubj + '\n\n' + nav._bilan], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nav._bilanFile; document.body.appendChild(a); a.click(); a.remove();
    },
    copymail: function () { copy(CFG.mail || ''); },
    dlbackup: function () {
      var blob = new Blob(['Français au quotidien – sauvegarde de ' + S.prenom + ' (' + today() + ')\n\nFQS-' + b64e(S) + '\n'], { type: 'text/plain' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'francais-au-quotidien-' + (S.prenom || 'eleve').replace(/\s+/g, '-') + '-' + today() + '.txt'; a.click();
    },
    restore: restorePick,
    lang: function (el) { LANG = el.dataset.l; localStorage.setItem('fq-lang', LANG); renderTop(); rerender(); },
    // prof
    ptab: function (el) { readEdit(); P.tab = el.dataset.t; P.stu = null; profView(); },
    tadd: function (el) { if (el.value === '') return; readEdit(); P.edit.k.push(JSON.parse(JSON.stringify(CATALOG()[+el.value]))); P.last = null; profView(); },
    tdel: function (el) { readEdit(); P.edit.k.splice(+el.dataset.i, 1); profView(); },
    hwsave: function () {
      readEdit();
      var w = P.edit;
      if (!w.k.length) { alert(L('Ajoute au moins une tâche.', 'Füge mindestens eine Aufgabe hinzu.')); return; }
      if (!w.i) { w.i = rid(); w.created = new Date().toISOString(); PS.hw.unshift(w); }
      else PS.hw = PS.hw.map(function (x) { return x.i === w.i ? w : x; });
      P.cls = w.c || P.cls; psave(); P.last = w.i; P.edit = null; P.tab = 'new'; profView(); window.scrollTo(0, 0);
    },
    hwcancel: function () { P.edit = null; profView(); },
    hwedit: function (el) { P.edit = JSON.parse(JSON.stringify(PS.hw.filter(function (x) { return x.i === el.dataset.id; })[0])); P.tab = 'new'; P.last = null; profView(); window.scrollTo(0, 0); },
    hwdel: function (el) { if (!confirm(L('Supprimer ces devoirs de ta liste ? (Les élèves qui les ont déjà les gardent.)', 'Diese Hausaufgaben aus deiner Liste löschen? (Schüler/innen behalten sie.)'))) return; PS.hw = PS.hw.filter(function (x) { return x.i !== el.dataset.id; }); if (P.last === el.dataset.id) P.last = null; psave(); profView(); },
    tcopy: function (el) {
      var w = PS.hw.filter(function (x) { return x.i === el.dataset.id; })[0], l = el.dataset.l;
      copy(l === 'link' ? hwLink(w) : l === 'both' ? teamsText(w, 'fr') + '\n\n' + teamsText(w, 'de') : teamsText(w, l));
    },
    bilAdd: function () { addBilans(document.getElementById('bilIn').value); profView(); },
    bstu: function (el) { P.stu = el.dataset.k; profView(); },
    bback: function () { P.stu = null; profView(); },
    bdel: function () { if (!confirm(L('Retirer cet élève du tableau ?', 'Aus der Tabelle entfernen?'))) return; delete PS.bil[P.stu]; P.stu = null; psave(); profView(); }
  };
  function rerender() {
    if (PROF) return profView();
    if (!S.prenom) return profileView(true);
    if (R && !R.finished) return renderQ();
    home();
  }

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'FORM' || el.tagName === 'SELECT') return;
    var f = nav[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
  });
  document.querySelector('.top').addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var f = nav[el.dataset.act]; if (f) f(el);
  });
  app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.act === 'goal') { S.goal = +el.value; save(); home(); }
    else if (el.dataset.act === 'tadd') nav.tadd(el);
    else if (el.dataset.act === 'bcls') { P.bcls = el.value; profView(); }
  });
  app.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, act = f.dataset.act;
    if (act === 'answer') {
      if (R.state !== 'ask') { nav.next(); return; }
      var q = R.queue[R.i], inp = document.getElementById('ans'), v = inp.value;
      if (!v.trim()) return;
      inp.readOnly = true;
      var res = q.k === 'conj' ? ({ ok: 'ok', accent: 'acc', faux: 'no' })[C.check(v, q.a, q.subj)] : checkText(v, q.a);
      grade(res, v);
    } else if (act === 'profile') {
      S.prenom = f.elements.prenom.value.trim(); S.classe = f.elements.classe.value.trim(); saveNow(); home();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && R && R.state === 'shown' && (!document.activeElement || document.activeElement.tagName !== 'BUTTON')) { e.preventDefault(); nav.next(); }
  });

  function renderTop() {
    document.querySelector('.top .tools').innerHTML = '<span class="lang" role="group" aria-label="Langue / Sprache"><button data-act="lang" data-l="fr" aria-pressed="' + (LANG === 'fr') + '">FR</button><button data-act="lang" data-l="de" aria-pressed="' + (LANG === 'de') + '">DE</button></span>';
    document.querySelector('.top .ttl').innerHTML = (PROF ? L('Français au quotidien · prof', 'Französisch jeden Tag · Lehrperson') : L('Français au quotidien', 'Französisch jeden Tag')) + '<small>' + L('Un peu chaque jour', 'Jeden Tag ein bisschen') + '</small>';
    document.documentElement.lang = LANG;
  }

  /* ---------- Démarrage ---------- */
  load();
  if (PROF) pload(); else importHWFromURL();
  renderTop();
  rerender();
})();
