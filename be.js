(() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const span = (p, a, b) => clamp((p - a) / (b - a));
  const $ = id => document.getElementById(id);
  const scenes = [...document.querySelectorAll('.scene')];
  const FADE = .05;

  document.querySelectorAll('[data-words]').forEach(el => {
    el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
  });

  // ---- 0: huset trekker seg ned og avdekker merket ----
  const segs = [...document.querySelectorAll('#bigmark .seg')];
  const wm = $('wm'), rule = $('rule'), lock = $('lock'), introSub = $('introSub'), introImg = $('introImg');
  const top = document.querySelector('.top');
  let wmW = 0, vh0 = 0, gut = 0, imgMax = 0;
  const rolig = matchMedia('(prefers-reduced-motion: reduce)');
  function measure() {
    wm.style.width = 'auto'; wmW = wm.scrollWidth; wm.style.width = '0px';
    // Bildet får plassen som er igjen under teksten, og teksten midtstilles mellom toppmenyen og bildet.
    const vh = vh0 = lock.parentElement.clientHeight, topH = 64;
    gut = parseFloat(getComputedStyle(lock.parentElement).paddingLeft) || 0;
    const block = lock.offsetHeight + 26 + introSub.offsetHeight;
    imgMax = Math.max(0, Math.min(vh * .46, vh - gut - topH - block - 48));
    const lift = (topH + vh - gut - imgMax) / 2 - vh / 2;
    lock.style.setProperty('--ny', lift + 'px');
    introSub.style.setProperty('--ny', lift + 'px');
  }
  // Rekkefølge som et bygg: bærevegg, dekke, buene, så E-armene.
  const SEG = [[.22, .34], [.24, .36], [.28, .40], [.30, .42], [.33, .44], [.36, .47], [.37, .48]];
  const rail0 = document.querySelector('.rail');
  function drawIntro(p) {
    if (rolig.matches) p = 1;
    const k = ease(span(p, .05, .5)), m = gut * k;
    introImg.style.left = introImg.style.right = introImg.style.bottom = m + 'px';
    introImg.style.height = vh0 + (imgMax - vh0) * k + 'px';
    top.classList.toggle('paa-bilde', vh0 - m - (vh0 + (imgMax - vh0) * k) < 34);
    segs.forEach((s, i) => s.style.strokeDashoffset = 1 - ease(span(p, SEG[i][0], SEG[i][1])));
    const t = ease(span(p, .36, .56));
    wm.style.width = wmW * t + 'px';
    rule.style.setProperty('--t', t);
    top.style.setProperty('--topo', p > .9 ? 1 : 0);
  }
  // Kapittelmenyen vises først når introen er forbi, så den ikke ligger oppå bildet.
  const visRail = () => rail0.classList.toggle('skjult', $('intro').getBoundingClientRect().bottom > innerHeight * .6);

  // ---- II: solbanen og huset ----
  const arc = $('sunArc'), sun = $('sun'), halo = $('halo'), sunT = $('sunT'), hus = $('hus'), ray = $('ray'), siteState = $('siteState');
  const arcLen = arc.getTotalLength();
  const fmt = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60 / 10) * 10 % 60).padStart(2, '0');
  function drawSite(p) {
    const ts = ease(span(p, .04, .72));
    const pt = arc.getPointAtLength(arcLen * ts);
    [sun, halo].forEach(c => { c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); });
    sunT.setAttribute('x', pt.x); sunT.setAttribute('y', pt.y - 16);
    sunT.textContent = fmt(4 + ts * 18.7);
    const rot = -18 * ease(span(p, .5, .78));
    hus.setAttribute('transform', `translate(300 214) rotate(${rot})`);
    const locked = p > .8;
    const a = rot * Math.PI / 180, tx = 300 + (-113 * Math.cos(a) - 31 * Math.sin(a)), ty = 214 + (-113 * Math.sin(a) + 31 * Math.cos(a));
    ray.setAttribute('x1', pt.x); ray.setAttribute('y1', pt.y); ray.setAttribute('x2', tx); ray.setAttribute('y2', ty);
    ray.setAttribute('opacity', ts > .78 ? .9 : 0);
    siteState.innerHTML = locked ? '<b>Dreid 18° · kveldssol på terrassen til 21:40</b> · eksempel' : 'Huset dreies …';
  }

  // ---- III: spørsmålene krysses av ----
  const qs = [...$('qs').children];
  function drawQs(p) {
    const n = qs.length * span(p, .06, .82);
    qs.forEach((q, i) => q.classList.toggle('on', i < n));
  }

  // ---- IV: detaljstripen glir sideveis ----
  const track = $('track');
  function drawTrack(p) {
    const max = Math.max(0, track.scrollWidth - innerWidth);
    track.style.setProperty('--x', -max * ease(span(p, .04, .92)) + 'px');
  }

  // ---- V: arkivet ----
  const ARK = [
    [1990, 'Øvre Ullern Terrasse 5', 'Terrasseleiligheter · Ullern', 21, 'a-ovre-ullern-terrasse-5'],
    [1993, 'Halvor Torgersens vei 14–20', 'Leiligheter · Ris', 20, 'a-halvor-torgersens-vei'],
    [1995, 'Krags vei 10', 'Leiligheter · Holmenkollen', 14, 'a-krags-vei-10'],
    [1996, 'Nedre Skøyen vei', 'Skøyen', 0, null],
    [1999, 'Bjørnveien 101B', 'Terrasseleiligheter · Holmen', 6, 'a-bjornveien-101b'],
    [2000, 'Ekelyveien 11', 'Leiligheter · Vinderen', 14, 'a-ekelyveien-11'],
    [2001, 'Tennisveien 26', 'Leiligheter · Slemdal', 6, 'a-tennisveien-26'],
    [2003, 'Thorleif Haugs vei 1–7', 'Leiligheter · Voksenkollen', 55, 'a-thorleif-haugs-vei'],
    [2004, 'Haakon den Godes vei 12', 'Leiligheter · Vinderen', 14, 'a-haakon-den-godes-vei-12'],
    [2007, 'Bærumsveien 219', 'Leiligheter · Bekkestua', 8, 'a-baerumsveien-219'],
    [2011, 'Skogryggveien 14', 'Leiligheter · Vinderen', 8, 'a-skogryggveien-14'],
    [2013, 'Nye Havsdalsvegen 35', 'Leiligheter · Geilo', 4, null],
    [2020, 'Helleveien 8', 'Leiligheter · Holmendammen', 6, 'helleveien'],
    [2021, 'Tangenodden 13', 'Strandeiendom · Sandefjord', 1, 'tangenodden'],
    [2023, 'Heyerdahls vei 8B', 'Enebolig · Slemdal', 1, 'inngang'],
    [2027, 'Varden 8', 'Fjellhytte · Kvitfjell', 1, 'varden']];
  const arkImg = $('arkImg'), axis = $('axis');
  const Y0 = 1990, Y1 = 2027, pos = y => (y - Y0) / (Y1 - Y0) * 100;
  const frames = ARK.map(r => {
    const d = document.createElement('div');
    if (r[4]) {
      const im = document.createElement('img');
      im.src = `/assets/ny/${r[4]}.webp`;
      im.alt = `${r[1]}, ${r[2]}`;
      im.loading = 'lazy';
      im.decoding = 'async';
      d.appendChild(im);
    } else { d.className = 'none mono'; d.textContent = 'Ingen foto i arkivet'; }
    arkImg.appendChild(d); return d;
  });
  const arkSc = $('arkivet');
  const dots = ARK.map((r, k) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.left = pos(r[0]) + '%';
    b.setAttribute('aria-label', `${r[0]} · ${r[1]}`); b.title = `${r[0]} · ${r[1]}`;
    const i = document.createElement('i'); b.appendChild(i); axis.appendChild(b);
    b.addEventListener('click', () => {
      const p = .02 + (k + .5) / ARK.length * .92, top = arkSc.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + p * (arkSc.offsetHeight - innerHeight), behavior: 'smooth' });
    });
    return i;
  });
  [1990, 2000, 2010, 2020, 2027].forEach(y => { const s = document.createElement('span'); s.className = 'yr' + (y === 1990 || y === 2027 ? ' edge' : ''); s.style.left = pos(y) + '%'; s.textContent = y; axis.appendChild(s); });
  let lastK = -1;
  function drawArk(p) {
    const k = Math.min(ARK.length - 1, Math.floor(span(p, .02, .94) * ARK.length));
    axis.style.setProperty('--ax', pos(ARK[k][0]) + '%');
    if (k === lastK) return; lastK = k;
    const r = ARK[k];
    $('arkYear').textContent = r[0];
    $('arkName').textContent = r[1];
    $('arkDesc').textContent = r[3] > 1 ? `${r[3]} boliger · ${r[2]}` : r[2];
    $('sumA').textContent = k + 1;
    $('sumB').textContent = ARK.slice(0, k + 1).reduce((s, x) => s + x[3], 0);
    frames.forEach((f, i) => f.classList.toggle('on', i === k));
    dots.forEach((d, i) => { d.classList.toggle('past', i < k); d.classList.toggle('cur', i === k); });
  }

  // ---- kopier telefon og e-post ----
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => {
    const done = () => { b.textContent = 'Kopiert'; setTimeout(() => b.textContent = 'Kopier', 1600); };
    const sel = () => { const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Merket'; };
    try { navigator.clipboard.writeText(b.dataset.copy).then(done, sel); } catch (e) { sel(); }
  }));

  // ---- skinne ----
  const rail = [...document.querySelectorAll('.rail a')];
  rail.forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const el = $(a.dataset.for);
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + 2, behavior: smooth ? 'smooth' : 'auto' });
  }));
  document.querySelector('.top a').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: $('salg').getBoundingClientRect().top + scrollY, behavior: 'smooth' }); });
  const chapters = rail.map(a => $(a.dataset.for));

  function frameTick() {
    const vh = innerHeight;
    scenes.forEach(sc => {
      const r = sc.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      const p = clamp(-r.top / (r.height - vh));
      sc.querySelectorAll('[data-r]').forEach(el => {
        const [a, b] = el.dataset.r.split(',').map(Number);
        const o = sc.id === 'intro' && rolig.matches ? 1 : Math.min(a <= 0 ? 1 : clamp((p - a) / FADE), b >= 1 ? 1 : clamp((b - p) / FADE));
        el.style.opacity = o; el.style.visibility = o === 0 ? 'hidden' : '';
      });
      sc.querySelectorAll('[data-words]').forEach(el => {
        const [a, b] = el.dataset.words.split(',').map(Number), ws = el.children, n = ws.length * span(p, a, b);
        for (let i = 0; i < ws.length; i++) ws[i].classList.toggle('on', i < n);
      });
      if (sc.id === 'intro') drawIntro(p);
      if (sc.id === 'loftet') $('vowImg').style.setProperty('--w', ease(span(p, .5, .76)));
      if (sc.id === 'tomten') drawSite(p);
      if (sc.id === 'sporsmal') drawQs(p);
      if (sc.id === 'detaljer') drawTrack(p);
      if (sc.id === 'arkivet') drawArk(p);
    });
    visRail();
    let cur = null;
    chapters.forEach(c => { if (c.getBoundingClientRect().top < vh * .5) cur = c.id; });
    rail.forEach(a => a.classList.toggle('on', a.dataset.for === cur));
    if ($('intro').getBoundingClientRect().bottom < vh) top.style.setProperty('--topo', 1);
  }
  let queued = false;
  const req = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frameTick(); }); } };
  measure(); frameTick();
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { measure(); lastK = -1; frameTick(); });
  document.fonts && document.fonts.ready.then(() => { measure(); frameTick(); });

  // ---- Siden spilles av som en film ----
  // Hvert kapittel har eget tempo, tilpasset innholdet: der det skal leses står filmen
  // stille, der det bare er bevegelse går den fortere. All brukerinput stopper filmen.
  // inn: sekunder fra forrige kapittel til dette står øverst.
  // kf: [sekunder etter inn, andel av kapitlet] (0 = kapitlet øverst, 1 = ferdig scrollet).
  // ---- Scrollfilm: siden spiller seg selv av (se /scrollfilm.js) ----
  // Varigheten står i HTML: data-film="4 | 8 | 12" på hver seksjon. Etter hver seksjon: 3 s ro.
  ScrollFilm.start();
})();
