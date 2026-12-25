// Exemples interactifs de la page Platform. Toutes les entreprises sont fictives.
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const pct = (v, d = 2) => v.toFixed(d) + '%';
  const num = (v) => v.toLocaleString('en-US');

  // Catalogue
  const cat = [['Company A', 'XX0000000001', 'Sector X', '1.90%', '12 of 60'], ['Company B', 'XX0000000002', 'Sector X', '3.90%', '26 of 60'],
    ['Company X', 'XX0000000024', 'Sector X', '16.80%', '52 of 60'], ['Company G', 'XX0000000007', 'Sector R', '2.35%', '22 of 60'],
    ['Company H', 'XX0000000008', 'Sector S'], ['Company I', 'XX0000000009', 'Sector T', '0.95%', '20 of 60'],
    ['Company J', 'XX0000000010', 'Sector X'], ['Company K', 'XX0000000011', 'Sector R', '5.75%', '43 of 60']];
  const q = $('#cat-q'), sel = $('#cat-s');
  const find = () => {
    const t = q.value.trim().toLowerCase();
    const hit = cat.filter((c) => (!sel.value || c[2] === sel.value) && (c[0] + ' ' + c[1]).toLowerCase().includes(t));
    $('#cat').replaceChildren(...hit.map((c) => el('li', '', el('b', '', c[0]), el('span', 'v', c[3] || 'Not ranked'),
      el('span', 'pg', c[1] + ', ' + c[2]), el('span', 'pg', c[4] ? 'rank ' + c[4] : ''))));
    $('#cat-n').textContent = hit.length ? `${hit.length} of ${cat.length} companies` : 'No company matches. Try another name or sector.';
  };
  q.addEventListener('input', find);
  sel.addEventListener('change', find);
  find();

  // Classement : [nom, pression, [points, rang] par secteur, Europe, monde]
  const rank = [['Company L', '1.10%', [141, '5 / 60'], [86, '234 / 900'], [78, '352 / 1,300']], ['Company A', '1.90%', [86, '12 / 60'], [31, '370 / 900'], [23, '573 / 1,300']],
    ['Company B', '3.90%', [14, '26 / 60'], [-41, '549 / 900'], [-49, '819 / 1,300']], ['Company O', '5.10%', [-13, '33 / 60'], [-67, '612 / 900'], [-75, '897 / 1,300']],
    ['Company M', '8.20%', [-60, '42 / 60'], [-115, '698 / 900'], [-123, '1,021 / 1,300']], ['Company X', '16.80%', [-132, '52 / 60'], [-187, '801 / 900'], [-195, '1,164 / 1,300']],
    ['Company C', '19.50%', [-147, '54 / 60'], null, [-209, '1,177 / 1,300']]];
  const seg = [...document.querySelectorAll('.seg button')];
  const table = (g) => {
    seg.forEach((b, i) => b.setAttribute('aria-pressed', i === g));
    $('#rank').replaceChildren(...rank.map((r) => {
      const v = r[2 + g], th = el('th', '', r[0]);
      th.scope = 'row';
      return el('tr', r[0] === 'Company X' ? 'me' : '', th, el('td', '', r[1]),
        el('td', v ? (v[0] > 0 ? 'pos' : 'neg') : '', v ? (v[0] > 0 ? '+' : '−') + Math.abs(v[0]) : '–'), el('td', '', v ? v[1] : 'outside Europe'));
    }));
  };
  seg.forEach((b, i) => b.addEventListener('click', () => table(i)));
  table(0);

  // Pairs, un indicateur à la fois. Un tableau [valeur, 1] = valeur partielle.
  const four = (a, b, x, c) => [['Company A', a], ['Company B', b], ['Company X', x], ['Company C', c]];
  const inds = [
    ['Scope 1', 'tCO₂e', 1000, [['Company A', 120], ['Company L', 310], ['Company B', 540], ['Company O', 690], ['Company P', 820], ['Company M', 1000], ['Company X', 1872], ['Company C', 2250], ['Company D', 2900], ['Company E', 4600], ['Company F', 9800], ['Company N', [3150, 1]]]],
    ['Scope 2, market-based', 'tCO₂e', 60, four(22, 48, [160, 1], 150)], ['Scope 3', 'tCO₂e', 1300, four(640, 1300, 2943, 2100)],
    ['Energy', 'MWh', 2600, four(980, 1900, 5400, 6400)], ['Water consumption', 'm³', 1500, four(410, 1500, null, 4700)],
    ['Hazardous waste', 't', 3, four(1.1, 2.4, 7.09, 8.4)], ['Non-hazardous waste', 't', 90, four(38, null, 221, 260)]];
  const pick = $('#ind');
  inds.forEach((d, i) => pick.append(new Option(d[0], i)));
  const HATCH = 'repeating-linear-gradient(45deg,#7C89A6 0 4px,#fff 4px 8px)';
  const chart = () => {
    const [, unit, med, rows] = inds[pick.value];
    const max = Math.max(...rows.map(([, v]) => (Array.isArray(v) ? v[0] : v || 0)));
    $('#bars').replaceChildren(...rows.map(([n, raw]) => {
      const part = Array.isArray(raw), v = part ? raw[0] : raw, t = el('span', 't');
      const diff = Math.round((v / med - 1) * 100);
      const say = v == null ? 'No figure found' : part ? 'partial, not counted' : diff === 0 ? 'at the median' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'} the median`;
      if (v != null) {
        const i = el('i');
        i.style.width = v / max * 100 + '%';
        i.style.background = part ? HATCH : diff === 0 ? '#7C89A6' : diff > 0 ? '#C2570C' : 'var(--blue)';
        t.append(i);
      }
      const u = el('u');
      u.style.left = med / max * 100 + '%';
      t.append(u);
      t.title = `${n}: ${v == null ? say : num(v) + ' ' + unit + ' per million CHF, ' + say}`;
      return el('div', 'br', el('b', '', n), t, el('span', '', v == null ? say : num(v), ...(v == null ? [] : [el('small', '', say)])));
    }));
    $('#ind-n').textContent = `${unit} per million CHF of revenue. The dark line is the median, ${num(med)}.` + (rows.length === 4 ? ' Four of the twelve peers shown.' : '');
  };
  pick.addEventListener('change', chart);
  chart();

  // Portefeuille : [nom, secteur, montant, pression, médiane du secteur]
  const start = [['Company A', 'Sector X', 250000, 1.9, 4.5], ['Company X', 'Sector X', 200000, 16.8, 4.5], ['Company G', 'Sector R', 300000, 2.35, 3],
    ['Company I', 'Sector T', 250000, .95, 1.6], ['Company K', 'Sector R', 150000, 5.75, 3], ['Company F', 'Sector X', 100000, 38, 4.5]];
  let amounts;
  const rows = start.map(([n, s, , p], i) => {
    const input = el('input'), m = el('i'), r = el('i'), mt = el('span'), rt = el('span');
    Object.assign(input, { type: 'number', min: 0, step: 10000, inputMode: 'numeric' });
    input.setAttribute('aria-label', `Amount invested in ${n}, in CHF`);
    input.addEventListener('input', () => { amounts[i] = Math.max(0, +input.value || 0); total(); });
    $('#hold').append(el('li', '', el('b', '', n, el('small', '', `${s}, ${pct(p)}`)), input, el('div', 'g', el('div', '', m, mt), el('div', '', r, rt))));
    return { input, m, r, mt, rt };
  });
  const total = () => {
    const sum = amounts.reduce((a, b) => a + b, 0), w = amounts.map((a, i) => a * start[i][3]), ws = w.reduce((a, b) => a + b, 0);
    const ref = amounts.reduce((a, b, i) => a + b * start[i][4], 0);
    rows.forEach((o, i) => {
      const a = sum ? amounts[i] / sum * 100 : 0, b = ws ? w[i] / ws * 100 : 0;
      o.m.style.width = a * .8 + '%'; o.r.style.width = b * .8 + '%';
      o.mt.textContent = pct(a, 1); o.rt.textContent = pct(b, 1);
    });
    $('#k1').textContent = 'CHF ' + num(sum);
    $('#k2').textContent = sum ? pct(ws / sum) : '–';
    $('#k3').textContent = sum ? pct(ref / sum) : '–';
  };
  const reset = () => { amounts = start.map((s) => s[2]); rows.forEach((o, i) => { o.input.value = amounts[i]; }); total(); };
  $('#p-reset').addEventListener('click', reset);
  reset();

  const simple = (id, data) => {
    const max = data[0][1];
    $(id).replaceChildren(...data.map(([n, v]) => {
      const i = el('i'), t = el('span', 't', i);
      i.style.width = v / max * 100 + '%';
      i.style.background = 'var(--blue)';
      t.title = `${n}: ${pct(v)}`;
      return el('div', 'br', el('span', '', n), t, el('span', '', pct(v)));
    }));
  };
  simple('#byind', [['Energy', 37.7], ['Scope 1', 30.17], ['Scope 3', 22.97], ['Water', 4.09], ['Non-hazardous waste', 2.17], ['Scope 2', 1.82], ['Hazardous waste', 1.08]]);
  simple('#bycomb', [['Energy, Company F', 18.11], ['Scope 1, Company F', 15.3], ['Energy, Company X', 12.81], ['Scope 1, Company X', 11.75], ['Scope 3, Company X', 7.83], ['Scope 3, Company K', 4.57]]);

  // Progrès : axe de −10 à +3 % par an
  const at = (v) => (v + 10) / 13 * 100;
  $('#prog').replaceChildren(...[['Company C', -9.4], ['Company X', -5.1], ['Company A', -3.6], ['Company L', -2.9], ['Company B', -2.4], ['Company D', -1.5], ['Company E', -.8], ['Company F', 1.9]].map(([n, v]) => {
    const bar = el('i'), zero = el('em'), med = el('u'), goal = el('s'), txt = (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
    bar.style.cssText = `left:${at(Math.min(v, 0))}%;width:${Math.abs(v) / 13 * 100}%;background:${v > 0 ? '#C2570C' : 'var(--blue)'};border-radius:${v > 0 ? '0 4px 4px 0' : '4px 0 0 4px'}`;
    zero.style.left = at(0) + '%'; med.style.left = at(-1.5) + '%'; goal.style.left = at(-4.2) + '%';
    const t = el('span', 't', bar, zero, med, goal);
    t.title = `${n}: ${txt} a year`;
    return el('div', 'r', el('b', '', n), t, el('span', '', txt));
  }));
})();
