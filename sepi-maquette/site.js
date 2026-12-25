(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Bandeau : bleu en haut, blanc dès qu'on descend
  const top = $('.top'), notice = $('.notice');
  const paint = () => top.classList.toggle('white', scrollY > notice.offsetHeight + 40);
  addEventListener('scroll', paint, { passive: true });
  paint();

  // Sous-menus : survol à la souris, clic au doigt et au clavier
  const groups = $$('.grp');
  const open = (g, on) => { g.classList.toggle('open', on); $('button', g).setAttribute('aria-expanded', on); };
  const only = (g) => groups.forEach((x) => open(x, x === g));
  groups.forEach((g) => {
    g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') only(g); });
    g.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') open(g, false); });
    g.addEventListener('focusout', (e) => { if (!g.contains(e.relatedTarget)) open(g, false); });
    let type = '';
    $('button', g).addEventListener('pointerdown', (e) => { type = e.pointerType; });
    $('button', g).addEventListener('click', () => {
      if (type === 'mouse') only(g); else only(g.classList.contains('open') ? null : g);
      type = '';
    });
  });
  const burger = $('.burger'), mob = $('.mob');
  const menu = (on) => { mob.hidden = !on; burger.setAttribute('aria-expanded', on); burger.textContent = on ? 'Close' : 'Menu'; };
  burger.addEventListener('click', () => menu(mob.hidden));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    only(null);
    if (!mob.hidden) { menu(false); burger.focus(); }
  });

  // Accueil : un indicateur surligne sa ligne du rapport
  const picks = $$('.pick'), lines = $$('.line'), why = $('#why');
  const texts = [['Published.', 'The figure meets the definition and counts in the score.'],
    ['Partial.', 'Location-based only. The market-based figure is not reported.'],
    ['Partial.', 'Withdrawal only, consumption not published.'],
    ['No figure found.', 'Nothing is estimated in its place.']];
  picks.forEach((p, i) => p.addEventListener('click', () => {
    picks.forEach((x, n) => x.setAttribute('aria-pressed', n === i));
    lines.forEach((x, n) => x.classList.toggle('on', n === i));
    const b = document.createElement('strong');
    b.textContent = texts[i][0];
    why.replaceChildren(b, ' ' + texts[i][1]);
  }));

  // Sommaire : la section lue est mise en avant
  const toc = $$('.toc a');
  if (toc.length) {
    const secs = toc.map((a) => $(a.getAttribute('href')));
    const mark = () => {
      let n = 0;
      secs.forEach((x, k) => { if (x.getBoundingClientRect().top < 160) n = k; });
      toc.forEach((a, k) => a.classList.toggle('on', k === n));
    };
    addEventListener('scroll', mark, { passive: true });
    mark();
  }

  // FAQ : recherche dans les questions et les réponses
  const fq = $('#faq-q');
  if (fq) fq.addEventListener('input', () => {
    const t = fq.value.trim().toLowerCase();
    let n = 0;
    $$('#faq section').forEach((x) => {
      let m = 0;
      $$('details', x).forEach((d) => { const ok = d.textContent.toLowerCase().includes(t); d.hidden = !ok; if (ok) m++; if (t) d.open = ok; });
      x.hidden = !m;
      n += m;
    });
    if (!t) $$('#faq details').forEach((d) => { d.open = false; });
    $('#faq-n').textContent = n ? '' : 'No answer found. Try another word, or ask us directly.';
  });

  // Contact : démonstration, rien n'est envoyé
  const form = $('#form');
  if (form) {
    $('#type').addEventListener('change', (e) => { $('#corr').hidden = e.target.value !== 'Factual correction'; });
    form.addEventListener('submit', (e) => { e.preventDefault(); $('#sent').textContent = 'Démonstration : rien n’a été envoyé.'; });
  }

  // Platform : démo animée. z = zoom, x/y = point centré (écran 800 x 500), cx/cy = curseur, ms = durée
  const box = $('#tour-box');
  if (!box) return;
  const shots = [
    { step: 0, view: 'list', z: 1, x: 400, y: 250, cx: 430, cy: 330, ms: 1600 },
    { step: 0, view: 'list', z: 1.9, x: 604, y: 130, cx: 610, cy: 66, ms: 1500 },
    { step: 0, view: 'list', z: 1.9, x: 604, y: 130, cx: 610, cy: 66, ms: 1800, typed: 1, press: 1 },
    { step: 1, view: 'list', z: 1.45, x: 200, y: 330, cx: 190, cy: 424, ms: 2000, typed: 1, hover: 1 },
    { step: 1, view: 'company', z: 1, x: 400, y: 250, cx: 190, cy: 424, ms: 1600 },
    { step: 1, view: 'company', z: 1.6, x: 480, y: 320, cx: 640, cy: 370, ms: 2600 },
    { step: 2, view: 'company', z: 1.7, x: 235, y: 200, cx: 340, cy: 202, ms: 1900, hover: 1, press: 1 },
    { step: 2, view: 'report', z: 1, x: 400, y: 250, cx: 340, cy: 202, ms: 1300 },
    { step: 3, view: 'report', z: 2.1, x: 500, y: 170, cx: 560, cy: 212, ms: 3800 }];
  const captions = ['Search for any company by name.', 'Open it to see what is published, partial or missing.',
    'Click a figure to open its source.', 'The number, highlighted on page 64 of the report.'];
  const last = [2, 5, 6, 8];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const cam = $('#tour-cam'), cur = $('#tour-cur'), q = $('#tour-q'), play = $('#tour-play'), dots = $$('.tour-dot');
  let i = 0, playing = !calm.matches, seen = true, timer;
  const lim = (v, half, max) => Math.max(half, Math.min(max - half, v));
  const draw = () => {
    const s = shots[i], scale = box.clientWidth / 800, small = scale < .62;
    const z = small && s.z > 1 ? s.z * 1.25 : s.z, k = scale * z;
    const x = lim(s.x, 400 / z, 800), y = lim(s.y, 250 / z, 500);
    cam.style.transform = `translate(${400 * scale - x * k}px, ${250 * scale - y * k}px) scale(${k})`;
    cur.style.transform = `translate(${s.cx}px, ${s.cy}px) scale(${1 / Math.sqrt(k)})`;
    $('#tour-press').style.opacity = s.press ? .35 : 0;
    $$('[data-view]', cam).forEach((v) => { v.hidden = v.dataset.view !== s.view; });
    q.textContent = s.typed ? 'Company X' : 'Name or ISIN';
    q.style.borderColor = s.typed ? 'var(--blue)' : 'var(--mid)';
    $$('.tour-row').forEach((r, n) => {
      r.style.opacity = s.typed && n !== 4 ? .35 : 1;
      r.style.background = s.hover && n === 4 ? 'var(--soft)' : '#FFFFFF';
    });
    $('#tour-scope').style.background = s.hover ? 'var(--soft)' : '#FFFFFF';
    $('#tour-ch').style.minHeight = small ? '94px' : '46px';
    $('#tour-cap').textContent = captions[s.step];
    dots.forEach((d, n) => {
      d.setAttribute('aria-current', n === s.step);
      d.firstElementChild.style.background = n === s.step ? 'var(--blue)' : 'var(--mid)';
    });
    play.setAttribute('aria-label', playing ? 'Pause the tour' : 'Play the tour');
    $('path', play).setAttribute('d', playing ? 'M3 2h4v14H3zM11 2h4v14h-4z' : 'M4 1.5 16 9 4 16.5z');
  };
  const arm = () => {
    clearTimeout(timer);
    if (playing && seen) timer = setTimeout(() => { i = (i + 1) % shots.length; draw(); arm(); }, shots[i].ms);
  };
  play.addEventListener('click', () => { playing = !playing; draw(); arm(); });
  dots.forEach((d, n) => d.addEventListener('click', () => { i = last[n]; playing = false; draw(); arm(); }));
  calm.addEventListener('change', () => { playing = !calm.matches; draw(); arm(); });
  new ResizeObserver(draw).observe(box);
  // La démo se met en attente quand elle n'est plus à l'écran
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; arm(); }).observe(box);
  draw();
  arm();
})();
