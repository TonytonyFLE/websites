// Exemples interactifs de la page Platform. Les chiffres sont dans data.js.
(() => {
  const D = window.SEPI, C = D.companies;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const pct = (v, d = 2) => v.toFixed(d) + '%';
  const num = (v) => v.toLocaleString('en-US');
  const sign = (v, t) => (v > 0 ? '+' : v < 0 ? '−' : '') + t;
  const isin = (k) => 'XX00000000' + C[k][0];
  const row = (k, note, n) => { const th = el('th', '', el('b', '', (n ? n + '. ' : '') + 'Company ' + k), el('small', '', note)); th.scope = 'row'; return th; };
  const save = (name, text) => {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // Catalogue
  const q = $('#cat-q'), fs = [['#cat-s', 2, 'Sector '], ['#cat-g', 3, 'Pressure group '], ['#cat-c', 1, 'Country ']];
  fs.forEach(([id, i, t]) => [...new Set(D.catalogue.map((k) => C[k][i]).filter(Boolean))].sort().forEach((v) => $(id).append(new Option(t + v, v))));
  const find = () => {
    const t = q.value.trim().toLowerCase();
    const hit = D.catalogue.filter((k) => fs.every(([id, i]) => !$(id).value || C[k][i] === $(id).value) && ('company ' + k + ' ' + isin(k)).toLowerCase().includes(t));
    $('#cat').replaceChildren(...hit.map((k) => {
      const c = C[k], note = `${isin(k)}, Country ${c[1]}, Sector ${c[2]}${c[3] ? ', Pressure group ' + c[3] : ''}`;
      return el('tr', '', row(k, note), el('td', '', c[4] == null ? 'Not ranked' : pct(c[4])), ...[c[5], c[7], c[6]].map((v) => el('td', '', v || '–')));
    }));
    $('#cat-n').textContent = hit.length ? `${hit.length} of ${D.catalogue.length} companies` : 'No company matches. Try another name or filter.';
  };
  q.addEventListener('input', find);
  fs.forEach(([id]) => $(id).addEventListener('change', find));
  $('#cat-r').addEventListener('click', () => { q.value = ''; fs.forEach(([id]) => { $(id).value = ''; }); find(); });
  find();

  // Classement : tout sur grand écran, un groupe à la fois sur téléphone
  $('#rank').replaceChildren(...D.ranking.map(([k, ...pts], i) => el('tr', k === 'X' ? 'me' : '', row(k, `${isin(k)}, Country ${C[k][1]}`, i + 1), el('td', '', pct(C[k][4])),
    ...pts.flatMap((v, g) => [el('td', `g${g} ${v > 0 ? 'pos' : v ? 'neg' : ''}`, v == null ? '–' : sign(v, Math.abs(v))), el('td', 'g' + g, C[k][[5, 7, 6][g]] || 'outside Europe')]))));
  const seg = [...document.querySelectorAll('.seg button')];
  seg.forEach((b, i) => b.addEventListener('click', () => { seg.forEach((o, j) => o.setAttribute('aria-pressed', i === j)); $('.rkt').dataset.g = i; }));

  // Répartition : un point par entreprise, échelle logarithmique de 0.05 % à 400 %
  const NS = 'http://www.w3.org/2000/svg', LO = Math.log10(.05), HI = Math.log10(400);
  const at = (v, w) => 6 + (Math.log10(v) - LO) / (HI - LO) * (w - 12);
  const svg = (tag, a, text) => { const e = document.createElementNS(NS, tag); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (text) e.textContent = text; return e; };
  const ticks = [.1, 1, 10, 100], dist = $('#dist'), lines = Object.entries(D.sectors).map(([s, d]) => {
    const g = svg('svg', { role: 'img', 'aria-label': `Sector ${s}: ${d[0]} companies, median ${d[1]}%` });
    dist.append(el('div', 'dr', el('span', '', 'Sector ' + s, el('small', '', d[0] + ' cos.')), g, el('span', '', d[1] + '%')));
    return [g, d];
  });
  const axis = svg('svg', { 'aria-hidden': 'true' });
  dist.append(el('div', 'dr ax', el('span', ''), axis, el('span', '', 'median')));
  const draw = () => {
    const w = axis.getBoundingClientRect().width, r = w < 500 ? 3 : 4.5, gap = r * 1.6;
    axis.replaceChildren(...ticks.map((t) => svg('text', { x: at(t, w), y: 17 }, t + '%')));
    lines.forEach(([g, d]) => {
      const put = [], cut = at(d[1], w);
      const dots = d[2].map((v) => {
        const x = at(v, w);
        let y = 23;
        for (let n = 1; n < 13 && put.some((p) => Math.hypot(p[0] - x, p[1] - y) < gap); n++) y = 23 + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * r * .8;
        put.push([x, y]);
        const c = svg('circle', { cx: x.toFixed(1), cy: y, r, stroke: '#fff', 'stroke-width': 1 });
        c.style.fill = v > d[1] ? '#C2570C' : 'var(--blue)';
        c.append(svg('title', {}, v + '%'));
        return c;
      });
      const m = svg('path', { d: `M${cut} 2V44`, 'stroke-width': 3 });
      m.style.stroke = 'var(--ink)';
      g.replaceChildren(svg('path', { d: ticks.map((t) => `M${at(t, w)} 0V46`).join(''), stroke: '#CBD5EC' }), ...dots, m);
    });
  };
  draw();
  let last = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== last) { last = innerWidth; draw(); } });
  const all = Object.values(D.sectors);
  $('#dist-n').textContent = `Logarithmic scale. ${num(all.reduce((a, d) => a + d[0], 0))} companies in the example; ${num(all.reduce((a, d) => a + d[2].length, 0))} dots are shown, read from the original image. The rest are covered by other dots or by the median line.`;

  // Pairs, un indicateur à la fois
  const names = ['A', 'B', 'X', 'C'];
  const inds = D.group.map(([n, u, med, count, ...v], i) => [n, u + ' per million CHF of revenue', med, count, i ? names.map((k, j) => [k, v[j] && v[j][0], v[j] && v[j][3]]) : D.scope1]);
  inds.push(['Revenue', 'million CHF', D.revenue[0], D.revenue[1], names.map((k, j) => [k, D.revenue[2 + j][0]])]);
  const pick = $('#ind');
  inds.forEach((d, i) => pick.append(new Option(d[0], i)));
  const HATCH = 'repeating-linear-gradient(45deg,#7C89A6 0 4px,#fff 4px 8px)';
  const chart = () => {
    const [name, unit, med, count, rows] = inds[pick.value];
    const max = Math.max(...rows.map((r) => r[1] || 0)), rev = name === 'Revenue';
    $('#bars').replaceChildren(...rows.map(([k, v, part]) => {
      const t = el('span', 't'), diff = Math.round((v / med - 1) * 100);
      const say = v == null ? 'Not published' : part ? 'partial, not counted' : diff === 0 ? 'at the median' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'} the median`;
      if (v != null) {
        const i = el('i');
        i.style.width = v / max * 100 + '%';
        i.style.background = part ? HATCH : diff === 0 ? '#7C89A6' : diff > 0 ? '#C2570C' : 'var(--blue)';
        t.append(i);
      }
      const u = el('u');
      u.style.left = med / max * 100 + '%';
      t.append(u);
      t.title = `Company ${k}: ${v == null ? say : num(v) + ' ' + unit + ', ' + say}`;
      return el('div', 'br', el('b', '', 'Company ' + k), t, el('span', '', v == null ? say : num(v), ...(v == null ? [] : [el('small', '', say)])));
    }));
    $('#ind-n').textContent = `In ${unit}. The dark line is the median of ${count} complete values, ${num(med)}.` + (rows.length === 4 ? ' Four of the twelve peers shown.' : '') + (rev ? ' Here, more is better.' : '');
  };
  pick.addEventListener('change', chart);
  chart();

  // Tableau du groupe
  const tone = (d, rev) => (d ? ((d < 0) !== rev ? 'pos' : 'neg') : '');
  const far = (d) => (d ? sign(d, Math.abs(d) + '%') : 'at the median');
  const head = (n, u) => { const th = el('th', '', n, el('small', '', u)); th.scope = 'row'; return th; };
  $('#gt').replaceChildren(...D.group.map(([n, u, med, count, ...v]) => el('tr', '', head(n, u), ...v.map((c) => (c
    ? el('td', '', el('b', '', num(c[0])), el('small', '', num(c[1])), el('small', '', c[3] ? el('span', 'part', 'partial, ', el('br'), c[3]) : el('span', tone(c[2], false), far(c[2]))))
    : el('td', '', el('span', 'none', 'Not published')))), el('td', '', el('b', '', num(med)), el('small', '', count + ' values')))),
  el('tr', '', head('Revenue', 'million CHF'), ...D.revenue.slice(2).map(([v, d]) => el('td', '', el('b', '', num(v)), el('small', '', el('span', tone(d, true), far(d))))), el('td', '', el('b', '', num(D.revenue[0])), el('small', '', D.revenue[1] + ' values'))));

  // Portefeuille
  const priced = Object.keys(C).filter((k) => C[k][4] != null).sort();
  priced.forEach((k) => $('#p-c').append(new Option(`Company ${k}, ${pct(C[k][4])}`, k)));
  let hold;
  const say = (t) => { $('#p-n').textContent = t; };
  let rows = [];
  const total = () => {
    const sum = hold.reduce((a, h) => a + h[1], 0), w = hold.map(([k, a]) => a * C[k][4]), ws = w.reduce((a, b) => a + b, 0);
    const ref = hold.reduce((a, [k, b]) => a + b * D.sectorMedian[C[k][2]], 0);
    const share = w.map((v) => (ws ? v / ws * 100 : 0));
    rows.forEach((o, i) => {
      const a = sum ? hold[i][1] / sum * 100 : 0;
      o.m.style.width = a * .8 + '%'; o.r.style.width = share[i] * .8 + '%';
      o.mt.textContent = pct(a); o.rt.textContent = pct(share[i]);
    });
    const s = [...share].sort((a, b) => a - b), h = s.length >> 1;
    $('#k1').textContent = 'CHF ' + num(sum);
    $('#k2').textContent = sum ? pct(ws / sum) : '–';
    $('#k3').textContent = sum ? pct(ref / sum) : '–';
    $('#k4').textContent = sum ? '100%' : '–';
    $('#p-med').textContent = ws ? `Median share of the pressure in this portfolio: ${pct(Math.floor((s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) * 100) / 100)}` : 'Add a company to start.';
  };
  const list = () => {
    rows = hold.map((h, i) => {
      const [k, a] = h, c = C[k], input = el('input'), m = el('i'), r = el('i'), mt = el('span'), rt = el('span'), x = el('button', 'rm', 'Remove');
      Object.assign(input, { type: 'number', min: 0, step: 10000, inputMode: 'numeric', value: a });
      input.setAttribute('aria-label', `Amount invested in Company ${k}, in CHF`);
      input.addEventListener('input', () => { h[1] = Math.max(0, +input.value || 0); total(); });
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove Company ' + k);
      x.addEventListener('click', () => { hold.splice(i, 1); list(); say(`Company ${k} removed.`); $('#p-c').focus({ preventScroll: true }); });
      return { li: el('li', '', el('b', '', 'Company ' + k, el('small', '', `${isin(k)}, Sector ${c[2]}, ${pct(c[4])}`)), input, el('div', 'g', el('div', '', m, mt), el('div', '', r, rt)), x), m, r, mt, rt };
    });
    $('#hold').replaceChildren(...rows.map((o) => o.li));
    total();
  };
  const add = (k, a) => { const h = hold.find((o) => o[0] === k); if (h) h[1] += a; else hold.push([k, a]); };
  const reset = () => { hold = D.portfolio.map((h) => [...h]); list(); say(''); };
  $('#p-reset').addEventListener('click', reset);
  $('#p-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const k = $('#p-c').value;
    add(k, +$('#p-a').value);
    list();
    $('#p-a').value = '';
    say(`Company ${k} added.`);
  });
  $('#p-t').addEventListener('click', () => save('sepi-portfolio-template.csv', 'Name,ISIN,Amount,Currency\n' + D.portfolio.map(([k, a]) => `Company ${k},${isin(k)},${a},CHF`).join('\n') + '\n'));
  $('#p-f').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const text = (await f.text()).replace(/^\uFEFF/, '');
    const found = [], skipped = [];
    text.split(/\r?\n/).slice(1).filter((l) => l.trim()).forEach((l) => {
      const [name = '', code = '', amount = '', cur = ''] = l.split(l.includes(';') ? ';' : ',').map((s) => s.trim().replace(/^"|"$/g, ''));
      const k = priced.find((o) => isin(o) === code.toUpperCase() || 'company ' + o.toLowerCase() === name.toLowerCase()), a = +amount.replace(/['’\s]/g, '');
      if (k && a > 0 && /^(chf)?$/i.test(cur)) found.push([k, a]); else skipped.push(name || code || '(empty)');
    });
    e.target.value = '';
    if (found.length) { hold = []; found.forEach(([k, a]) => add(k, a)); list(); }
    say(`${found.length} holdings imported.` + (skipped.length ? ` Skipped: ${skipped.join(', ')}. This preview reads the fictional companies, in CHF.` : ''));
  });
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
  simple('#byind', D.byIndicator);
  simple('#bycomb', D.byBoth);

  // Progrès : axe de −10 à +3 % par an
  const pos = (v) => (v + 10) / 13 * 100;
  $('#prog').replaceChildren(...D.progress.map(([k, v], n) => {
    const bar = el('i'), zero = el('em'), med = el('u'), goal = el('s'), txt = sign(v, Math.abs(v).toFixed(1) + '%');
    bar.style.cssText = `left:${pos(Math.min(v, 0))}%;width:${Math.abs(v) / 13 * 100}%;background:${v > 0 ? '#C2570C' : 'var(--blue)'};border-radius:${v > 0 ? '0 4px 4px 0' : '4px 0 0 4px'}`;
    zero.style.left = pos(0) + '%'; med.style.left = pos(-1.5) + '%'; goal.style.left = pos(-4.2) + '%';
    const t = el('span', 't', bar, zero, med, goal);
    t.title = `Company ${k}: ${txt} a year`;
    return el('div', 'r', el('b', '', `${n + 1}. Company ${k}`, el('small', '', `${isin(k)}, Country ${C[k][1]}`)), t, el('span', '', txt));
  }));
})();
