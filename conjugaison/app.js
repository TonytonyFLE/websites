/* Didac – Entraîneur de conjugaison : interface (accueil, 2 modes, résultats, espace prof). */
(function () {
  'use strict';
  var C = window.Conj;
  var VERSION = '1.1';
  var KEY = 'didac-conjugaison-v1';

  /* ---------- Listes Didac proposées au départ ---------- */
  var DEFAULTS = [
    { name: 'Les verbes essentiels', level: 'A1', tenses: ['pres'], verbs: 'être avoir aller faire pouvoir vouloir devoir savoir venir prendre dire voir mettre parler finir' },
    { name: 'Verbes en -er', level: 'A1', tenses: ['pres'], verbs: 'parler aimer habiter travailler regarder écouter jouer chercher trouver donner manger commencer' },
    { name: 'Verbes pronominaux', level: 'A1', tenses: ['pres'], verbs: 'se lever|se laver|s\'habiller|se coucher|se réveiller|s\'appeler|se promener|se dépêcher' },
    { name: 'Impératif', level: 'A1', tenses: ['imp'], verbs: 'écouter regarder venir aller faire prendre finir être avoir|se lever|s\'asseoir' },
    { name: 'Futur proche et passé récent', level: 'A1', tenses: ['fproche', 'precent'], verbs: 'aller faire manger partir venir prendre finir|se lever' },
    { name: 'Passé composé avec avoir', level: 'A2', tenses: ['pc'], verbs: 'avoir être faire prendre mettre dire voir boire lire écrire pouvoir vouloir devoir manger finir' },
    { name: 'Passé composé avec être', level: 'A2', tenses: ['pc'], verbs: 'aller venir arriver partir sortir entrer rester tomber naître mourir monter descendre retourner devenir revenir' },
    { name: 'Imparfait et passé composé', level: 'A2', tenses: ['impf', 'pc'], verbs: 'être avoir faire aller voir prendre manger finir' },
    { name: 'Futur simple : les irréguliers', level: 'A2', tenses: ['fut'], verbs: 'être avoir aller faire venir voir pouvoir vouloir savoir devoir envoyer recevoir' },
    { name: 'Conditionnel présent', level: 'B1', tenses: ['cond'], verbs: 'être avoir aller faire pouvoir vouloir devoir aimer préférer venir' },
    { name: 'Subjonctif présent', level: 'B1', tenses: ['subj'], verbs: 'être avoir aller faire pouvoir vouloir savoir venir prendre partir finir parler' }
  ].map(function (l, i) {
    var v = []; l.verbs.split('|').forEach(function (chunk, j) { if (/^s(e |')/.test(chunk)) v.push(chunk); else v = v.concat(chunk.split(' ').filter(Boolean)); });
    return { id: 'didac-' + (i + 1), name: l.name, level: l.level, desc: '', verbs: v, tenses: l.tenses };
  });

  /* ---------- Textes FR / DE ---------- */
  var T = {
    fr: {
      appTitle: 'Entraîneur de conjugaison', profBtn: 'Espace prof', home: 'Accueil',
      heroTitle: 'Conjugue, vérifie, progresse !',
      heroText: 'Choisis une liste de verbes et lance-toi. Tu vois tout de suite si c’est juste.',
      step1: 'Choisis une liste', step2: 'Choisis un mode', step3: 'C’est parti !',
      lists: 'Les listes de verbes', noLists: 'Aucune liste pour l’instant. Ton prof peut en créer dans l’espace prof.',
      verbs: 'verbes', modeTable: 'Tableau', modeRandom: 'Au hasard', adapt: 'Adapter les temps…',
      modeTableHelp: 'Un verbe, un temps : tu remplis les 6 personnes.', modeRandomHelp: 'Une forme à la fois, verbes, temps et personnes mélangés.',
      ownTitle: 'Ma sélection', ownText: 'Tape les verbes de ton choix et choisis les temps.',
      ownVerbs: 'Verbes (un par ligne ou séparés par des virgules)', tenses: 'Temps', mode: 'Mode', start: 'C’est parti !',
      nq: 'Nombre de questions (mode « au hasard »)', accents: 'Accents', accStrict: 'Comptés', accTol: 'Tolérés',
      accHelp: '« Tolérés » : une faute d’accent compte comme juste, avec un rappel.',
      chooseTense: 'Choisis au moins un temps.', chooseVerb: 'Ajoute au moins un verbe connu.',
      quit: 'Quitter', check: 'Vérifier', next: 'Suivant', finish: 'Voir le résultat',
      enterHint: 'Touche Entrée pour vérifier, puis pour continuer.', tableHint: 'Entrée : ligne suivante. Sur la dernière ligne, Entrée vérifie.',
      correct: 'Juste !', wrong: 'Pas tout à fait.', accent: 'Presque ! Attention aux accents.', accentOk: 'Juste ! Attention aux accents :',
      solution: 'Réponse :', streak: 'Série', again: 'On le revoit plus tard.',
      resultTitle: 'Bravo, tu as terminé !', resultText: 'formes justes sur', resultErrors: 'À revoir', resultNone: 'Aucune erreur : excellent !',
      redoErrors: 'Refaire mes erreurs', restart: 'Recommencer', backLists: 'Retour aux listes', seeConj: 'Voir la conjugaison',
      colVerb: 'Verbe', colTense: 'Temps', colYour: 'Ta réponse', colRight: 'Correct',
      msg100: 'Parfait, une longueur d’avance !', msg80: 'Très bien, continue comme ça !', msg50: 'Bon travail, refais tes erreurs pour progresser.', msg0: 'Courage ! Refais tes erreurs, ça va venir.',
      profTitle: 'Espace prof : gérer les listes', profIntro: 'Les listes sont enregistrées dans ce navigateur, sans serveur. Pour les donner aux élèves, envoie-leur un lien (par Teams, par exemple) : en l’ouvrant, ils reçoivent les listes en un clic.',
      newList: '+ Nouvelle liste', import: 'Importer un fichier', exportAll: 'Exporter mes listes (fichier)', restore: 'Rétablir les listes Didac',
      edit: 'Modifier', dup: 'Dupliquer', del: 'Supprimer', up: 'Monter', down: 'Descendre',
      shareSel: 'Lien pour les élèves', shareHelp: 'Coche les listes à partager, puis crée le lien.', copy: 'Copier', copied: 'Copié !',
      shareNone: 'Coche au moins une liste.', lookup: 'Vérifier un verbe', lookupHelp: 'Tape un verbe pour voir toute sa conjugaison (pour contrôler avant de créer une liste).',
      editTitle: 'Liste de verbes', fName: 'Nom de la liste', fLevel: 'Niveau', fDesc: 'Consigne pour les élèves (facultatif)', fVerbs: 'Verbes (un par ligne, ou séparés par des virgules ; pronominaux : « se lever », « s’habiller »)',
      fTenses: 'Temps proposés', save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer',
      vOk: 'connu', vWarn: 'à vérifier', vBad: 'inconnu, ignoré',
      vLegend: 'Clique sur un verbe pour voir sa conjugaison. « À vérifier » : verbe en -ir conjugué comme « finir » ; contrôle le tableau.',
      confirmDel: 'Supprimer la liste', yes: 'Oui, supprimer', no: 'Non',
      imported: 'liste(s) ajoutée(s).', importErr: 'Ce fichier ne contient pas de listes valides.', received: 'liste(s) de ton prof ajoutée(s) !', ok: 'OK',
      restored: 'Listes Didac rétablies.', saved: 'Liste enregistrée.', unknownVerb: 'Verbe inconnu. L’entraîneur connaît les verbes en -er, les verbes comme « finir » et environ 200 verbes irréguliers.',
      dataTitle: 'D’où viennent les conjugaisons ?', dataText: 'Tout est intégré dans la page : les règles des verbes en -er et -ir, et les tableaux des verbes irréguliers. Pas de connexion à un site extérieur, pas de compte, aucune donnée d’élève envoyée.',
      persons3: 'il / elle', impNote: '(sans pronom)', noForm: 'Ce verbe n’a pas cette forme.'
    },
    de: {
      appTitle: 'Konjugationstrainer', profBtn: 'Lehrpersonen', home: 'Start',
      heroTitle: 'Konjugieren, prüfen, besser werden!',
      heroText: 'Wähle eine Verbliste und leg los. Du siehst sofort, ob es stimmt.',
      step1: 'Liste wählen', step2: 'Modus wählen', step3: 'Los geht’s!',
      lists: 'Verblisten', noLists: 'Noch keine Listen. Deine Lehrperson kann im Bereich «Lehrpersonen» welche erstellen.',
      verbs: 'Verben', modeTable: 'Tabelle', modeRandom: 'Zufällig', adapt: 'Zeiten anpassen…',
      modeTableHelp: 'Ein Verb, eine Zeit: Du füllst alle 6 Personen aus.', modeRandomHelp: 'Eine Form nach der anderen, Verben, Zeiten und Personen gemischt.',
      ownTitle: 'Meine Auswahl', ownText: 'Gib deine Verben ein und wähle die Zeiten.',
      ownVerbs: 'Verben (eines pro Zeile oder mit Kommas getrennt)', tenses: 'Zeiten', mode: 'Modus', start: 'Los geht’s!',
      nq: 'Anzahl Fragen (Modus «Zufällig»)', accents: 'Akzente', accStrict: 'Zählen', accTol: 'Toleriert',
      accHelp: '«Toleriert»: Ein Akzentfehler zählt als richtig, mit Hinweis.',
      chooseTense: 'Wähle mindestens eine Zeit.', chooseVerb: 'Gib mindestens ein bekanntes Verb ein.',
      quit: 'Beenden', check: 'Prüfen', next: 'Weiter', finish: 'Zum Resultat',
      enterHint: 'Enter zum Prüfen, dann Enter zum Weitermachen.', tableHint: 'Enter: nächste Zeile. In der letzten Zeile prüft Enter.',
      correct: 'Richtig!', wrong: 'Nicht ganz.', accent: 'Fast! Achte auf die Akzente.', accentOk: 'Richtig! Achte auf die Akzente:',
      solution: 'Lösung:', streak: 'Serie', again: 'Kommt später nochmals.',
      resultTitle: 'Bravo, geschafft!', resultText: 'richtige Formen von', resultErrors: 'Nochmals üben', resultNone: 'Kein Fehler: ausgezeichnet!',
      redoErrors: 'Fehler wiederholen', restart: 'Nochmals', backLists: 'Zurück zu den Listen', seeConj: 'Konjugation ansehen',
      colVerb: 'Verb', colTense: 'Zeit', colYour: 'Deine Antwort', colRight: 'Richtig',
      msg100: 'Perfekt, du hast einen Vorsprung!', msg80: 'Sehr gut, weiter so!', msg50: 'Gute Arbeit! Wiederhole deine Fehler.', msg0: 'Nur Mut! Wiederhole deine Fehler, das kommt.',
      profTitle: 'Lehrpersonen: Listen verwalten', profIntro: 'Die Listen werden in diesem Browser gespeichert, ohne Server. Für die Lernenden: Link schicken (z. B. per Teams). Beim Öffnen erhalten sie die Listen mit einem Klick.',
      newList: '+ Neue Liste', import: 'Datei importieren', exportAll: 'Meine Listen exportieren (Datei)', restore: 'Didac-Listen wiederherstellen',
      edit: 'Bearbeiten', dup: 'Duplizieren', del: 'Löschen', up: 'Nach oben', down: 'Nach unten',
      shareSel: 'Link für Lernende', shareHelp: 'Listen ankreuzen, dann Link erstellen.', copy: 'Kopieren', copied: 'Kopiert!',
      shareNone: 'Kreuze mindestens eine Liste an.', lookup: 'Verb prüfen', lookupHelp: 'Verb eingeben und die ganze Konjugation ansehen (zur Kontrolle vor dem Erstellen einer Liste).',
      editTitle: 'Verbliste', fName: 'Name der Liste', fLevel: 'Niveau', fDesc: 'Auftrag für die Lernenden (optional)', fVerbs: 'Verben (eines pro Zeile oder mit Kommas; reflexiv: «se lever», «s’habiller»)',
      fTenses: 'Vorgeschlagene Zeiten', save: 'Speichern', cancel: 'Abbrechen', close: 'Schliessen',
      vOk: 'bekannt', vWarn: 'prüfen', vBad: 'unbekannt, ignoriert',
      vLegend: 'Klick auf ein Verb zeigt die Konjugation. «Prüfen»: Verb auf -ir, wie «finir» konjugiert; bitte kontrollieren.',
      confirmDel: 'Liste löschen', yes: 'Ja, löschen', no: 'Nein',
      imported: 'Liste(n) hinzugefügt.', importErr: 'Diese Datei enthält keine gültigen Listen.', received: 'Liste(n) deiner Lehrperson hinzugefügt!', ok: 'OK',
      restored: 'Didac-Listen wiederhergestellt.', saved: 'Liste gespeichert.', unknownVerb: 'Unbekanntes Verb. Der Trainer kennt die Verben auf -er, die Verben wie «finir» und rund 200 unregelmässige Verben.',
      dataTitle: 'Woher kommen die Konjugationen?', dataText: 'Alles ist in der Seite eingebaut: die Regeln der Verben auf -er und -ir und die Tabellen der unregelmässigen Verben. Keine Verbindung zu einer externen Website, kein Konto, keine Daten von Lernenden werden gesendet.',
      persons3: 'il / elle', impNote: '(ohne Pronomen)', noForm: 'Dieses Verb hat diese Form nicht.'
    }
  };

  /* ---------- Stockage local (try/catch) ---------- */
  var S = load();
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.lists)) d = { lists: DEFAULTS.map(clone), lang: (navigator.language || 'fr').slice(0, 2) === 'de' ? 'de' : 'fr', accents: 'strict', nq: 20 };
    if (d.lang !== 'de') d.lang = 'fr';
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function t(k) { return (T[S.lang] && T[S.lang][k]) || T.fr[k] || k; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  var TENSE = {}; C.TENSES.forEach(function (x) { TENSE[x.id] = x; });
  function tenseName(id) { return TENSE[id] ? TENSE[id].fr : id; }
  function tenseHtml(id, cls) {
    var x = TENSE[id]; if (!x) return '';
    return '<span class="' + (cls || 'tense-tag') + '">' + esc(x.fr) + (S.lang === 'de' ? '<span class="de">' + esc(x.de) + '</span>' : '') + '</span>';
  }
  function splitVerbs(txt) {
    var out = [], seen = {};
    String(txt || '').split(/[\n,;]+/).forEach(function (v) {
      v = C.norm(v).replace(/^s' +/, "s'");
      if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    });
    return out;
  }
  function validVerbs(list) { return list.filter(function (v) { return C.parse(v).ok; }); }

  var app = document.getElementById('app');
  var view = 'home', session = null;

  /* ---------- Langue ---------- */
  function applyLang() {
    document.documentElement.lang = S.lang;
    document.querySelectorAll('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
    document.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === S.lang ? 'true' : 'false'); });
  }
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { S.lang = b.getAttribute('data-lang'); save(); applyLang(); rerender(); });
  });
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); go(b.getAttribute('data-go')); });
  });
  function go(v) { view = v; session = v === 'train' ? session : null; rerender(); app.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  function rerender() {
    var hb = document.querySelector('.home-btn'); if (hb) { if (view === 'home') hb.setAttribute('aria-current', 'page'); else hb.removeAttribute('aria-current'); }
    if (view === 'home') renderHome();
    else if (view === 'prof') renderProf();
    else if (view === 'train') renderTrain();
    else if (view === 'result') renderResult();
  }

  /* ---------- Bannière ---------- */
  var banner = document.getElementById('banner');
  function flash(msg) {
    banner.innerHTML = '<span>' + esc(msg) + '</span><button type="button">' + esc(t('ok')) + '</button>';
    banner.hidden = false;
    banner.querySelector('button').onclick = function () { banner.hidden = true; };
    clearTimeout(flash.tm); flash.tm = setTimeout(function () { banner.hidden = true; }, 6000);
  }

  /* ---------- Modale ---------- */
  var modal = document.getElementById('modal'), modalBody = document.getElementById('modal-body');
  function openModal(html) { modalBody.innerHTML = html; modal.hidden = false; var f = modalBody.querySelector('input, textarea, button'); if (f) f.focus(); }
  function closeModal() { modal.hidden = true; modalBody.innerHTML = ''; }
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  /* ---------- Accueil ---------- */
  function tenseChecks(name, selected) {
    var groups = { ind: 'Indicatif', cond: 'Conditionnel', subj: 'Subjonctif', imp: 'Impératif' };
    var h = '<div class="tense-groups">';
    C.TENSES.forEach(function (x) {
      h += '<label class="check"><input type="checkbox" name="' + name + '" value="' + x.id + '"' + (selected.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + esc(x.fr) +
        (S.lang === 'de' ? '<span class="de">' + esc(x.de) + '</span>' : '<span class="de">' + esc(groups[x.mood]) + '</span>') + '</span></label>';
    });
    return h + '</div>';
  }
  function checked(root, name) { return Array.prototype.map.call(root.querySelectorAll('input[name="' + name + '"]:checked'), function (i) { return i.value; }); }

  function renderHome() {
    var h = '<section class="hero"><h1>' + esc(t('heroTitle')) + '</h1><p>' + esc(t('heroText')) + '</p>' +
      '<div class="steps"><span class="step"><b>1</b>' + esc(t('step1')) + '</span><span class="step"><b>2</b>' + esc(t('step2')) + '</span><span class="step"><b>3</b>' + esc(t('step3')) + '</span></div></section>';
    h += '<h2>' + esc(t('lists')) + '</h2>';
    h += '<p class="muted small"><b>' + esc(t('modeTable')) + '</b> : ' + esc(t('modeTableHelp')) + ' <b>' + esc(t('modeRandom')) + '</b> : ' + esc(t('modeRandomHelp')) + '</p>';
    if (!S.lists.length) h += '<p class="infobox">' + esc(t('noLists')) + '</p>';
    h += '<div class="grid">';
    S.lists.forEach(function (l, i) {
      var vv = validVerbs(l.verbs);
      h += '<article class="card"><div class="card-top c' + (i % 5) + '"><span>' + esc(l.level || '') + '</span><span>' + vv.length + ' ' + esc(t('verbs')) + '</span></div>' +
        '<div class="card-body"><h3>' + esc(l.name) + '</h3>' +
        (l.desc ? '<p class="small">' + esc(l.desc) + '</p>' : '') +
        '<div class="chips">' + l.tenses.map(function (x) { return '<span class="chip">' + esc(tenseName(x)) + '</span>'; }).join('') + '</div>' +
        '<div class="verbs-preview">' + esc(vv.slice(0, 8).join(', ') + (vv.length > 8 ? '…' : '')) + '</div>' +
        '<button type="button" class="linkbtn" data-adapt="' + i + '">' + esc(t('adapt')) + '</button></div>' +
        '<div class="card-actions"><button type="button" class="btn" data-start="table" data-i="' + i + '">▶ ' + esc(t('modeTable')) + '</button>' +
        '<button type="button" class="btn ghost" data-start="random" data-i="' + i + '">▶ ' + esc(t('modeRandom')) + '</button></div></article>';
    });
    h += '</div>';
    h += '<h2>' + esc(t('ownTitle')) + '</h2><div class="panel" id="own"><p>' + esc(t('ownText')) + '</p>' +
      '<div class="field"><label for="own-verbs">' + esc(t('ownVerbs')) + '</label><textarea id="own-verbs" spellcheck="false" autocapitalize="off">' + esc((S.own && S.own.verbs || []).join('\n')) + '</textarea><div class="chips" id="own-chips"></div></div>' +
      '<div class="field"><span class="lbl">' + esc(t('tenses')) + '</span>' + tenseChecks('own-t', (S.own && S.own.tenses) || ['pres']) + '</div>' +
      settingsHtml() +
      '<div class="row"><button type="button" class="btn" data-own="table">▶ ' + esc(t('modeTable')) + '</button><button type="button" class="btn ghost" data-own="random">▶ ' + esc(t('modeRandom')) + '</button><span class="muted small" id="own-msg" role="status"></span></div></div>';
    h += '<div class="infobox small" style="margin-top:28px"><b>' + esc(t('dataTitle')) + '</b><br>' + esc(t('dataText')) + '</div>';
    app.innerHTML = h;

    app.querySelectorAll('[data-start]').forEach(function (b) {
      b.onclick = function () { var l = S.lists[+b.getAttribute('data-i')]; start(l.name, validVerbs(l.verbs), l.tenses, b.getAttribute('data-start')); };
    });
    app.querySelectorAll('[data-adapt]').forEach(function (b) { b.onclick = function () { adaptModal(+b.getAttribute('data-adapt')); }; });
    var ta = app.querySelector('#own-verbs');
    var upd = function () { verbChips(app.querySelector('#own-chips'), splitVerbs(ta.value)); };
    ta.addEventListener('input', upd); upd();
    bindSettings(app);
    app.querySelectorAll('[data-own]').forEach(function (b) {
      b.onclick = function () {
        var verbs = validVerbs(splitVerbs(ta.value)), ts = checked(app, 'own-t'), msg = app.querySelector('#own-msg');
        S.own = { verbs: splitVerbs(ta.value), tenses: ts }; save();
        if (!verbs.length) { msg.textContent = t('chooseVerb'); return; }
        if (!ts.length) { msg.textContent = t('chooseTense'); return; }
        start(t('ownTitle'), verbs, ts, b.getAttribute('data-own'));
      };
    });
  }
  function settingsHtml() {
    return '<div class="row" style="gap:24px;margin-bottom:14px">' +
      '<div class="field" style="margin:0"><span class="lbl">' + esc(t('accents')) + '</span><div class="seg">' +
      '<label><input type="radio" name="acc" value="strict"' + (S.accents !== 'tol' ? ' checked' : '') + '><span>' + esc(t('accStrict')) + '</span></label>' +
      '<label><input type="radio" name="acc" value="tol"' + (S.accents === 'tol' ? ' checked' : '') + '><span>' + esc(t('accTol')) + '</span></label></div></div>' +
      '<div class="field" style="margin:0"><label for="nq">' + esc(t('nq')) + '</label><select id="nq" style="width:auto">' +
      [10, 20, 30, 50].map(function (n) { return '<option' + (S.nq === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div></div>' +
      '<p class="muted small">' + esc(t('accHelp')) + '</p>';
  }
  function bindSettings(root) {
    root.querySelectorAll('input[name="acc"]').forEach(function (r) { r.onchange = function () { S.accents = r.value; save(); }; });
    var nq = root.querySelector('#nq'); if (nq) nq.onchange = function () { S.nq = +nq.value; save(); };
  }
  function adaptModal(i) {
    var l = S.lists[i];
    openModal('<h2>' + esc(l.name) + '</h2><div class="field"><span class="lbl">' + esc(t('tenses')) + '</span>' + tenseChecks('ad-t', l.tenses) + '</div>' + settingsHtml() +
      '<div class="row"><button type="button" class="btn" data-m="table">▶ ' + esc(t('modeTable')) + '</button><button type="button" class="btn ghost" data-m="random">▶ ' + esc(t('modeRandom')) + '</button><span class="spacer"></span><button type="button" class="btn ghost small" data-close>' + esc(t('cancel')) + '</button></div><p class="muted small" id="ad-msg" role="status"></p>');
    bindSettings(modalBody);
    modalBody.querySelector('[data-close]').onclick = closeModal;
    modalBody.querySelectorAll('[data-m]').forEach(function (b) {
      b.onclick = function () {
        var ts = checked(modalBody, 'ad-t');
        if (!ts.length) { modalBody.querySelector('#ad-msg').textContent = t('chooseTense'); return; }
        closeModal(); start(l.name, validVerbs(l.verbs), ts, b.getAttribute('data-m'));
      };
    });
  }
  function verbChips(el, verbs, clickable) {
    el.innerHTML = verbs.map(function (v) {
      var p = C.parse(v), cls = !p.ok ? 'bad' : p.guess ? 'warn' : 'ok', lab = !p.ok ? t('vBad') : p.guess ? t('vWarn') : '';
      return '<button type="button" class="chip ' + cls + '" data-v="' + esc(v) + '" title="' + esc(lab || t('vOk')) + '">' + (p.ok ? '' : '✗ ') + (p.guess ? '⚠ ' : '') + esc(v) + (lab ? ' · ' + esc(lab) : '') + '</button>';
    }).join('');
    el.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { if (C.parse(b.getAttribute('data-v')).ok) conjModal(b.getAttribute('data-v'), !modal.hidden); }; });
  }

  /* ---------- Séances ---------- */
  function start(name, verbs, tenses, mode) {
    if (!verbs.length) { flash(t('chooseVerb')); return; }
    var items = [];
    verbs.forEach(function (v) {
      var info = C.parse(v); if (!info.ok) return;
      tenses.forEach(function (ts) {
        var tb = C.table(info, ts); if (!tb || !tb.some(Boolean)) return;
        items.push({ v: v, info: info, t: ts, tb: tb });
      });
    });
    if (!items.length) { flash(t('noForm')); return; }
    session = { name: name, verbs: verbs, tenses: tenses, mode: mode, ok: 0, ko: 0, streak: 0, best: 0, errors: [], done: 0 };
    if (mode === 'table') {
      session.queue = shuffle(items.map(function (x) { return { it: x, retry: 0 }; }));
      session.total = session.queue.length;
    } else {
      var pool = [];
      items.forEach(function (x) { x.tb.forEach(function (c, k) { if (c) pool.push({ it: x, k: k }); }); });
      shuffle(pool);
      var n = Math.min(S.nq || 20, pool.length), q = [];
      // éviter deux fois de suite le même verbe
      while (q.length < n && pool.length) {
        var j = 0; while (j < pool.length - 1 && q.length && pool[j].it.v === q[q.length - 1].it.v) j++;
        q.push(pool.splice(j, 1)[0]);
      }
      q.forEach(function (x) { x.fem = (x.k === 2 || x.k === 5) && Math.random() < 0.5; x.retry = 0; });
      session.queue = q; session.total = q.length;
    }
    session.items = items;
    view = 'train'; renderTrain(); window.scrollTo(0, 0);
  }
  function restartFromErrors() {
    var s = session, seen = {}, verbs = [], q = [];
    if (!s.errors.length) return;
    if (s.mode === 'table') {
      s.errors.forEach(function (e) { var key = e.v + '|' + e.t; if (!seen[key]) { seen[key] = 1; q.push({ it: { v: e.v, info: C.parse(e.v), t: e.t, tb: C.table(e.v, e.t) }, retry: 0 }); } });
    } else {
      s.errors.forEach(function (e) { var key = e.v + '|' + e.t + '|' + e.k + '|' + e.fem; if (!seen[key]) { seen[key] = 1; q.push({ it: { v: e.v, info: C.parse(e.v), t: e.t, tb: C.table(e.v, e.t) }, k: e.k, fem: e.fem, retry: 0 }); } });
    }
    s.errors.forEach(function (e) { if (verbs.indexOf(e.v) < 0) verbs.push(e.v); });
    session = { name: s.name, verbs: s.verbs, tenses: s.tenses, mode: s.mode, ok: 0, ko: 0, streak: 0, best: 0, errors: [], done: 0, queue: shuffle(q), total: q.length };
    view = 'train'; renderTrain();
  }

  function subjLabel(k, cell, it, opts) {
    var subj = TENSE[it.t].mood === 'subj', impers = it.info.impers;
    if (it.t === 'imp') return '(' + ['je', 'tu', 'il', 'nous', 'vous', 'ils'][k] + ')';
    var a = cell.m[0];
    if (opts.both && (k === 2 || k === 5) && !impers) return C.subject(k, a, { subj: subj }) + ' / ' + C.subject(k, a, { subj: subj, fem: true });
    return C.subject(k, a, { subj: subj, fem: opts.fem, impers: impers });
  }
  function subjCands(k, cell, it, opts) {
    if (it.t === 'imp') return [];
    var subj = TENSE[it.t].mood === 'subj', a = cell.m[0], out = [];
    if (opts.both || !opts.fem) out.push(C.subject(k, a, { subj: subj, impers: it.info.impers }));
    if (opts.both || opts.fem) out.push(C.subject(k, a, { subj: subj, fem: true, impers: it.info.impers }));
    return out;
  }
  function answersFor(cell, k, opts) {
    if (opts.both) return cell.m.concat(cell.f.filter(function (x) { return cell.m.indexOf(x) < 0; }));
    if (k === 2 || k === 5) return opts.fem ? cell.f : cell.m;
    return cell.m.concat(cell.f.filter(function (x) { return cell.m.indexOf(x) < 0; }));
  }
  function primary(cell, k, opts) { return (k === 2 || k === 5) && opts.fem ? cell.f[0] : cell.m[0]; }
  function judge(input, cell, k, it, opts) {
    var r = C.check(input, answersFor(cell, k, opts), subjCands(k, cell, it, opts));
    if (r === 'accent' && S.accents === 'tol') return 'acok';
    return r;
  }

  function accentBar() {
    return '<div class="accents" aria-label="Accents">' + 'é è ê ë à â ç î ï ô û ù œ \''.split(' ').map(function (c) { return '<button type="button" data-ch="' + esc(c) + '" tabindex="-1">' + esc(c) + '</button>'; }).join('') + '</div>';
  }
  var lastInput = null;
  function bindAccents(root) {
    root.querySelectorAll('.ans').forEach(function (i) { i.addEventListener('focus', function () { lastInput = i; }); });
    root.querySelectorAll('[data-ch]').forEach(function (b) {
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.onclick = function () {
        var i = lastInput && document.body.contains(lastInput) && !lastInput.readOnly ? lastInput : root.querySelector('.ans:not([readonly])');
        if (!i) return;
        var s = i.selectionStart || i.value.length, e = i.selectionEnd || s, ch = b.getAttribute('data-ch');
        i.value = i.value.slice(0, s) + ch + i.value.slice(e); i.focus(); i.setSelectionRange(s + ch.length, s + ch.length);
      };
    });
  }
  function bar() {
    var s = session, pct = s.total ? Math.min(100, Math.round(100 * s.done / s.total)) : 0;
    return '<div class="train-bar"><span class="title">' + esc(s.name) + '</span><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
      '<span class="muted small">' + s.done + ' / ' + s.total + '</span><div class="score"><span class="pill ok">✓ ' + s.ok + '</span><span class="pill ko">✗ ' + s.ko + '</span>' +
      (s.mode === 'random' ? '<span class="pill st">' + esc(t('streak')) + ' ' + s.streak + '</span>' : '') + '</div>' +
      '<button type="button" class="btn ghost small" id="quit">' + esc(t('quit')) + '</button></div>';
  }
  function inputAttrs() { return ' autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" lang="fr"'; }

  function renderTrain() {
    var s = session; if (!s) return go('home');
    if (!s.queue.length) { view = 'result'; return renderResult(); }
    var cur = s.queue[0], it = cur.it;
    var h = bar() + '<section class="qcard"><div class="qhead">' + tenseHtml(it.t) + '</div><div class="verb">' + esc(it.v) + '</div>';
    if (s.mode === 'table') {
      h += '<div class="tbl">';
      it.tb.forEach(function (cell, k) {
        if (!cell) return;
        h += '<div class="trow" data-k="' + k + '"><label class="pron" for="a' + k + '">' + esc(subjLabel(k, cell, it, { both: true })) + '</label><input class="ans" id="a' + k + '"' + inputAttrs() + '><div class="fix" hidden></div></div>';
      });
      h += '</div>';
      if (it.t === 'imp') h += '<p class="muted small">' + esc(t('impNote')) + '</p>';
    } else {
      var cell = it.tb[cur.k];
      h += '<div class="single trow" data-k="' + cur.k + '"><label class="pron" for="a1">' + esc(subjLabel(cur.k, cell, it, { fem: cur.fem })) + '</label><input class="ans" id="a1"' + inputAttrs() + '></div><div id="fb" role="status" aria-live="polite"></div>';
    }
    h += accentBar() + '<div class="qfoot"><button type="button" class="btn" id="go">' + esc(t('check')) + '</button><span class="hint">' + esc(s.mode === 'table' ? t('tableHint') : t('enterHint')) + '</span></div></section>';
    app.innerHTML = h;
    bindAccents(app);
    app.querySelector('#quit').onclick = function () { if (s.done > 0) { view = 'result'; renderResult(); } else go('home'); };
    var btn = app.querySelector('#go'), checkedOnce = false;
    var inputs = Array.prototype.slice.call(app.querySelectorAll('.ans'));
    inputs[0].focus();
    function doCheck() {
      checkedOnce = true;
      var anyWrong = false;
      if (s.mode === 'table') {
        app.querySelectorAll('.trow').forEach(function (row) {
          var k = +row.getAttribute('data-k'), cell = it.tb[k], inp = row.querySelector('.ans'), fix = row.querySelector('.fix');
          var r = judge(inp.value, cell, k, it, { both: true });
          inp.readOnly = true;
          if (r === 'ok') { row.classList.add('ok'); s.ok++; }
          else if (r === 'acok') { row.classList.add('ac'); s.ok++; fix.hidden = false; fix.innerHTML = esc(t('accentOk')) + ' <b>' + esc(cell.m[0]) + '</b>'; }
          else {
            anyWrong = true; s.ko++; row.classList.add(r === 'accent' ? 'ac' : 'ko');
            fix.hidden = false; fix.innerHTML = (r === 'accent' ? esc(t('accent')) + ' ' : '✗ ' + esc(t('solution')) + ' ') + '<b>' + esc(answersFor(cell, k, { both: true }).slice(0, 2).join(' / ')) + '</b>';
            s.errors.push({ v: it.v, t: it.t, k: k, fem: false, given: inp.value, right: cell.m[0], label: subjLabel(k, cell, it, { both: true }) });
          }
        });
        s.queue.shift();
        if (anyWrong && cur.retry < 1) { cur.retry++; s.queue.push(cur); s.total++; }
        s.done++;
      } else {
        var cell = it.tb[cur.k], inp = inputs[0], fb = app.querySelector('#fb'), row = app.querySelector('.trow');
        var r = judge(inp.value, cell, cur.k, it, { fem: cur.fem }), right = primary(cell, cur.k, { fem: cur.fem });
        inp.readOnly = true;
        if (r === 'ok' || r === 'acok') {
          s.ok++; s.streak++; s.best = Math.max(s.best, s.streak); row.classList.add(r === 'ok' ? 'ok' : 'ac');
          fb.innerHTML = '<div class="feedback ' + (r === 'ok' ? 'ok' : 'ac') + '">✓ ' + esc(r === 'ok' ? t('correct') : t('accentOk')) + ' <span class="corr">' + esc(subjLabel(cur.k, cell, it, { fem: cur.fem })) + ' ' + esc(right) + '</span></div>';
        } else {
          anyWrong = true; s.ko++; s.streak = 0; row.classList.add(r === 'accent' ? 'ac' : 'ko');
          fb.innerHTML = '<div class="feedback ' + (r === 'accent' ? 'ac' : 'ko') + '">' + (r === 'accent' ? esc(t('accent')) : '✗ ' + esc(t('wrong'))) + ' ' + esc(t('solution')) +
            ' <span class="corr">' + esc(subjLabel(cur.k, cell, it, { fem: cur.fem })) + ' ' + esc(right) + '</span>' + (cur.retry < 1 ? '<br><span class="small">' + esc(t('again')) + '</span>' : '') + '</div>';
          s.errors.push({ v: it.v, t: it.t, k: cur.k, fem: cur.fem, given: inp.value, right: right, label: subjLabel(cur.k, cell, it, { fem: cur.fem }) });
        }
        s.queue.shift();
        if (anyWrong && cur.retry < 1) { cur.retry++; s.queue.splice(Math.min(3, s.queue.length), 0, cur); s.total++; }
        s.done++;
      }
      // mise à jour de la barre
      var tmp = document.createElement('div'); tmp.innerHTML = bar();
      app.querySelector('.train-bar').replaceWith(tmp.firstChild);
      app.querySelector('#quit').onclick = function () { view = 'result'; renderResult(); };
      btn.textContent = s.queue.length ? t('next') + ' →' : t('finish') + ' →';
      btn.focus();
    }
    btn.onclick = function () { if (!checkedOnce) doCheck(); else renderTrain(); };
    inputs.forEach(function (inp, idx) {
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (checkedOnce) { renderTrain(); return; }
        if (s.mode === 'table' && idx < inputs.length - 1) inputs[idx + 1].focus();
        else doCheck();
      });
    });
  }

  /* ---------- Résultats ---------- */
  function renderResult() {
    var s = session; if (!s) return go('home');
    var tot = s.ok + s.ko, pct = tot ? Math.round(100 * s.ok / tot) : 0;
    var msg = pct === 100 ? t('msg100') : pct >= 80 ? t('msg80') : pct >= 50 ? t('msg50') : t('msg0');
    var h = '<section class="qcard"><h1>' + esc(t('resultTitle')) + '</h1><div class="result-big">' + pct + ' %</div><p style="margin-top:8px"><b>' + s.ok + '</b> ' + esc(t('resultText')) + ' <b>' + tot + '</b>' +
      (s.mode === 'random' && s.best ? ' · ' + esc(t('streak')) + ' max : <b>' + s.best + '</b>' : '') + '</p><p>' + esc(msg) + '</p>';
    if (s.errors.length) {
      h += '<h2>' + esc(t('resultErrors')) + '</h2><div class="tablewrap"><table class="list"><thead><tr><th>' + esc(t('colVerb')) + '</th><th>' + esc(t('colTense')) + '</th><th>' + esc(t('colYour')) + '</th><th>' + esc(t('colRight')) + '</th></tr></thead><tbody>';
      s.errors.forEach(function (e) {
        h += '<tr><td><button type="button" class="linkbtn" data-v="' + esc(e.v) + '">' + esc(e.v) + '</button></td><td>' + esc(tenseName(e.t)) + '</td><td class="wrong">' + esc(e.given || '—') + '</td><td><b>' + esc(e.label + ' ' + e.right) + '</b></td></tr>';
      });
      h += '</tbody></table></div>';
    } else h += '<p class="infobox">' + esc(t('resultNone')) + '</p>';
    h += '<div class="qfoot">' + (s.errors.length ? '<button type="button" class="btn" id="redo">' + esc(t('redoErrors')) + '</button>' : '') +
      '<button type="button" class="btn ghost" id="again">' + esc(t('restart')) + '</button><button type="button" class="btn ghost" id="back">' + esc(t('backLists')) + '</button></div></section>';
    app.innerHTML = h;
    var r = app.querySelector('#redo'); if (r) { r.onclick = restartFromErrors; r.focus(); }
    app.querySelector('#again').onclick = function () { start(s.name, s.verbs, s.tenses, s.mode); };
    app.querySelector('#back').onclick = function () { go('home'); };
    app.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { conjModal(b.getAttribute('data-v')); }; });
  }

  /* ---------- Tableau de conjugaison complet ---------- */
  function conjHtml(v) {
    var info = C.parse(v);
    if (!info.ok) return '<p class="infobox">' + esc(t('unknownVerb')) + '</p>';
    var h = (info.guess ? '<p class="infobox tip small">⚠ ' + esc(t('vLegend')) + '</p>' : '') + '<div class="conj-grid">';
    C.TENSES.forEach(function (x) {
      var tb = C.table(info, x.id); if (!tb || !tb.some(Boolean)) return;
      var it = { t: x.id, info: info };
      h += '<div class="box"><h4>' + esc(x.fr) + '</h4>' + tb.map(function (cell, k) {
        if (!cell) return '';
        var lab = subjLabel(k, cell, it, { both: true });
        if (x.id === 'imp') return '<div>' + esc(cell.m[0]) + '</div>';
        return '<div>' + esc(lab) + (/'$/.test(lab) ? '' : ' ') + esc(cell.m.slice(0, 2).join(' / ')) + '</div>';
      }).join('') + '</div>';
    });
    return h + '</div>';
  }
  function conjModal(v, stacked) {
    var prev = stacked ? modalBody.innerHTML : null, prevState = null;
    if (stacked) { prevState = Array.prototype.map.call(modalBody.querySelectorAll('input, textarea, select'), function (el) { return el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; }); }
    openModal('<h2>' + esc(v) + '</h2>' + conjHtml(v) + '<div class="qfoot"><button type="button" class="btn" data-close>' + esc(t('close')) + '</button></div>');
    modalBody.querySelector('[data-close]').onclick = function () {
      if (stacked && reopenEditor) { var f = reopenEditor; reopenEditor = null; f(prevState); } else closeModal();
    };
  }

  /* ---------- Espace prof ---------- */
  var reopenEditor = null;
  function renderProf() {
    var h = '<h1>' + esc(t('profTitle')) + '</h1><p>' + esc(t('profIntro')) + '</p>' +
      '<div class="row"><button type="button" class="btn" id="new">' + esc(t('newList')) + '</button>' +
      '<label class="btn ghost" tabindex="0">' + esc(t('import')) + '<input type="file" id="imp" accept=".json,application/json" hidden></label>' +
      '<button type="button" class="btn ghost" id="exp">' + esc(t('exportAll')) + '</button><button type="button" class="btn ghost" id="rest">' + esc(t('restore')) + '</button></div>';
    h += '<h2>' + esc(t('lists')) + '</h2><p class="muted small">' + esc(t('shareHelp')) + '</p><div class="prof-list">';
    S.lists.forEach(function (l, i) {
      var vv = validVerbs(l.verbs);
      h += '<div class="prof-item"><input type="checkbox" class="sel" value="' + i + '" aria-label="' + esc(l.name) + '"><div class="meta"><b>' + esc(l.name) + '</b><span class="muted small">' + esc((l.level ? l.level + ' · ' : '') + vv.length + ' ' + t('verbs') + ' · ' + l.tenses.map(tenseName).join(', ')) + '</span></div>' +
        '<div class="acts"><button type="button" class="btn small" data-a="edit" data-i="' + i + '">' + esc(t('edit')) + '</button><button type="button" class="btn ghost small" data-a="dup" data-i="' + i + '">' + esc(t('dup')) + '</button>' +
        '<button type="button" class="btn ghost small" data-a="up" data-i="' + i + '" aria-label="' + esc(t('up')) + '"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" class="btn ghost small" data-a="down" data-i="' + i + '" aria-label="' + esc(t('down')) + '"' + (i === S.lists.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button type="button" class="btn danger small" data-a="del" data-i="' + i + '">' + esc(t('del')) + '</button></div></div>';
    });
    h += '</div><div class="panel"><div class="row"><button type="button" class="btn dark" id="share">🔗 ' + esc(t('shareSel')) + '</button><span class="muted small" id="share-msg" role="status"></span></div><div id="share-out"></div></div>';
    h += '<h2>' + esc(t('lookup')) + '</h2><p class="muted small">' + esc(t('lookupHelp')) + '</p><div class="row"><input type="search" id="lk" list="verb-sugg" placeholder="prendre, se lever, envoyer…" style="max-width:360px"' + inputAttrs() + '><button type="button" class="btn ghost" id="lkb">' + esc(t('check')) + '</button></div><div id="lk-out"></div>';
    h += '<div class="infobox small" style="margin-top:28px"><b>' + esc(t('dataTitle')) + '</b><br>' + esc(t('dataText')) + '</div>';
    app.innerHTML = h;

    app.querySelector('#new').onclick = function () { editList(-1); };
    app.querySelector('#exp').onclick = function () { download('listes-conjugaison.json', JSON.stringify({ app: 'didac-conjugaison', v: 1, lists: S.lists.map(pack) }, null, 2)); };
    app.querySelector('#rest').onclick = function () {
      var names = S.lists.map(function (l) { return l.name; });
      DEFAULTS.forEach(function (d) { if (names.indexOf(d.name) < 0) S.lists.push(clone(d)); });
      save(); renderProf(); flash(t('restored'));
    };
    app.querySelector('#imp').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { var n = mergeLists(rd.result); if (n) { renderProf(); flash(n + ' ' + t('imported')); } else flash(t('importErr')); };
      rd.readAsText(f);
    };
    app.querySelector('label.btn').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.querySelector('#imp').click(); } });
    app.querySelectorAll('[data-a]').forEach(function (b) {
      b.onclick = function () {
        var i = +b.getAttribute('data-i'), a = b.getAttribute('data-a'), L = S.lists;
        if (a === 'edit') editList(i);
        else if (a === 'dup') { var c = clone(L[i]); c.id = uid(); c.name += ' (2)'; L.splice(i + 1, 0, c); save(); renderProf(); }
        else if (a === 'up' && i > 0) { L.splice(i - 1, 0, L.splice(i, 1)[0]); save(); renderProf(); }
        else if (a === 'down' && i < L.length - 1) { L.splice(i + 1, 0, L.splice(i, 1)[0]); save(); renderProf(); }
        else if (a === 'del') {
          openModal('<h2>' + esc(t('confirmDel')) + '</h2><p><b>' + esc(L[i].name) + '</b></p><div class="row"><button type="button" class="btn" id="y">' + esc(t('yes')) + '</button><button type="button" class="btn ghost" id="n">' + esc(t('no')) + '</button></div>');
          modalBody.querySelector('#y').onclick = function () { L.splice(i, 1); save(); closeModal(); renderProf(); };
          modalBody.querySelector('#n').onclick = closeModal;
        }
      };
    });
    app.querySelector('#share').onclick = function () {
      var sel = Array.prototype.map.call(app.querySelectorAll('.sel:checked'), function (c) { return S.lists[+c.value]; });
      var out = app.querySelector('#share-out'), msg = app.querySelector('#share-msg');
      if (!sel.length) { msg.textContent = t('shareNone'); out.innerHTML = ''; return; }
      msg.textContent = '';
      var url = location.href.split('#')[0] + '#listes=' + b64e(JSON.stringify({ v: 1, lists: sel.map(pack) }));
      out.innerHTML = '<div class="sharebox"><input type="text" readonly value="' + esc(url) + '" aria-label="Lien"><button type="button" class="btn small" id="cp">' + esc(t('copy')) + '</button></div>';
      var inp = out.querySelector('input'); inp.focus(); inp.select();
      out.querySelector('#cp').onclick = function () {
        var done = function () { out.querySelector('#cp').textContent = t('copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { inp.select(); try { document.execCommand('copy'); done(); } catch (e) { } });
        else { inp.select(); try { document.execCommand('copy'); done(); } catch (e) { } }
      };
    };
    var lk = app.querySelector('#lk'), lkOut = app.querySelector('#lk-out');
    var look = function () { if (lk.value.trim()) lkOut.innerHTML = '<h3 style="margin-top:14px">' + esc(C.norm(lk.value)) + '</h3>' + conjHtml(lk.value); };
    app.querySelector('#lkb').onclick = look;
    lk.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); look(); } });
  }
  function pack(l) { return { n: l.name, l: l.level || '', d: l.desc || '', v: l.verbs, t: l.tenses }; }
  function unpack(o) {
    if (!o || typeof o !== 'object') return null;
    var name = String(o.n || o.name || '').slice(0, 80).trim();
    var verbs = (Array.isArray(o.v || o.verbs) ? (o.v || o.verbs) : []).map(function (x) { return C.norm(String(x)).slice(0, 40); }).filter(Boolean).slice(0, 200);
    var tenses = (Array.isArray(o.t || o.tenses) ? (o.t || o.tenses) : []).filter(function (x) { return TENSE[x]; });
    if (!name || !verbs.length) return null;
    return { id: uid(), name: name, level: String(o.l || o.level || '').slice(0, 10), desc: String(o.d || o.desc || '').slice(0, 300), verbs: verbs, tenses: tenses.length ? tenses : ['pres'] };
  }
  function mergeLists(json) {
    var d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return 0; }
    var arr = Array.isArray(d) ? d : d && Array.isArray(d.lists) ? d.lists : [];
    var n = 0, fresh = [];
    arr.forEach(function (o) {
      var l = unpack(o); if (!l) return;
      var ex = -1; S.lists.forEach(function (x, i) { if (x.name === l.name) ex = i; });
      if (ex >= 0) { l.id = S.lists[ex].id; S.lists.splice(ex, 1); }
      fresh.push(l); n++;
    });
    S.lists = fresh.concat(S.lists);
    if (n) save();
    return n;
  }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function download(name, text) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function editList(i, restore) {
    var l = i >= 0 ? S.lists[i] : { name: '', level: '', desc: '', verbs: [], tenses: ['pres'] };
    var h = '<h2>' + esc(t('editTitle')) + '</h2>' +
      '<div class="row" style="align-items:flex-start"><div class="field" style="flex:3;min-width:220px"><label for="e-name">' + esc(t('fName')) + '</label><input type="text" id="e-name" maxlength="80" value="' + esc(l.name) + '"></div>' +
      '<div class="field" style="flex:1;min-width:110px"><label for="e-lvl">' + esc(t('fLevel')) + '</label><select id="e-lvl">' + ['', 'A1', 'A2', 'B1', 'B2', 'C1'].map(function (x) { return '<option' + (x === l.level ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label for="e-desc">' + esc(t('fDesc')) + '</label><input type="text" id="e-desc" maxlength="300" value="' + esc(l.desc || '') + '"></div>' +
      '<div class="field"><label for="e-verbs">' + esc(t('fVerbs')) + '</label><textarea id="e-verbs" spellcheck="false" autocapitalize="off">' + esc(l.verbs.join('\n')) + '</textarea><div class="chips" id="e-chips"></div><p class="muted small">' + esc(t('vLegend')) + '</p></div>' +
      '<div class="field"><span class="lbl">' + esc(t('fTenses')) + '</span>' + tenseChecks('e-t', l.tenses) + '</div>' +
      '<div class="row"><button type="button" class="btn" id="e-save">' + esc(t('save')) + '</button><button type="button" class="btn ghost" id="e-cancel">' + esc(t('cancel')) + '</button><span class="muted small" id="e-msg" role="status"></span></div>';
    openModal(h);
    if (restore) {
      Array.prototype.forEach.call(modalBody.querySelectorAll('input, textarea, select'), function (el, j) {
        if (restore[j] === undefined) return;
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = restore[j]; else el.value = restore[j];
      });
    }
    var ta = modalBody.querySelector('#e-verbs'), chips = modalBody.querySelector('#e-chips');
    var upd = function () { verbChips(chips, splitVerbs(ta.value), true); };
    ta.addEventListener('input', upd); upd();
    reopenEditor = null;
    chips.addEventListener('click', function () { reopenEditor = function (st) { editList(i, st); }; }, true);
    modalBody.querySelector('#e-cancel').onclick = closeModal;
    modalBody.querySelector('#e-save').onclick = function () {
      var name = modalBody.querySelector('#e-name').value.trim(), verbs = splitVerbs(ta.value), ts = checked(modalBody, 'e-t'), msg = modalBody.querySelector('#e-msg');
      if (!name) { msg.textContent = t('fName') + ' ?'; modalBody.querySelector('#e-name').focus(); return; }
      if (!validVerbs(verbs).length) { msg.textContent = t('chooseVerb'); return; }
      if (!ts.length) { msg.textContent = t('chooseTense'); return; }
      var obj = { id: i >= 0 ? S.lists[i].id : uid(), name: name, level: modalBody.querySelector('#e-lvl').value, desc: modalBody.querySelector('#e-desc').value.trim(), verbs: verbs, tenses: ts };
      if (i >= 0) S.lists[i] = obj; else S.lists.unshift(obj);
      save(); closeModal(); renderProf(); flash(t('saved'));
    };
  }

  /* ---------- Suggestions de verbes ---------- */
  var dl = document.createElement('datalist'); dl.id = 'verb-sugg';
  dl.innerHTML = C.suggestions().map(function (v) { return '<option value="' + esc(v) + '">'; }).join('');
  document.body.appendChild(dl);

  /* ---------- Listes reçues par lien ---------- */
  (function () {
    var m = location.hash.match(/listes=([A-Za-z0-9_-]+)/);
    if (!m) return;
    var n = 0; try { n = mergeLists(b64d(m[1])); } catch (e) { n = 0; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    setTimeout(function () { flash(n ? n + ' ' + t('received') : t('importErr')); }, 50);
  })();

  applyLang();
  rerender();
  window.DidacConj = { version: VERSION };
})();
