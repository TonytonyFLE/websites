// Zone « Personnaliser ». Réglages gardés dans ce navigateur, ou transmis par l'adresse (?look=…).
(() => {
  const root = document.documentElement, KEY = 'sepi-look', LOGO = 'sepi-logo';
  // [code, nom, couleur principale, fond des grandes zones]
  const BLUE = [
    ['cobalt', 'Cobalt uni', '#1240D6', '#1240D6'],
    ['profond', 'Cobalt profond', '#1240D6', 'linear-gradient(135deg,#0A2A9E,#1549EA)'],
    ['nuit', 'Nuit électrique', '#1D3FD0', 'linear-gradient(120deg,#07163F 15%,#1D3FD0)'],
    ['halo', 'Halo', '#1A46D8', 'radial-gradient(circle at 82% 12%,#2B62F0,#0F2FB0 62%)'],
    ['ocean', 'Océan', '#0B5CA8', 'linear-gradient(135deg,#0B3C8C,#0B74B3)'],
    ['indigo', 'Indigo', '#2A3AC8', 'linear-gradient(135deg,#2A1FA8,#1756E0)'],
    ['foret', 'Bleu vers vert', '#0F3FC4', 'linear-gradient(115deg,#0F3FC4 30%,#0B7A6B)'],
    ['actuel', 'Bleu actuel', '#1E3A5F', '#1E3A5F']];
  const GREEN = [['vif', 'Vif', '#7BE066'], ['logo', 'Proche logo', '#6CCB57'], ['menthe', 'Menthe', '#6EE7C0'], ['citron', 'Citron', '#C6EE4F']];
  const S = 'system-ui,sans-serif';
  const FONT = [['schibsted', 'Schibsted', `'Schibsted Grotesk',${S}`], ['nunito', 'Nunito (actuelle)', `Nunito,${S}`], ['inter', 'Inter', `Inter,${S}`], ['manrope', 'Manrope', `Manrope,${S}`],
    ['space', 'Space Grotesk', `Inter,${S}`, `'Space Grotesk',${S}`, 700], ['plex', 'IBM Plex Sans', `'IBM Plex Sans',${S}`, null, 700], ['serif', 'Serif + Inter', `Inter,${S}`, `'Source Serif 4',Georgia,serif`, 700]];
  const HERO = [['side', 'Image à droite'], ['left', 'Image à gauche'], ['center', 'Centré']];
  const SEC = [['alt', 'Alternées'], ['left', 'Texte à gauche'], ['right', 'Image à gauche'], ['stack', 'Empilées']];
  const HEAD = [['auto', 'Bleu, puis blanc'], ['white', 'Toujours blanc'], ['blue', 'Toujours bleu']];
  const ROUND = [['droit', 'Droits', 0], ['doux', 'Doux', 1], ['rond', 'Ronds', 1.8]];
  const SPACE = [['serre', 'Compact', .62], ['normal', 'Normal', 1], ['aere', 'Aéré', 1.35]];
  const SETS = { blue: BLUE, green: GREEN, font: FONT, hero: HERO, sec: SEC, head: HEAD, round: ROUND, space: SPACE };
  const ORDER = Object.keys(SETS);
  const BASE = { blue: 'cobalt', green: 'vif', font: 'schibsted', hero: 'side', sec: 'alt', head: 'auto', round: 'doux', space: 'normal' };
  const LOOKS = [['Proposition', {}],
    ['Proche de l’actuel', { blue: 'actuel', green: 'logo', font: 'nunito', head: 'blue', round: 'droit' }],
    ['Électrique', { blue: 'nuit', green: 'citron', font: 'space', round: 'rond' }],
    ['Éditorial', { blue: 'ocean', green: 'menthe', font: 'serif', hero: 'left', head: 'white', round: 'droit', space: 'aere' }],
    ['Accueillant', { blue: 'halo', green: 'vif', font: 'manrope', hero: 'center', round: 'rond' }],
    ['Technique', { blue: 'foret', green: 'menthe', font: 'plex', sec: 'left', round: 'droit', space: 'serre' }]];

  const get = (k, c) => SETS[k].find((o) => o[0] === c);
  const CUSTOM = /^x([0-9a-f]{6})-([0-9a-f]{6})-(\d{1,3})$/i;
  const code = (s) => ORDER.map((k) => s[k]).join('.');
  const parse = (t) => {
    const p = String(t || '').split('.'), s = { ...BASE };
    ORDER.forEach((k, i) => { if (p[i] && (get(k, p[i]) || (k === 'blue' && CUSTOM.test(p[i])))) s[k] = p[i]; });
    return s;
  };
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const keep = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
  const url = new URL(location.href), given = url.searchParams.get('look');
  let state = parse(given || read(KEY));
  if (given) keep(KEY, code(state));

  const apply = () => {
    const m = state.blue.match(CUSTOM), b = get('blue', state.blue), f = get('font', state.font), css = root.style;
    css.setProperty('--blue', m ? '#' + m[1] : b[2]);
    css.setProperty('--hero', m ? (m[1] === m[2] ? '#' + m[1] : `linear-gradient(${m[3]}deg,#${m[1]},#${m[2]})`) : b[3]);
    css.setProperty('--green', get('green', state.green)[2]);
    css.setProperty('--font', f[2]);
    css.setProperty('--fonth', f[3] || f[2]);
    css.setProperty('--hw', f[4] || 800);
    css.setProperty('--r', get('round', state.round)[2]);
    css.setProperty('--sp', get('space', state.space)[2]);
    ['hero', 'sec', 'head'].forEach((k) => { root.dataset[k] = state[k]; });
  };
  apply();

  document.addEventListener('DOMContentLoaded', () => {
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
    const updates = [];
    const refresh = () => { apply(); updates.forEach((f) => f()); };
    const set = (s) => { state = { ...state, ...s }; keep(KEY, code(state)); say.textContent = ''; refresh(); };
    const group = (title, key, cls = '', look) => {
      const box = el('div', { className: 'g ' + cls });
      SETS[key].forEach((o) => {
        const btn = el('button', { type: 'button', className: 'o', onclick: () => set({ [key]: o[0] }) });
        if (look) look(btn, o);
        btn.append(o[1]);
        updates.push(() => btn.setAttribute('aria-pressed', state[key] === o[0]));
        box.append(btn);
      });
      return el('fieldset', {}, el('legend', { textContent: title }), box);
    };
    const swatch = (i) => (btn, o) => { const s = el('i'); s.style.background = o[i]; btn.append(s); };
    const say = el('p');
    say.setAttribute('role', 'status');

    // Styles tout prêts
    const looks = el('div', { className: 'g' });
    LOOKS.forEach(([n, s]) => {
      const full = { ...BASE, ...s }, btn = el('button', { type: 'button', className: 'o', onclick: () => set(full) }), sw = el('i');
      sw.style.background = get('blue', full.blue)[3];
      sw.style.borderRight = '26px solid ' + get('green', full.green)[2];
      btn.append(sw, n);
      updates.push(() => btn.setAttribute('aria-pressed', code(state) === code(full)));
      looks.append(btn);
    });

    // Dégradé libre
    const c1 = el('input', { type: 'color' }), c2 = el('input', { type: 'color' }), ang = el('input', { type: 'range', min: 0, max: 360, step: 5, value: 135 }), low = el('p', { className: 'warn2' });
    const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const free = () => set({ blue: `x${c1.value.slice(1)}-${c2.value.slice(1)}-${ang.value}` });
    [c1, c2, ang].forEach((x) => x.addEventListener('input', free));
    updates.push(() => {
      const m = state.blue.match(CUSTOM), b = get('blue', state.blue);
      const hex = m ? [m[1], m[2]].map((x) => '#' + x) : (b[3].match(/#[0-9A-F]{6}/gi) || [b[2]]);
      if (document.activeElement !== c1) c1.value = hex[0].toLowerCase();
      if (document.activeElement !== c2) c2.value = hex[hex.length - 1].toLowerCase();
      if (m) ang.value = m[3];
      low.textContent = [c1.value, c2.value].some((h) => 1.05 / (lum(h) + .05) < 4.5) ? 'Couleur trop claire : le texte blanc devient difficile à lire.' : '';
    });
    const blues = group('Bleu et dégradés', 'blue', '', swatch(3));
    blues.append(el('div', { className: 'row' }, el('label', {}, 'Début', c1), el('label', {}, 'Fin', c2), el('label', {}, 'Angle', ang)), low);

    // Logo : reste dans ce navigateur
    const file = el('input', { type: 'file', accept: 'image/png,image/svg+xml,image/webp,image/jpeg' }), note = el('p', { textContent: 'Le fichier reste dans ce navigateur : il n’est ni envoyé, ni inclus dans le lien.' });
    file.setAttribute('aria-label', 'Fichier du logo');
    const brand = document.querySelector('.brand'), plain = brand.innerHTML;
    const logo = (src) => {
      brand.innerHTML = plain;
      if (src) brand.replaceChildren(el('img', { src, alt: 'SEPI' }));
      drop.hidden = !src;
    };
    const drop = el('button', { type: 'button', className: 'x', textContent: 'Retirer le logo', onclick: () => { keep(LOGO, null); file.value = ''; logo(null); } });
    file.addEventListener('change', () => {
      const f = file.files[0];
      if (!f) return;
      if (!f.type.startsWith('image/')) { note.textContent = 'Choisis une image PNG, SVG, WebP ou JPEG.'; return; }
      const r = new FileReader();
      r.onload = () => { logo(r.result); note.textContent = keep(LOGO, r.result) ? 'Logo ajouté sur toutes les pages, dans ce navigateur.' : 'Image trop lourde pour être gardée : elle disparaîtra en changeant de page.'; };
      r.readAsDataURL(f);
    });
    const saved = read(LOGO);
    logo(saved && saved.startsWith('data:image/') ? saved : null);

    const rnd = (a) => a[Math.floor(Math.random() * a.length)][0];
    const panel = el('aside', { id: 'pz', hidden: true },
      el('header', {}, el('h2', { textContent: 'Personnaliser' }), el('button', { type: 'button', className: 'x', textContent: 'Fermer', onclick: () => show(false) })),
      el('div', { className: 'in' },
        el('fieldset', {}, el('legend', { textContent: 'Styles tout prêts' }), looks), blues,
        group('Couleur des boutons', 'green', 'c4', swatch(2)),
        group('Police', 'font', '', (btn, o) => { const t = el('b', { textContent: 'Aa 1,300' }); t.style.fontFamily = o[3] || o[2]; btn.append(t); }),
        group('Haut de page', 'hero', 'c3'), group('Sections texte et image', 'sec'), group('Bandeau du menu', 'head', 'c3'),
        group('Coins', 'round', 'c3'), group('Espacement', 'space', 'c3'),
        el('fieldset', {}, el('legend', { textContent: 'Logo' }), file, note, drop)),
      el('footer', {}, el('button', { type: 'button', className: 'm', textContent: 'Copier le lien de ce réglage', onclick: async () => {
        const u = new URL(location.href);
        u.hash = '';
        u.searchParams.set('look', code(state));
        try { await navigator.clipboard.writeText(u.href); say.textContent = 'Lien copié.'; } catch { prompt('Copie ce lien :', u.href); }
      } }), el('button', { type: 'button', textContent: 'Surprends-moi', onclick: () => set(Object.fromEntries(ORDER.map((k) => [k, rnd(SETS[k])]))) }),
      el('button', { type: 'button', textContent: 'Réinitialiser', onclick: () => set(BASE) }), say));
    panel.setAttribute('aria-label', 'Personnaliser la maquette');
    panel.lang = 'fr';
    const opener = el('button', { id: 'pz-open', type: 'button', textContent: 'Personnaliser', lang: 'fr', onclick: () => show(true) });
    const show = (on) => {
      panel.hidden = !on; opener.hidden = on;
      root.classList.toggle('pz-on', on);
      (on ? panel.querySelector('.x') : opener).focus({ preventScroll: true });
      try { sessionStorage.setItem('sepi-pz', on ? 1 : ''); } catch {}
    };
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); } });
    document.body.append(opener, panel);
    refresh();
    try { if (sessionStorage.getItem('sepi-pz')) { panel.hidden = false; opener.hidden = true; root.classList.add('pz-on'); } } catch {}
    if (given) { url.searchParams.delete('look'); history.replaceState(null, '', url); }
  });
})();
