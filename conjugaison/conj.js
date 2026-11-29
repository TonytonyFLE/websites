/* Didac – moteur de conjugaison française intégré (aucune source externe).
   - verbes en -er : règles + particularités orthographiques (-cer, -ger, -yer, e/è, é/è, -eler/-eter)
   - verbes en -ir du 2e groupe (finir)
   - verbes irréguliers : modèles (tables) + dérivés (prendre → comprendre, venir → devenir…)
   Conj.table(verbe, temps) renvoie 6 cases { m:[réponses], f:[réponses] } (null si la personne n'existe pas). */
(function (G) {
  'use strict';

  var TENSES = [
    { id: 'pres',   fr: 'présent',              de: 'Präsens',               mood: 'ind' },
    { id: 'pc',     fr: 'passé composé',        de: 'Passé composé (Perfekt)', mood: 'ind' },
    { id: 'impf',   fr: 'imparfait',            de: 'Imparfait (Präteritum)', mood: 'ind' },
    { id: 'pqp',    fr: 'plus-que-parfait',     de: 'Plusquamperfekt',       mood: 'ind' },
    { id: 'fproche',fr: 'futur proche',         de: 'Futur proche (aller + Inf.)', mood: 'ind' },
    { id: 'fut',    fr: 'futur simple',         de: 'Futur I',               mood: 'ind' },
    { id: 'fant',   fr: 'futur antérieur',      de: 'Futur II',              mood: 'ind' },
    { id: 'precent',fr: 'passé récent',         de: 'Passé récent (venir de + Inf.)', mood: 'ind' },
    { id: 'ps',     fr: 'passé simple',         de: 'Passé simple',          mood: 'ind' },
    { id: 'cond',   fr: 'conditionnel présent', de: 'Konditional I',         mood: 'cond' },
    { id: 'condp',  fr: 'conditionnel passé',   de: 'Konditional II',        mood: 'cond' },
    { id: 'subj',   fr: 'subjonctif présent',   de: 'Subjonctif Präsens',    mood: 'subj' },
    { id: 'subjp',  fr: 'subjonctif passé',     de: 'Subjonctif Vergangenheit', mood: 'subj' },
    { id: 'imp',    fr: 'impératif présent',    de: 'Imperativ',             mood: 'imp' }
  ];

  var H_ASPIRE = ['haï', 'hai', 'hurl', 'hauss', 'heurt', 'hach', 'harcel', 'harcèl', 'hant', 'hiss', 'hoch', 'hât', 'hissé', 'huer', 'hue'];
  var VOWEL = /^[aeiouyàâäéèêëîïôöùûüœæ]/;
  function startsVowel(w) {
    if (VOWEL.test(w)) return true;
    if (w.charAt(0) === 'h') {
      for (var i = 0; i < H_ASPIRE.length; i++) if (w.indexOf(H_ASPIRE[i]) === 0) return false;
      return true;
    }
    return false;
  }
  function sp(s) { return s.split(' '); }

  /* ---------- Modèles irréguliers (formes relatives à la racine « root ») ---------- */
  var IRR = {
    'être':    { root: 'être', p: 'suis es est sommes êtes sont', i: 'ét', f: 'ser', s: 'sois sois soit soyons soyez soient', ps: ['f', 'u'], pp: 'été', imp: 'sois soyons soyez' },
    'avoir':   { root: 'avoir', p: 'ai as a avons avez ont', i: 'av', f: 'aur', s: 'aie aies ait ayons ayez aient', ps: ['e', 'u'], pp: 'eu', imp: 'aie ayons ayez' },
    'aller':   { root: 'aller', p: 'vais vas va allons allez vont', f: 'ir', s1: 'aill', ps: ['all', 'a'], pp: 'allé', imp: 'va allons allez' },
    'faire':   { root: 'faire', p: 'fais fais fait faisons faites font', f: 'fer', s1: 'fass', s2: 'fass', ps: ['f', 'i'], pp: 'fait' },
    'dire':    { root: 'dire', p: 'dis dis dit disons dites disent', f: 'dir', ps: ['d', 'i'], pp: 'dit' },
    'dire2':   { root: 'dire', p: 'dis dis dit disons disez disent', f: 'dir', ps: ['d', 'i'], pp: 'dit' },
    'pouvoir': { root: 'pouvoir', p: 'peux peux peut pouvons pouvez peuvent', f: 'pourr', s1: 'puiss', s2: 'puiss', ps: ['p', 'u'], pp: 'pu', noImp: 1 },
    'vouloir': { root: 'vouloir', p: 'veux veux veut voulons voulez veulent', f: 'voudr', s1: 'veuill', ps: ['voul', 'u'], pp: 'voulu', imp: 'veuille veuillons veuillez' },
    'savoir':  { root: 'savoir', p: 'sais sais sait savons savez savent', f: 'saur', s1: 'sach', s2: 'sach', ps: ['s', 'u'], pp: 'su', imp: 'sache sachons sachez' },
    'devoir':  { root: 'devoir', p: 'dois dois doit devons devez doivent', f: 'devr', ps: ['d', 'u'], pp: 'dû', noImp: 1 },
    'enir':    { root: 'enir', p: 'iens iens ient enons enez iennent', f: 'iendr', ps: ['', 'in'], pp: 'enu' },
    'prendre': { root: 'prendre', p: 'prends prends prend prenons prenez prennent', f: 'prendr', ps: ['pr', 'i'], pp: 'pris' },
    'mettre':  { root: 'mettre', p: 'mets mets met mettons mettez mettent', f: 'mettr', ps: ['m', 'i'], pp: 'mis' },
    'voir':    { root: 'voir', p: 'vois vois voit voyons voyez voient', f: 'verr', ps: ['v', 'i'], pp: 'vu' },
    'prévoir': { root: 'voir', p: 'vois vois voit voyons voyez voient', f: 'voir', ps: ['v', 'i'], pp: 'vu' },
    'croire':  { root: 'croire', p: 'crois crois croit croyons croyez croient', f: 'croir', ps: ['cr', 'u'], pp: 'cru' },
    'boire':   { root: 'boire', p: 'bois bois boit buvons buvez boivent', f: 'boir', ps: ['b', 'u'], pp: 'bu' },
    'lire':    { root: 'lire', p: 'lis lis lit lisons lisez lisent', f: 'lir', ps: ['l', 'u'], pp: 'lu' },
    'crire':   { root: 'crire', p: 'cris cris crit crivons crivez crivent', f: 'crir', ps: ['criv', 'i'], pp: 'crit' },
    'aître':   { root: 'aître', p: 'ais ais aît aissons aissez aissent', f: 'aîtr', ps: ['', 'u'], pp: 'u' },
    'naître':  { root: 'naître', p: 'nais nais naît naissons naissez naissent', f: 'naîtr', ps: ['naqu', 'i'], pp: 'né' },
    'tir':     { root: 'tir', p: 's s t tons tez tent', f: 'tir', ps: ['t', 'i'], pp: 'ti' },
    'mir':     { root: 'mir', p: 's s t mons mez ment', f: 'mir', ps: ['m', 'i'], pp: 'mi' },
    'vir':     { root: 'vir', p: 's s t vons vez vent', f: 'vir', ps: ['v', 'i'], pp: 'vi' },
    'rir':     { root: 'rir', p: 're res re rons rez rent', f: 'rir', ps: ['r', 'i'], pp: 'ert' },
    'courir':  { root: 'courir', p: 'cours cours court courons courez courent', f: 'courr', ps: ['cour', 'u'], pp: 'couru' },
    'mourir':  { root: 'mourir', p: 'meurs meurs meurt mourons mourez meurent', f: 'mourr', ps: ['mour', 'u'], pp: 'mort' },
    'cevoir':  { root: 'cevoir', p: 'çois çois çoit cevons cevez çoivent', f: 'cevr', ps: ['ç', 'u'], pp: 'çu' },
    'vivre':   { root: 'vivre', p: 'vis vis vit vivons vivez vivent', f: 'vivr', ps: ['véc', 'u'], pp: 'vécu' },
    'suivre':  { root: 'suivre', p: 'suis suis suit suivons suivez suivent', f: 'suivr', ps: ['suiv', 'i'], pp: 'suivi' },
    'uire':    { root: 'uire', p: 'uis uis uit uisons uisez uisent', f: 'uir', ps: ['uis', 'i'], pp: 'uit' },
    'plaire':  { root: 'plaire', p: 'plais plais plaît plaisons plaisez plaisent', f: 'plair', ps: ['pl', 'u'], pp: 'plu' },
    'taire':   { root: 'taire', p: 'tais tais tait taisons taisez taisent', f: 'tair', ps: ['t', 'u'], pp: 'tu' },
    'falloir': { root: 'falloir', p: '- - faut - - -', i: 'fall', f: 'faudr', s1: 'faill', ps: ['fall', 'u'], pp: 'fallu', noImp: 1, impers: 1 },
    'pleuvoir':{ root: 'pleuvoir', p: '- - pleut - - -', i: 'pleuv', f: 'pleuvr', s1: 'pleuv', ps: ['pl', 'u'], pp: 'plu', noImp: 1, impers: 1 },
    'asseoir': { root: 'asseoir', p: 'assieds assieds assied asseyons asseyez asseyent', f: 'assiér', ps: ['ass', 'i'], pp: 'assis' },
    'rire':    { root: 'rire', p: 'ris ris rit rions riez rient', i: 'ri', f: 'rir', s1: 'ri', s2: 'ri', ps: ['r', 'i'], pp: 'ri' },
    'ndre':    { root: 'ndre', p: 'ns ns nt gnons gnez gnent', f: 'ndr', ps: ['gn', 'i'], pp: 'nt' },
    'dre':     { root: 'dre', p: 'ds ds d dons dez dent', f: 'dr', ps: ['d', 'i'], pp: 'du' },
    'battre':  { root: 'battre', p: 'bats bats bat battons battez battent', f: 'battr', ps: ['batt', 'i'], pp: 'battu' },
    'rompre':  { root: 'rompre', p: 'romps romps rompt rompons rompez rompent', f: 'rompr', ps: ['romp', 'i'], pp: 'rompu' },
    'cueillir':{ root: 'cueillir', p: 'cueille cueilles cueille cueillons cueillez cueillent', f: 'cueiller', ps: ['cueill', 'i'], pp: 'cueilli' },
    'fuir':    { root: 'fuir', p: 'fuis fuis fuit fuyons fuyez fuient', f: 'fuir', ps: ['fu', 'i'], pp: 'fui' },
    'valoir':  { root: 'valoir', p: 'vaux vaux vaut valons valez valent', f: 'vaudr', s1: 'vaill', ps: ['val', 'u'], pp: 'valu' },
    'quérir':  { root: 'quérir', p: 'quiers quiers quiert quérons quérez quièrent', f: 'querr', ps: ['qu', 'i'], pp: 'quis' },
    'clure':   { root: 'clure', p: 'clus clus clut cluons cluez cluent', f: 'clur', ps: ['cl', 'u'], pp: 'clu' },
    'traire':  { root: 'traire', p: 'trais trais trait trayons trayez traient', f: 'trair', ps: null, pp: 'trait' },
    'soudre':  { root: 'soudre', p: 'sous sous sout solvons solvez solvent', f: 'soudr', ps: ['sol', 'u'], pp: 'solu' },
    'soudre2': { root: 'soudre', p: 'sous sous sout solvons solvez solvent', f: 'soudr', ps: null, pp: 'sous' },
    'coudre':  { root: 'coudre', p: 'couds couds coud cousons cousez cousent', f: 'coudr', ps: ['cous', 'i'], pp: 'cousu' },
    'moudre':  { root: 'moudre', p: 'mouds mouds moud moulons moulez moulent', f: 'moudr', ps: ['moul', 'u'], pp: 'moulu' },
    'mouvoir': { root: 'mouvoir', p: 'meus meus meut mouvons mouvez meuvent', f: 'mouvr', ps: ['m', 'u'], pp: 'mu' },
    'suffire': { root: 'suffire', p: 'suffis suffis suffit suffisons suffisez suffisent', f: 'suffir', ps: ['suff', 'i'], pp: 'suffi' },
    'uire2':   { root: 'uire', p: 'uis uis uit uisons uisez uisent', f: 'uir', ps: ['uis', 'i'], pp: 'ui' },
    'bouillir':{ root: 'bouillir', p: 'bous bous bout bouillons bouillez bouillent', f: 'bouillir', ps: ['bouill', 'i'], pp: 'bouilli' },
    'vêtir':   { root: 'vêtir', p: 'vêts vêts vêt vêtons vêtez vêtent', f: 'vêtir', ps: ['vêt', 'i'], pp: 'vêtu' },
    'aillir':  { root: 'aillir', p: 'aille ailles aille aillons aillez aillent', f: 'aillir', ps: ['aill', 'i'], pp: 'ailli' },
    'maudire': { root: 'maudire', p: 'maudis maudis maudit maudissons maudissez maudissent', f: 'maudir', ps: ['maud', 'i'], pp: 'maudit' },
    'croître': { root: 'croître', p: 'crois crois croît croissons croissez croissent', f: 'croîtr', ps: ['cr', 'u'], pp: 'cru' },
    'pourvoir':{ root: 'pourvoir', p: 'pourvois pourvois pourvoit pourvoyons pourvoyez pourvoient', f: 'pourvoir', ps: ['pourv', 'u'], pp: 'pourvu' },
    'clure2':  { root: 'clure', p: 'clus clus clut cluons cluez cluent', f: 'clur', ps: ['cl', 'u'], pp: 'clus' },
    'haïr':    { root: 'haïr', p: 'hais hais hait haïssons haïssez haïssent', f: 'haïr', ps: ['ha', 'ï'], pp: 'haï' },
    'vaincre': { root: 'vaincre', p: 'vaincs vaincs vainc vainquons vainquez vainquent', f: 'vaincr', ps: ['vainqu', 'i'], pp: 'vaincu' }
  };

  /* verbe → modèle (3e groupe et irréguliers connus) */
  var V3 = {};
  function add(model, list) { sp(list).forEach(function (v) { V3[v] = model; }); }
  add('être', 'être'); add('avoir', 'avoir'); add('aller', 'aller');
  add('faire', 'faire défaire refaire satisfaire'); add('dire', 'dire redire'); add('dire2', 'interdire prédire contredire médire');
  add('pouvoir', 'pouvoir'); add('vouloir', 'vouloir'); add('savoir', 'savoir'); add('devoir', 'devoir');
  add('enir', 'venir devenir revenir parvenir intervenir prévenir convenir se_souvenir souvenir survenir tenir obtenir retenir appartenir contenir maintenir soutenir entretenir détenir');
  add('prendre', 'prendre apprendre comprendre reprendre surprendre entreprendre');
  add('mettre', 'mettre permettre promettre admettre remettre transmettre commettre soumettre');
  add('voir', 'voir revoir entrevoir'); add('prévoir', 'prévoir');
  add('croire', 'croire'); add('boire', 'boire'); add('lire', 'lire relire élire');
  add('crire', 'écrire décrire inscrire réécrire prescrire');
  add('aître', 'connaître reconnaître paraître apparaître disparaître');
  add('naître', 'naître renaître');
  add('tir', 'partir repartir sortir ressortir sentir ressentir mentir consentir');
  add('mir', 'dormir endormir rendormir'); add('vir', 'servir desservir');
  add('rir', 'ouvrir rouvrir couvrir découvrir recouvrir offrir souffrir');
  add('courir', 'courir parcourir accourir secourir recourir'); add('mourir', 'mourir');
  add('cevoir', 'recevoir apercevoir décevoir concevoir');
  add('vivre', 'vivre revivre survivre'); add('suivre', 'suivre poursuivre');
  add('uire', 'conduire construire détruire traduire produire réduire introduire cuire séduire reconstruire reproduire');
  add('plaire', 'plaire déplaire'); add('taire', 'taire');
  add('falloir', 'falloir'); add('pleuvoir', 'pleuvoir'); add('asseoir', 'asseoir');
  add('rire', 'rire sourire');
  add('ndre', 'craindre plaindre peindre éteindre atteindre joindre rejoindre teindre');
  add('dre', 'attendre rendre vendre entendre répondre descendre redescendre perdre défendre mordre tondre fondre pendre dépendre correspondre confondre détendre étendre prétendre tendre suspendre revendre');
  add('battre', 'battre combattre débattre abattre'); add('rompre', 'rompre interrompre corrompre');
  add('cueillir', 'cueillir accueillir recueillir'); add('fuir', 'fuir enfuir');
  add('traire', 'traire soustraire extraire distraire abstraire'); add('soudre', 'résoudre'); add('soudre2', 'dissoudre absoudre');
  add('coudre', 'coudre recoudre découdre'); add('moudre', 'moudre'); add('mouvoir', 'émouvoir promouvoir');
  add('suffire', 'suffire'); add('uire2', 'nuire luire reluire'); add('bouillir', 'bouillir'); add('vêtir', 'vêtir revêtir dévêtir');
  add('aillir', 'assaillir tressaillir défaillir'); add('maudire', 'maudire'); add('croître', 'accroître décroître'); add('pourvoir', 'pourvoir');
  add('clure2', 'inclure occlure'); add('haïr', 'haïr');
  add('prendre', 'désapprendre méprendre éprendre'); add('mettre', 'démettre omettre compromettre');
  add('enir', 'provenir subvenir contrevenir circonvenir abstenir'); add('faire', 'contrefaire'); add('dire2', 'dédire');
  add('crire', 'transcrire souscrire proscrire circonscrire');
  add('uire', 'déduire enduire induire instruire éconduire reconduire recuire');
  add('ndre', 'astreindre contraindre enfreindre feindre geindre restreindre dépeindre repeindre déteindre adjoindre disjoindre enjoindre');
  add('dre', 'répandre épandre fendre condescendre sous-entendre distendre appendre morfondre refondre pondre reperdre démordre tordre détordre retordre');
  add('aître', 'méconnaître comparaître transparaître reparaître'); add('tir', 'démentir pressentir'); add('vir', 'resservir');
  add('rir', 'entrouvrir'); add('courir', 'concourir discourir encourir'); add('battre', 'rabattre ébattre');
  add('plaire', 'complaire'); add('quérir', 'requérir enquérir'); add('fuir', 'enfuir'); add('asseoir', 'rasseoir');
  add('valoir', 'valoir équivaloir revaloir'); add('quérir', 'acquérir conquérir'); add('clure', 'conclure exclure'); add('vaincre', 'vaincre convaincre');

  var AUX_ETRE = {};
  sp('aller venir devenir revenir parvenir intervenir survenir provenir arriver partir repartir sortir ressortir entrer rentrer monter remonter descendre redescendre naître renaître mourir rester tomber retomber retourner décéder passer repasser').forEach(function (v) { AUX_ETRE[v] = 1; });
  var AUX_BOTH = { 'passer': 1, 'repasser': 1 };

  var GROUP2 = {};
  sp('finir choisir réussir réfléchir grandir grossir maigrir obéir désobéir punir remplir rougir vieillir bâtir agir applaudir avertir établir guérir nourrir ralentir saisir salir unir réunir investir envahir fournir garantir accomplir atterrir blanchir brunir définir démolir enrichir épanouir frémir gémir jaillir mincir mûrir noircir pâlir polir rajeunir rétablir rôtir trahir vernir élargir approfondir aboutir affaiblir alourdir amincir appauvrir convertir divertir embellir endormir_ fleurir franchir haïr_ intervertir jaunir pourrir raccourcir rafraîchir ravir resplendir subir surgir verdir vomir').forEach(function (v) { if (v.slice(-1) !== '_') GROUP2[v] = 1; });

  /* Verbes en -er à « è » (et non consonne double) */
  var EGRAVE = {};
  sp('acheter racheter geler dégeler congeler surgeler peler modeler harceler ciseler marteler haleter crocheter fureter démanteler déceler receler celer').forEach(function (v) { EGRAVE[v] = 1; });

  /* Quelques verbes en -er courants pour la liste de suggestions */
  var COMMON_ER = sp('parler aimer adorer détester habiter travailler regarder écouter jouer chercher trouver donner arriver entrer rentrer rester tomber monter retourner passer penser demander montrer porter laisser apporter oublier étudier chanter danser marcher nager cuisiner préparer commander fermer allumer visiter téléphoner continuer commencer manger voyager nager changer ranger partager bouger corriger acheter appeler jeter lever amener emmener mener promener enlever préférer espérer répéter compléter célébrer payer essayer envoyer nettoyer employer ennuyer essuyer tutoyer vouvoyer laver habiller coucher réveiller dépêcher reposer amuser intéresser inquiéter brosser maquiller doucher raser excuser souvenir_ rencontrer raconter expliquer présenter quitter tourner traverser garder gagner dessiner fumer neiger pleurer rêver sembler tenter utiliser décider accepter refuser aider inviter remercier crier compter coûter durer garer louer réserver');
  COMMON_ER = COMMON_ER.filter(function (v) { return v.slice(-1) !== '_'; });
  var LEX = G.CONJ_LEXIQUE || {};
  if (LEX.er) sp(LEX.er).forEach(function (v) { if (/er$/.test(v) && !V3[v] && COMMON_ER.indexOf(v) < 0) COMMON_ER.push(v); });
  if (LEX.ir) sp(LEX.ir).forEach(function (v) { if (/ir$/.test(v) && !V3[v]) GROUP2[v] = 1; });

  /* ---------- Analyse de l'infinitif ---------- */
  function clean(s) {
    return String(s || '').toLowerCase().replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  }
  function parse(raw) {
    var s = clean(raw), pron = false;
    if (/^se /.test(s)) { pron = true; s = s.slice(3); }
    else if (/^s'/.test(s)) { pron = true; s = s.slice(2).trim(); }
    var key = s;
    var info = { input: clean(raw), inf: s, pron: pron, ok: false, kind: '', aux: 'avoir', auxAlt: null };
    if (!s || /[^a-zàâäéèêëîïôöùûüçœæ\-]/.test(s)) return info;
    if (pron && s === 'souvenir') key = 'se_souvenir';
    if (V3[s] || V3[key]) { info.ok = true; info.kind = 'irr'; info.model = V3[s] || V3[key]; }
    else if (GROUP2[s]) { info.ok = true; info.kind = 'g2'; }
    else if (/er$/.test(s) && s.length > 2) { info.ok = true; info.kind = 'er'; }
    else if (/ir$/.test(s) && s.length > 3) { info.ok = true; info.kind = 'g2'; info.guess = true; }
    if (info.ok) {
      if (pron) info.aux = 'être';
      else if (AUX_ETRE[s]) { info.aux = 'être'; if (AUX_BOTH[s]) info.auxAlt = 'avoir'; }
      var m = info.model && IRR[info.model];
      info.impers = !!(m && m.impers);
      info.noImp = !!(m && m.noImp);
    }
    return info;
  }

  /* ---------- Formes simples ---------- */
  var END_FUT = sp('ai as a ons ez ont'), END_IMPF = sp('ais ais ait ions iez aient');
  var PS_END = { a: sp('ai as a âmes âtes èrent'), i: sp('is is it îmes îtes irent'), u: sp('us us ut ûmes ûtes urent'), 'in': sp('ins ins int înmes întes inrent'), 'ï': sp('ïs ïs ït ïmes ïtes ïrent') };
  function uniq(a) { var o = [], h = {}; a.forEach(function (x) { if (x != null && !h[x]) { h[x] = 1; o.push(x); } }); return o; }
  function cross(stems, end) { return uniq(stems.map(function (s) { return s + end; })); }

  function simpleER(inf) {
    var st = inf.slice(0, -2), rule = null;
    if (/[ou]yer$/.test(inf)) rule = 'yi';
    else if (/ayer$/.test(inf)) rule = 'ay';
    else if (/e[lt]er$/.test(inf)) rule = EGRAVE[inf] ? 'grave' : 'double';
    else if (/e[bcdfghjklmnpqrstvz]er$/.test(inf)) rule = 'grave';
    else if (/é([bcdfghjklmnpqrstvz]|[bcdfgptv][rl]|ch|gn|qu)er$/.test(inf)) rule = 'aigu';
    function mute(s) {
      switch (rule) {
        case 'yi': return [s.replace(/y$/, 'i')];
        case 'ay': return [s.replace(/y$/, 'i'), s];
        case 'double': return [s + s.slice(-1)];
        case 'grave': return [s.replace(/e([^e]*)$/, 'è$1')];
        case 'aigu': return [s.replace(/é([^é]*)$/, 'è$1')];
      }
      return [s];
    }
    function ca(s, end) {
      if (/^[aoâ]/.test(end)) { if (/c$/.test(s)) return s.slice(0, -1) + 'ç'; if (/g$/.test(s)) return s + 'e'; }
      return s;
    }
    var R = { pres: [], impf: [], fut: [], cond: [], subj: [], ps: [] };
    sp('e es e ons ez ent').forEach(function (e, k) {
      R.pres.push(k !== 3 && k !== 4 ? cross(mute(st), e) : [ca(st, e) + e]);
    });
    END_IMPF.forEach(function (e) { R.impf.push([ca(st, e) + e]); });
    var F;
    if (inf === 'envoyer' || inf === 'renvoyer') F = [inf.slice(0, -5) + 'verr'];
    else if (rule === 'aigu') F = [st + 'er', mute(st)[0] + 'er'];
    else if (rule) F = mute(st).map(function (s) { return s + 'er'; });
    else F = [st + 'er'];
    END_FUT.forEach(function (e) { R.fut.push(cross(F, e)); });
    END_IMPF.forEach(function (e) { R.cond.push(cross(F, e)); });
    sp('e es e ions iez ent').forEach(function (e) { R.subj.push(/^e/.test(e) ? cross(mute(st), e) : [st + e]); });
    PS_END.a.forEach(function (e) { R.ps.push([ca(st, e) + e]); });
    R.imp = [R.pres[1].map(function (x) { return x.replace(/s$/, ''); }), R.pres[3], R.pres[4]];
    R.pp = st + 'é';
    return R;
  }

  function simpleG2(inf) {
    var st = inf.slice(0, -2), R = { pres: [], impf: [], fut: [], cond: [], subj: [], ps: [] };
    sp('is is it issons issez issent').forEach(function (e) { R.pres.push([st + e]); });
    END_IMPF.forEach(function (e) { R.impf.push([st + 'iss' + e]); });
    END_FUT.forEach(function (e) { R.fut.push([inf + e]); });
    END_IMPF.forEach(function (e) { R.cond.push([inf + e]); });
    sp('e es e ions iez ent').forEach(function (e) { R.subj.push([st + 'iss' + e]); });
    PS_END.i.forEach(function (e) { R.ps.push([st + e]); });
    R.imp = [R.pres[1], R.pres[3], R.pres[4]];
    R.pp = st + 'i';
    return R;
  }

  function simpleIRR(inf, M) {
    var pre = inf.slice(0, inf.length - M.root.length);
    var P = sp(M.p).map(function (x) { return x === '-' ? null : pre + x; });
    var istem = M.i != null ? pre + M.i : (P[3] || '').replace(/ons$/, '');
    var F = pre + M.f;
    var R = { pres: P.map(function (x) { return x ? [x] : null; }), impf: [], fut: [], cond: [], subj: [], ps: [] };
    END_IMPF.forEach(function (e) { R.impf.push([istem + e]); });
    END_FUT.forEach(function (e) { R.fut.push([F + e]); });
    END_IMPF.forEach(function (e) { R.cond.push([F + e]); });
    if (M.s) R.subj = sp(M.s).map(function (x) { return [pre + x]; });
    else {
      var s1 = M.s1 != null ? pre + M.s1 : (P[5] || '').replace(/ent$/, '');
      var s2 = M.s2 != null ? pre + M.s2 : istem;
      R.subj = [[s1 + 'e'], [s1 + 'es'], [s1 + 'e'], [s2 + 'ions'], [s2 + 'iez'], [s1 + 'ent']];
    }
    if (M.ps) { var pst = pre + M.ps[0]; PS_END[M.ps[1]].forEach(function (e) { R.ps.push([pst + e]); }); }
    else R.ps = [null, null, null, null, null, null];
    if (M.impers) ['impf', 'fut', 'cond', 'subj', 'ps'].forEach(function (t) { R[t] = R[t].map(function (x, k) { return k === 2 ? x : null; }); });
    if (M.noImp) R.imp = [null, null, null];
    else if (M.imp) R.imp = sp(M.imp).map(function (x) { return [pre + x]; });
    else R.imp = [[P[1].replace(/es$/, 'e')], [P[3]], [P[4]]];
    R.pp = pre + M.pp;
    return R;
  }

  var cache = {};
  function simple(info) {
    var k = info.kind + ':' + info.inf;
    if (cache[k]) return cache[k];
    var R = info.kind === 'irr' ? simpleIRR(info.inf, IRR[info.model]) : info.kind === 'g2' ? simpleG2(info.inf) : simpleER(info.inf);
    cache[k] = R;
    return R;
  }

  /* ---------- Assemblage ---------- */
  var REFL = ['me', 'te', 'se', 'nous', 'vous', 'se'];
  var IMP_REFL = ['toi', 'nous', 'vous'];
  function withRefl(k, word) {
    var r = REFL[k];
    if ((r === 'me' || r === 'te' || r === 'se') && startsVowel(word)) return r.charAt(0) + "'" + word;
    return r + ' ' + word;
  }
  function agree(pp, fem, plur) {
    var b = pp + (fem ? 'e' : '');
    if (plur && !/[sx]$/.test(b)) b += 's';
    return b;
  }
  function ppVariants(pp, k, fem) {
    // je/tu : sg ; vous : sg ou pl ; nous/ils : pl
    var plur = k >= 3;
    var out = [agree(pp, fem, plur)];
    if (k === 4) out.push(agree(pp, fem, false));
    return out;
  }
  var AUX_TENSE = { pc: 'pres', pqp: 'impf', fant: 'fut', condp: 'cond', subjp: 'subj' };
  var SIMPLE = { pres: 1, impf: 1, fut: 1, cond: 1, subj: 1, ps: 1 };
  var AV = null, ET = null, AL = null, VE = null;

  function table(raw, tense) {
    var info = typeof raw === 'string' ? parse(raw) : raw;
    if (!info.ok) return null;
    var R = simple(info);
    var out = [null, null, null, null, null, null];
    var persons = info.impers ? [2] : [0, 1, 2, 3, 4, 5];
    if (SIMPLE[tense]) {
      persons.forEach(function (k) {
        var f = R[tense][k]; if (!f) return;
        var a = info.pron ? f.map(function (x) { return withRefl(k, x); }) : f.slice();
        out[k] = { m: a, f: a };
      });
    } else if (AUX_TENSE[tense]) {
      AV = AV || simple(parse('avoir')); ET = ET || simple(parse('être'));
      var at = AUX_TENSE[tense];
      persons.forEach(function (k) {
        var res = { m: [], f: [] };
        var auxes = [info.aux]; if (info.auxAlt) auxes.push(info.auxAlt);
        auxes.forEach(function (aux) {
          var A = (aux === 'être' ? ET : AV)[at][k][0];
          if (aux === 'être') {
            ppVariants(R.pp, k, false).forEach(function (p) { res.m.push(info.pron ? withRefl(k, A) + ' ' + p : A + ' ' + p); });
            ppVariants(R.pp, k, true).forEach(function (p) { res.f.push(info.pron ? withRefl(k, A) + ' ' + p : A + ' ' + p); });
          } else { res.m.push(A + ' ' + R.pp); res.f.push(A + ' ' + R.pp); }
        });
        // « on » / il impersonnel : pas de variante féminine pour falloir/pleuvoir
        res.m = uniq(res.m); res.f = uniq(res.f);
        out[k] = res;
      });
    } else if (tense === 'fproche' || tense === 'precent') {
      var B = tense === 'fproche' ? (AL = AL || simple(parse('aller'))) : (VE = VE || simple(parse('venir')));
      persons.forEach(function (k) {
        var v = B.pres[k][0], inf = info.inf, rest;
        rest = info.pron ? withRefl(k, inf) : inf;
        if (tense === 'precent') rest = (startsVowel(rest) ? "d'" : 'de ') + rest;
        var a = [v + ' ' + rest];
        out[k] = { m: a, f: a };
      });
    } else if (tense === 'imp') {
      if (info.impers || info.noImp) return out;
      [1, 3, 4].forEach(function (k, j) {
        var f = R.imp[j]; if (!f) return;
        var a = info.pron ? f.map(function (x) { return x + '-' + IMP_REFL[j]; }) : f.slice();
        out[k] = { m: a, f: a };
      });
    }
    return out;
  }

  /* Pronom sujet affiché devant la réponse */
  var SUBJ = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];
  var SUBJ_F = ['je', 'tu', 'elle', 'nous', 'vous', 'elles'];
  function subject(k, answer, opts) {
    opts = opts || {};
    var s;
    if (opts.impers) s = 'il';
    else if (opts.both && k === 2) s = 'il / elle';
    else if (opts.both && k === 5) s = 'ils / elles';
    else s = opts.fem ? SUBJ_F[k] : SUBJ[k];
    if (k === 0 && answer && startsVowel(answer)) s = "j'";
    if (opts.subj) s = (startsVowel(s) ? "qu'" : 'que ') + s;
    return s;
  }

  /* ---------- Vérification d'une réponse ---------- */
  function norm(s) {
    return clean(s).replace(/\s*'\s*/g, "'").replace(/\s*-\s*/g, '-').replace(/[.!?;,]+$/, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  }
  function bare(s) { return norm(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function joinSubj(subj, ans) { return /'$/.test(subj) ? subj + ans : subj + ' ' + ans; }
  /* renvoie 'ok' | 'accent' | 'faux' */
  function check(input, answers, subj) {
    var n = norm(input); if (!n) return 'faux';
    var subs = [];
    (Array.isArray(subj) ? subj : (subj || '').split(' / ')).forEach(function (x) {
      x = x.trim(); if (!x) return;
      subs.push(x);
      if (/^qu'/.test(x)) subs.push(x.slice(3)); else if (/^que /.test(x)) subs.push(x.slice(4));
    });
    if (subs.indexOf('il') >= 0) subs.push('on');
    var cands = [];
    answers.forEach(function (a) { cands.push(a); subs.forEach(function (s) { cands.push(joinSubj(s, a)); }); });
    var i;
    for (i = 0; i < cands.length; i++) if (norm(cands[i]) === n) return 'ok';
    var b = bare(input);
    for (i = 0; i < cands.length; i++) if (bare(cands[i]) === b) return 'accent';
    return 'faux';
  }

  function suggestions() {
    return Object.keys(V3).filter(function (v) { return v.indexOf('_') < 0; })
      .concat(Object.keys(GROUP2)).concat(COMMON_ER)
      .concat(sp('se_lever se_laver s\'habiller se_coucher se_réveiller s\'appeler se_promener se_dépêcher se_reposer s\'amuser se_souvenir s\'asseoir se_brosser se_doucher s\'intéresser se_taire s\'endormir s\'excuser').map(function (v) { return v.replace('_', ' '); }))
      .sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }

  function isListed(v) { v = clean(v); return !!(V3[v] || GROUP2[v] || COMMON_ER.indexOf(v) >= 0); }

  G.Conj = { isListed: isListed, TENSES: TENSES, parse: parse, table: table, subject: subject, check: check, norm: norm, startsVowel: startsVowel, suggestions: suggestions };
})(window);
