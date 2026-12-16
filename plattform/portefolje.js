// Porteføljen: oversikt, økonomi, muligheter og leverandører.
// Lastes før plattform.js, som kaller lagPortefolje(hjelpere) og bruker visningene under.
'use strict';
window.lagPortefolje = ({ $, main, esc, api, prøv, beskjed, lastOpp, åpne, filtype, meg }) => {

  // ---------- faste valg ----------
  const FAG = ['Arkitekt og prosjektering', 'Oppmåling', 'Byggesak og kontroll', 'Grunnarbeid og graving', 'Betong og mur', 'Tømrer og byggmester', 'Stål og rekkverk',
    'Tak og blikkenslager', 'Vinduer og dører', 'Glass', 'Elektro og lys', 'Rør og sanitær', 'Ventilasjon og varme', 'Heis', 'Trapper', 'Kjøkken og hvitevarer',
    'Innredning og snekkerverksted', 'Benkeplater og stein', 'Fliser og bad', 'Gulv', 'Tepper og gardiner', 'Maler', 'Peis', 'Utomhus og hage', 'Garasje, port og gjerde',
    'Lås og sikkerhet', 'Byggevarer', 'Maskinutleie', 'Moduler og elementer', 'Drift og vaktmester', 'Annet'];
  const MULIGHET = ['Idé', 'Undersøkes', 'Besluttet', 'I gang', 'Ferdig', 'Lagt bort'];
  const MÅL = ['Ikke startet', 'I gang', 'Nådd'];
  const STATUS = ['Til salgs', 'Beholdes', 'Under arbeid', 'Planlegges', 'Solgt'];
  const HYPPIGHET = { 1: 'Hver måned', 3: 'Hvert kvartal', 6: 'Hvert halvår', 12: 'Hvert år' };
  const BILDER = [[/heyerdahl/i, 'inngang'], [/tangenodden/i, 'tangenodden'], [/varden/i, 'varden'], [/helleveien/i, 'helleveien']];

  // ---------- tall og datoer (alltid lokal dato, aldri UTC) ----------
  const MÅNEDER = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
  const tilDato = s => { const [å, m, d] = s.split('-').map(Number); return new Date(å, m - 1, d); };
  const tilTekst = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const iDag = () => tilTekst(new Date());
  const dagerTil = s => Math.round((tilDato(s) - tilDato(iDag())) / 864e5);
  const dato = (s, år = true) => { if (!s) return ''; const d = tilDato(s); return `${d.getDate()}. ${MÅNEDER[d.getMonth()]}${år ? ' ' + d.getFullYear() : ''}`; };
  const omDager = s => { const n = dagerTil(s); return n === 0 ? 'i dag' : n === 1 ? 'i morgen' : n === -1 ? 'i går' : n < 0 ? `${-n} dager siden` : n > 60 ? `om ${Math.round(n / 30.4)} måneder` : `om ${n} dager`; };
  const plussMnd = (s, n) => { const d = tilDato(s), dag = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(dag, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return tilTekst(d); };
  const kr = n => Math.round(n).toLocaleString('nb-NO') + ' kr';
  const beløp = n => Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 2 }) + ' mill.' : kr(n);
  const pst = n => n.toLocaleString('nb-NO', { maximumFractionDigits: 2 }) + ' %';
  // «10 mill», «10,5 mill.», «600 000», «600.000 kr», «7,5 %»
  function lesTall(s) {
    s = String(s ?? '').trim().toLowerCase(); if (!s) return null;
    const mill = /mill?/.test(s);
    let t = s.replace(/mill?\.?|kr|%|\s| /g, '');
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
    t = t.replace(',', '.');
    if (!/^-?\d*\.?\d+$/.test(t)) return NaN;
    return +t * (mill ? 1e6 : 1);
  }
  const sum = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);

  // ---------- data ----------
  let D = null;
  const hent = async () => (D = await api('portefolje'));
  const eiendom = pid => D.prosjekter.find(p => p.id === pid);
  const eiendomsnavn = pid => eiendom(pid)?.navn || '';
  const fakta = pid => D.fakta.find(f => f.eiendom === pid);
  const bilde = p => { const b = BILDER.find(([r]) => r.test(p.navn)); return b ? `/assets/ny/${b[1]}.webp` : ''; };

  /** Neste rentebetaling for et lån. Datoen ruller frem av seg selv når den er passert. */
  function neste(l) {
    if (!l.nesteRente) return null;
    const mnd = l.hyppighet || 1; let d = l.nesteRente, i = 0;
    while (dagerTil(d) < 0 && i < 400) d = plussMnd(l.nesteRente, mnd * ++i);
    const beregnet = l.saldo && l.rente ? l.saldo * l.rente / 100 * mnd / 12 : null;
    return { lan: l, dato: d, belop: l.rentebelop ?? beregnet, anslag: l.anslag || l.rentebelop == null };
  }
  const årsrente = l => l.rentebelop != null ? l.rentebelop * 12 / (l.hyppighet || 1) : (l.saldo || 0) * (l.rente || 0) / 100;
  const nesteBetalinger = lån => lån.map(neste).filter(Boolean).sort((a, b) => a.dato.localeCompare(b.dato));
  const åpneSteg = pid => D.steg.filter(s => !s.ferdig && (pid === undefined || s.eiendom === pid)).sort((a, b) => (a.frist || '9999').localeCompare(b.frist || '9999'));

  // ---------- skjema i dialog: ett felles skjema for alt ----------
  /** felter: [{ k, navn, type: tekst|lang|tall|dato|valg|flervalg|ja, valg, hjelp, kreves, halv }] */
  function skjema(samling, tittel, felter, post = {}, etter) {
    const felt = f => {
      const v = post[f.k], id = 'f-' + f.k, hjelp = f.hjelp ? `<small>${esc(f.hjelp)}</small>` : '';
      const kl = `felt${f.halv ? ' halv' : ''}`;
      if (f.type === 'ja') return `<label class="kryss ${kl}"><input type="checkbox" id="${id}"${v ? ' checked' : ''}><span>${esc(f.navn)}</span></label>`;
      if (f.type === 'flervalg') return `<fieldset class="felt"><legend>${esc(f.navn)}</legend><div class="piller">${f.valg.map(([x, n]) => `<label><input type="checkbox" name="${id}" value="${esc(x)}"${(v || []).includes(x) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`;
      const inn = f.type === 'lang' ? `<textarea id="${id}" rows="4">${esc(v)}</textarea>`
        : f.type === 'valg' ? `<select id="${id}"${f.kreves ? ' required' : ''}>${f.valg.map(([x, n]) => `<option value="${esc(x)}"${String(v ?? '') === String(x) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`
        : `<input id="${id}" type="${{ dato: 'date', epost: 'email', tlf: 'tel' }[f.type] || 'text'}"${f.type === 'tall' ? ' inputmode="decimal"' : ''} value="${esc(f.type === 'tall' && v != null ? v.toLocaleString('nb-NO', { maximumFractionDigits: 2 }) : v)}"${f.kreves ? ' required' : ''}>`;
      return `<label class="${kl}">${esc(f.navn)}${inn}${hjelp}</label>`;
    };
    const d = document.createElement('dialog');
    d.className = 'dialog';
    d.innerHTML = `<form class="dialog-form" novalidate><h2>${esc(tittel)}</h2><div class="dialog-felter">${felter.map(felt).join('')}</div>
      <p class="skjemafeil" role="alert" hidden></p>
      <div class="dialog-bunn"><button class="knapp">Lagre</button><button class="knapp lys" type="button" data-avbryt>Avbryt</button>${post.id ? '<button class="knapp tekst" type="button" data-slett>Slett</button>' : ''}</div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    const f = d.querySelector('form'), lukk = () => d.close();
    const feil = (m, el) => { const p = f.querySelector('.skjemafeil'); p.textContent = m; p.hidden = false; el?.focus(); };
    f.querySelector('[data-avbryt]').onclick = lukk;
    const slett = f.querySelector('[data-slett]');
    if (slett) slett.onclick = async () => {
      if (!slett.dataset.sikker) { slett.dataset.sikker = 1; slett.textContent = 'Trykk en gang til for å slette'; slett.classList.add('sikker'); return; }
      await prøv(() => api(`portefolje?samling=${samling}&id=${encodeURIComponent(post.id)}&endret=${encodeURIComponent(post.endret)}`, { metode: 'DELETE' }), 'Slettet.');
      lukk(); etter();
    };
    f.onsubmit = async e => {
      e.preventDefault();
      const ny = { ...post };
      for (const x of felter) {
        const el = f.querySelector('#f-' + x.k);
        if (x.type === 'flervalg') ny[x.k] = [...f.querySelectorAll(`[name="f-${x.k}"]:checked`)].map(i => i.value);
        else if (x.type === 'ja') ny[x.k] = el.checked;
        else if (x.type === 'tall') { ny[x.k] = lesTall(el.value); if (Number.isNaN(ny[x.k])) return feil(`«${x.navn}» må være et tall, for eksempel 600 000 eller 10 mill.`, el); }
        else ny[x.k] = el.value.trim();
        if (x.kreves && !ny[x.k]) return feil(`Fyll inn «${x.navn}».`, el);
      }
      const knapp = f.querySelector('.knapp'); knapp.disabled = true;
      try { await api('portefolje', { metode: 'POST', data: { samling, post: ny } }); beskjed('Lagret.'); lukk(); etter(); }
      catch (x) { feil(x.message); knapp.disabled = false; }
    };
    d.showModal();
    f.querySelector('input:not([type=checkbox]),textarea,select')?.focus();
  }
  const eiendomsvalg = tom => [['', tom], ...D.prosjekter.map(p => [p.id, p.navn])];
  const valg = l => l.map(x => [x, x]);

  const skjemaer = {
    kasse: (p, etter) => skjema('kasse', p.id ? 'Endre konto' : 'Ny konto', [
      { k: 'navn', navn: 'Navn på kontoen', kreves: 1 },
      { k: 'belop', navn: 'Hvor mye står der?', type: 'tall', halv: 1, hjelp: 'Skriv 600 000 eller 10 mill.' },
      { k: 'dato', navn: 'Saldo per dato', type: 'dato', halv: 1 },
      { k: 'rente', navn: 'Innskuddsrente i prosent', type: 'tall', halv: 1 },
      { k: 'notat', navn: 'Notat', type: 'lang' },
      { k: 'anslag', navn: 'Dette er et anslag', type: 'ja' }], p.id ? p : { dato: iDag(), ...p }, etter),
    lan: (p, etter) => skjema('lan', p.id ? 'Endre lån' : 'Nytt lån', [
      { k: 'bank', navn: 'Bank', kreves: 1, halv: 1 },
      { k: 'eiendom', navn: 'Eiendom', type: 'valg', valg: eiendomsvalg('Ikke knyttet til en eiendom'), halv: 1 },
      { k: 'saldo', navn: 'Lånet i dag', type: 'tall', halv: 1, hjelp: 'Skriv 15 mill. eller 15 000 000' },
      { k: 'rente', navn: 'Rente i prosent', type: 'tall', halv: 1 },
      { k: 'nesteRente', navn: 'Neste rentebetaling', type: 'dato', halv: 1, hjelp: 'Ruller frem av seg selv etterpå' },
      { k: 'hyppighet', navn: 'Hvor ofte betales renten?', type: 'valg', valg: Object.entries(HYPPIGHET), halv: 1 },
      { k: 'rentebelop', navn: 'Rentebeløp per gang', type: 'tall', halv: 1, hjelp: 'La stå tomt, så regnes det ut' },
      { k: 'utloper', navn: 'Lånet utløper', type: 'dato', halv: 1 },
      { k: 'kontakt', navn: 'Kontakt i banken' },
      { k: 'notat', navn: 'Notat', type: 'lang' },
      { k: 'anslag', navn: 'Tallene er anslag og må bekreftes', type: 'ja' }], { hyppighet: 3, ...p }, etter),
    maal: (p, etter) => skjema('maal', p.id ? 'Endre mål' : 'Nytt mål for 2027', [
      { k: 'tekst', navn: 'Hva skal vi oppnå?', kreves: 1 },
      { k: 'eiendom', navn: 'Eiendom', type: 'valg', valg: eiendomsvalg('Hele porteføljen'), halv: 1 },
      { k: 'frist', navn: 'Når skal det være nådd?', type: 'dato', halv: 1 },
      { k: 'ansvarlig', navn: 'Ansvarlig', halv: 1 },
      { k: 'status', navn: 'Hvor langt er vi?', type: 'valg', valg: valg(MÅL), halv: 1 },
      { k: 'notat', navn: 'Notat', type: 'lang' }], p, etter),
    steg: (p, etter) => skjema('steg', p.id ? 'Endre oppgave' : 'Ny oppgave', [
      { k: 'tekst', navn: 'Hva må gjøres?', kreves: 1 },
      { k: 'eiendom', navn: 'Eiendom', type: 'valg', valg: eiendomsvalg('Hele porteføljen'), halv: 1 },
      { k: 'frist', navn: 'Frist', type: 'dato', halv: 1 },
      { k: 'ansvarlig', navn: 'Hvem gjør det?', halv: 1 },
      { k: 'belop', navn: 'Beløp som skal betales', type: 'tall', halv: 1, hjelp: 'Bare hvis det gjelder' },
      { k: 'notat', navn: 'Notat', type: 'lang' }], p, etter),
    muligheter: (p, etter) => skjema('muligheter', p.id ? 'Endre mulighet' : 'Ny mulighet', [
      { k: 'tittel', navn: 'Hva er muligheten?', kreves: 1 },
      { k: 'eiendom', navn: 'Eiendom', type: 'valg', valg: D.prosjekter.map(x => [x.id, x.navn]), halv: 1 },
      { k: 'status', navn: 'Status', type: 'valg', valg: valg(MULIGHET), halv: 1 },
      { k: 'tekst', navn: 'Beskrivelse', type: 'lang' },
      { k: 'kost', navn: 'Hva koster det?', type: 'tall', halv: 1 },
      { k: 'verdi', navn: 'Hvor mye øker verdien?', type: 'tall', halv: 1 },
      { k: 'fag', navn: 'Hvilke fag trengs?', type: 'flervalg', valg: valg(FAG) }], p, etter),
    leverandorer: (p, etter) => skjema('leverandorer', p.id ? 'Endre leverandør' : 'Ny leverandør', [
      { k: 'firma', navn: 'Firma', kreves: 1 },
      { k: 'fag', navn: 'Fag', type: 'valg', valg: valg(FAG), halv: 1 },
      { k: 'erfaring', navn: 'Har vi brukt dem?', type: 'valg', valg: [['Brukt', 'Ja, vi har brukt dem'], ['Tilbud', 'Nei, bare kontakt eller tilbud']], halv: 1 },
      { k: 'kontakt', navn: 'Kontaktperson' },
      { k: 'tlf', navn: 'Telefon', type: 'tlf', halv: 1 },
      { k: 'epost', navn: 'E-post', type: 'epost', halv: 1 },
      { k: 'eiendommer', navn: 'Hvor har de jobbet?', type: 'flervalg', valg: D.prosjekter.map(x => [x.id, x.navn]) },
      { k: 'notat', navn: 'Notat', type: 'lang' }], { erfaring: 'Brukt', ...p }, etter),
    fakta: (p, etter) => skjema('fakta', 'Verdi og fakta', [
      { k: 'verdi', navn: 'Vårt verdianslag', type: 'tall', halv: 1 },
      { k: 'prisantydning', navn: 'Prisantydning', type: 'tall', halv: 1 },
      { k: 'notat', navn: 'Status med egne ord', type: 'lang' },
      { k: 'punkter', navn: 'Fakta, én per linje', type: 'lang', hjelp: 'For eksempel «Tomt: 1 023,6 m²»' }], p, etter),
  };

  // ---------- gjenbrukte biter ----------
  const anslag = vis => vis ? '<span class="anslag">Anslag</span>' : '';
  const fristklasse = s => !s ? '' : dagerTil(s) < 0 ? 'over' : dagerTil(s) <= 14 ? 'snart' : '';
  const stegrad = (s, medEiendom) => `<li class="steg" data-steg="${esc(s.id)}">
      <button class="hake" type="button" data-ferdig aria-label="Merk «${esc(s.tekst)}» som ferdig"></button>
      <button class="rad-knapp" type="button" data-endre><strong>${esc(s.tekst)}</strong>
        <span>${[medEiendom && eiendomsnavn(s.eiendom), s.ansvarlig, s.belop && beløp(s.belop)].filter(Boolean).map(esc).join(' · ')}</span></button>
      ${s.frist ? `<span class="frist ${fristklasse(s.frist)}">${dato(s.frist, tilDato(s.frist).getFullYear() !== new Date().getFullYear())}<small>${omDager(s.frist)}</small></span>` : ''}</li>`;
  function kobleSteg(rot, etter) {
    rot.querySelectorAll('[data-steg]').forEach(el => {
      const s = D.steg.find(x => x.id === el.dataset.steg);
      el.querySelector('[data-endre]').onclick = () => skjemaer.steg(s, etter);
      el.querySelector('[data-ferdig]').onclick = async () => { el.classList.add('gjort'); await prøv(() => api('portefolje', { metode: 'POST', data: { samling: 'steg', post: { ...s, ferdig: !s.ferdig } } }), s.ferdig ? 'Oppgaven er åpnet igjen.' : 'Bra! Oppgaven er ferdig.').catch(() => {}); etter(); };
    });
  }
  const hodeMedKnapp = (tittel, id, tekst) => `<div class="seksjonshode"><h2>${esc(tittel)}</h2><button class="knapp lys liten" type="button" id="${id}">${esc(tekst)}</button></div>`;

  // ---------- forsiden ----------
  async function visOversikt() {
    await hent();
    const tom = !D.kasse.length && !D.lan.length && !D.leverandorer.length;
    const penger = sum(D.kasse, k => k.belop), gjeld = sum(D.lan, l => l.saldo), rente = sum(D.lan, årsrente);
    const verdi = sum(D.fakta, f => f.verdi), n = nesteBetalinger(D.lan)[0];
    const samme = n ? nesteBetalinger(D.lan).filter(x => x.dato === n.dato) : [];
    const eldste = D.kasse.map(k => k.dato).filter(Boolean).sort()[0];
    const steg = åpneSteg(), utenDato = D.lan.filter(l => !neste(l)).length;
    const mål = [...D.maal].sort((a, b) => MÅL.indexOf(a.status) === 2 ? 1 : MÅL.indexOf(b.status) === 2 ? -1 : (a.frist || '9999').localeCompare(b.frist || '9999'));
    const utenBeløp = D.lan.filter(l => !l.saldo || (l.rente == null && l.rentebelop == null)).length;
    main.innerHTML = `
      <div class="p-hode"><h1>Porteføljen vår</h1><p class="hjelp">${dato(iDag())}</p></div>
      ${tom ? `<div class="panel"><h2>Kom i gang</h2><p>Hent startpakken, så fylles lån, oppgaver, muligheter, leverandører og tegninger inn på én gang. Du kan rette alt etterpå.</p><div class="rad"><a class="knapp" href="#/startpakke">Hent startpakken</a></div></div>` : ''}
      <section class="kassen" aria-label="Penger og renter">
        <a href="#/okonomi"><span>Penger på konto${anslag(D.kasse.some(k => k.anslag))}</span><b>${D.kasse.length ? beløp(penger) : 'Ikke lagt inn'}</b>
          <small>${D.kasse.length ? eldste ? 'Per ' + dato(eldste) : '' : 'Trykk for å legge inn'}</small></a>
        <a href="#/okonomi" class="viktig"><span>Neste rentebetaling${anslag(samme.some(x => x.anslag))}</span><b>${n ? dato(n.dato, false) : 'Ikke lagt inn'}</b>
          <small>${n ? `${samme.some(x => x.belop) ? kr(sum(samme, x => x.belop)) + ' · ' : ''}${esc(samme.map(x => x.lan.bank).join(' og '))} · ${omDager(n.dato)}${utenDato ? `<br>${utenDato} lån mangler dato` : ''}` : 'Trykk for å legge inn'}</small></a>
        <a href="#/okonomi"><span>Renter per måned${anslag(rente && (D.lan.some(l => l.anslag) || utenBeløp > 0))}</span><b>${rente ? kr(rente / 12) : 'Ikke lagt inn'}</b>
          <small>${rente ? `${beløp(rente)} i året` : ''}</small></a>
        <a href="#/okonomi"><span>Samlet gjeld</span><b>${gjeld ? beløp(gjeld) : 'Ikke lagt inn'}</b>
          <small>${gjeld && verdi ? `${Math.round(gjeld / verdi * 100)} % av verdien på ${beløp(verdi)}` : ''}</small></a>
      </section>

      <section class="del"><div class="seksjonshode"><h2>Eiendommene</h2><button class="knapp lys liten" type="button" id="ny-eiendom">+ Ny eiendom</button></div>
        <div class="eiendommer">${[...D.prosjekter].sort((a, b) => (a.status === 'Solgt') - (b.status === 'Solgt')).map(p => {
          const s = åpneSteg(p.id)[0], m = D.muligheter.filter(x => x.eiendom === p.id && !['Ferdig', 'Lagt bort'].includes(x.status)).length, b = bilde(p), f = fakta(p.id);
          return `<a class="ekort" href="#/p/${esc(p.id)}">
            <div class="ebilde">${b ? `<img src="${b}" alt="">` : ''}<span class="status">${esc(p.status || 'Under arbeid')}</span></div>
            <div class="etekst"><h3>${esc(p.navn)}</h3><p class="sted">${esc([p.sted, f?.verdi && 'verdi ' + beløp(f.verdi)].filter(Boolean).join(' · '))}</p>
              <p class="neste"><small>Neste steg</small>${s ? esc(s.tekst) : 'Ingen åpne oppgaver'}</p>
              <p class="tall">${m} ${m === 1 ? 'mulighet' : 'muligheter'}${s?.frist ? ` · frist ${dato(s.frist, false)}` : ''}</p></div></a>`;
        }).join('')}</div></section>

      <div class="to">
        <section class="del">${hodeMedKnapp('Hva skal til nå', 'nytt-steg', '+ Oppgave')}
          ${steg.length ? `<ul class="stegliste">${steg.slice(0, 7).map(s => stegrad(s, true)).join('')}</ul>${steg.length > 7 ? `<a class="lenke" href="#/oppgaver">Se alle ${steg.length} oppgaver</a>` : ''}` : '<p class="tomt panel">Ingen åpne oppgaver.</p>'}</section>
        <section class="del">${hodeMedKnapp('Mål for 2027', 'nytt-maal', '+ Mål')}
          ${mål.length ? `<ul class="målliste">${mål.map(x => `<li><button type="button" class="mål" data-maal="${esc(x.id)}">
            <span class="målstatus s${Math.max(0, MÅL.indexOf(x.status))}">${esc(x.status || MÅL[0])}</span><strong>${esc(x.tekst)}</strong>
            <span>${[eiendomsnavn(x.eiendom), x.frist && 'innen ' + dato(x.frist), x.ansvarlig].filter(Boolean).map(esc).join(' · ')}</span></button></li>`).join('')}</ul>` : '<p class="tomt panel">Skriv inn det første målet for 2027.</p>'}</section>
      </div>`;
    kobleSteg(main, visOversikt);
    $('#nytt-steg').onclick = () => skjemaer.steg({}, visOversikt);
    $('#nytt-maal').onclick = () => skjemaer.maal({ status: MÅL[0], frist: '2027-12-31' }, visOversikt);
    main.querySelectorAll('[data-maal]').forEach(b => b.onclick = () => skjemaer.maal(D.maal.find(x => x.id === b.dataset.maal), visOversikt));
    $('#ny-eiendom').onclick = () => eiendomsskjema(null, p => { location.hash = '#/p/' + p.id; });
  }

  // Eiendommene ligger i «prosjekter» og har eget endepunkt.
  function eiendomsskjema(p, etter) {
    const d = document.createElement('dialog'); d.className = 'dialog';
    d.innerHTML = `<form class="dialog-form"><h2>${p ? 'Endre eiendommen' : 'Ny eiendom'}</h2><div class="dialog-felter">
      <label class="felt">Adresse<input name="navn" required value="${esc(p?.navn)}"></label><label class="felt halv">Sted<input name="sted" value="${esc(p?.sted)}"></label>
      ${p ? `<label class="felt halv">Status<select name="status">${[...new Set([p.status, ...STATUS])].filter(Boolean).map(s => `<option${s === p.status ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}</div>
      <div class="dialog-bunn"><button class="knapp">Lagre</button><button class="knapp lys" type="button">Avbryt</button></div></form>`;
    document.body.appendChild(d); d.addEventListener('close', () => d.remove());
    const f = d.querySelector('form'); f.querySelector('[type=button]').onclick = () => d.close();
    f.onsubmit = async e => {
      e.preventDefault();
      const ny = await prøv(() => api('prosjekter', { metode: p ? 'PUT' : 'POST', data: { id: p?.id, navn: f.navn.value, sted: f.sted.value, status: f.status?.value } }), 'Lagret.');
      d.close(); etter(ny);
    };
    d.showModal();
  }

  // ---------- alle oppgaver ----------
  async function visOppgaver() {
    await hent();
    const åpne = åpneSteg(), ferdige = D.steg.filter(s => s.ferdig).sort((a, b) => b.endret.localeCompare(a.endret));
    main.innerHTML = `<a class="tilbake" href="#/">← Oversikt</a>
      <div class="seksjonshode"><h1>Alle oppgaver</h1><button class="knapp" type="button" id="nytt-steg">+ Ny oppgave</button></div>
      ${[...D.prosjekter, { id: '', navn: 'Hele porteføljen' }].map(p => { const l = åpne.filter(s => p.id ? s.eiendom === p.id : !eiendom(s.eiendom)); return l.length ? `<section class="del"><h2>${esc(p.navn)}</h2><ul class="stegliste">${l.map(s => stegrad(s)).join('')}</ul></section>` : ''; }).join('')}
      ${ferdige.length ? `<details class="del"><summary>Ferdige oppgaver (${ferdige.length})</summary><ul class="stegliste ferdige">${ferdige.slice(0, 60).map(s => stegrad(s, true)).join('')}</ul></details>` : ''}`;
    $('#nytt-steg').onclick = () => skjemaer.steg({}, visOppgaver);
    kobleSteg(main, visOppgaver);
  }

  // ---------- økonomi ----------
  const lånekort = (l, medEiendom) => { const n = neste(l); return `<button class="lånekort" type="button" data-lan="${esc(l.id)}">
      <div class="lk-topp"><strong>${esc(l.bank)}</strong>${anslag(l.anslag)}</div>
      ${medEiendom ? `<span class="sted">${esc(eiendomsnavn(l.eiendom) || 'Ikke knyttet til en eiendom')}</span>` : ''}
      <dl><div><dt>Lån</dt><dd>${l.saldo ? beløp(l.saldo) : 'Mangler'}</dd></div><div><dt>Rente</dt><dd>${l.rente != null ? pst(l.rente) : 'Mangler'}</dd></div>
        <div><dt>Neste betaling</dt><dd>${n ? `${dato(n.dato, false)}${n.belop ? `<small>${kr(n.belop)}</small>` : ''}` : 'Mangler'}</dd></div>
        <div><dt>Lånet utløper</dt><dd class="${l.utloper && dagerTil(l.utloper) < 120 ? 'fare' : ''}">${l.utloper ? dato(l.utloper) : 'Ikke oppgitt'}</dd></div></dl>
      ${l.notat ? `<p class="hjelp">${esc(l.notat)}</p>` : ''}</button>`; };
  const kobleLån = (rot, etter) => rot.querySelectorAll('[data-lan]').forEach(b => b.onclick = () => skjemaer.lan(D.lan.find(l => l.id === b.dataset.lan), etter));

  async function visØkonomi() {
    await hent();
    // Alt som skal betales de neste tolv månedene
    const slutt = plussMnd(iDag(), 12), poster = [];
    for (const l of D.lan) {
      const n = neste(l); if (!n) continue;
      const stopp = l.utloper && l.utloper < slutt ? l.utloper : slutt;
      for (let i = 0, d = n.dato; d <= stopp && i < 24; d = plussMnd(n.dato, (l.hyppighet || 1) * ++i)) poster.push({ dato: d, hva: 'Renter', hvem: [l.bank, eiendomsnavn(l.eiendom)].filter(Boolean).join(' · '), belop: n.belop, anslag: n.anslag });
    }
    for (const l of D.lan) if (l.utloper && l.utloper <= slutt) poster.push({ dato: l.utloper, hva: 'Lånet utløper', hvem: [l.bank, eiendomsnavn(l.eiendom)].filter(Boolean).join(' · '), belop: l.saldo, stor: 1 });
    for (const s of åpneSteg()) if (s.belop && s.frist && s.frist <= slutt) poster.push({ dato: s.frist, hva: s.tekst, hvem: eiendomsnavn(s.eiendom), belop: s.belop, stor: 1 });
    poster.sort((a, b) => a.dato.localeCompare(b.dato));
    const penger = sum(D.kasse, k => k.belop), rente = sum(D.lan, årsrente), store = sum(poster.filter(x => x.stor), x => x.belop);
    const utenDato = D.lan.filter(l => !neste(l)).map(l => l.bank);
    main.innerHTML = `<div class="p-hode"><h1>Penger og lån</h1><p class="hjelp">Trykk på en konto eller et lån for å rette tallene.</p></div>
      <section class="del">${hodeMedKnapp('Penger på konto', 'ny-konto', '+ Konto')}
        <div class="kontoer">${D.kasse.map(k => `<button class="konto" type="button" data-konto="${esc(k.id)}"><span>${esc(k.navn)}${anslag(k.anslag)}</span><b>${k.belop != null ? kr(k.belop) : 'Mangler'}</b>
          <small>${[k.dato && 'Per ' + dato(k.dato), k.rente != null && pst(k.rente) + ' rente'].filter(Boolean).join(' · ')}</small>${k.notat ? `<small>${esc(k.notat)}</small>` : ''}</button>`).join('') || '<p class="tomt panel">Legg inn den første kontoen.</p>'}</div></section>
      <section class="del">${hodeMedKnapp('Lån', 'nytt-lan', '+ Lån')}
        <div class="lånerad">${D.lan.map(l => lånekort(l, true)).join('') || '<p class="tomt panel">Legg inn det første lånet.</p>'}</div></section>
      ${poster.length ? `<section class="del"><div class="seksjonshode"><h2>De neste tolv månedene</h2></div>
        <p class="hjelp">${rente ? `Rentene er cirka ${kr(rente)} i året.` : ''}${store ? ` I tillegg kommer ${kr(store)} i oppgjør og lån som utløper.` : ''}${penger ? ` På konto står det ${kr(penger)}.` : ''}${utenDato.length ? ` Rentene til ${esc(utenDato.join(' og '))} mangler i listen, fordi datoen ikke er lagt inn.` : ''}</p>
        <ol class="kalender">${poster.map(x => `<li class="${x.stor ? 'stor' : ''}"><time datetime="${x.dato}">${dato(x.dato)}</time><div><strong>${esc(x.hva)}</strong><span>${esc(x.hvem)}</span></div><b>${x.belop ? kr(x.belop) : ''}${x.anslag ? '<small>anslag</small>' : ''}</b></li>`).join('')}</ol></section>` : ''}`;
    $('#ny-konto').onclick = () => skjemaer.kasse({}, visØkonomi);
    $('#nytt-lan').onclick = () => skjemaer.lan({}, visØkonomi);
    main.querySelectorAll('[data-konto]').forEach(b => b.onclick = () => skjemaer.kasse(D.kasse.find(k => k.id === b.dataset.konto), visØkonomi));
    kobleLån(main, visØkonomi);
  }

  // ---------- eiendomssiden: oversiktsfanen ----------
  const kontaktknapper = (l, p) => `<div class="kontaktknapper">${l.tlf ? `<a class="knapp lys liten" href="tel:${esc(l.tlf.split(/[,/]/)[0].replace(/[^\d+]/g, ''))}">Ring</a>` : ''}${l.epost ? `<button class="knapp lys liten" type="button" data-foresp="${esc(l.id)}" data-pid="${esc(p || '')}">Send forespørsel</button>` : ''}</div>`;

  async function visEiendom(p, el) {
    const [, filer] = await Promise.all([hent(), api('filer?prosjekt=' + p.id)]);
    const igjen = () => visEiendom(p, el);
    const f = fakta(p.id) || { eiendom: p.id }, lån = D.lan.filter(l => l.eiendom === p.id), gjeld = sum(lån, l => l.saldo), n = nesteBetalinger(lån)[0];
    const steg = åpneSteg(p.id), tid = x => x.filDato || x.lastetOpp;
    const tegninger = filer.filter(x => x.kategori === 'Tegninger').sort((a, b) => tid(b).localeCompare(tid(a)));
    const rang = s => ['I gang', 'Besluttet', 'Undersøkes', 'Idé', 'Ferdig', 'Lagt bort'].indexOf(s);
    const muligheter = D.muligheter.filter(m => m.eiendom === p.id).sort((a, b) => rang(a.status) - rang(b.status));
    const mål = D.maal.filter(m => m.eiendom === p.id);
    // Leverandører som passer: først de som har jobbet her, så de vi har brukt andre steder.
    const passer = fag => D.leverandorer.filter(l => l.fag === fag).sort((a, b) => (b.eiendommer.includes(p.id) - a.eiendommer.includes(p.id)) || (!(a.tlf || a.epost) - !(b.tlf || b.epost)) || ((a.erfaring === 'Tilbud') - (b.erfaring === 'Tilbud')) || a.firma.localeCompare(b.firma, 'nb'));
    const egne = D.leverandorer.filter(l => l.eiendommer.includes(p.id)).sort((a, b) => a.fag.localeCompare(b.fag, 'nb') || a.firma.localeCompare(b.firma, 'nb'));
    const b = bilde(p);
    el.innerHTML = `
      <div class="ehero">${b ? `<img src="${b}" alt="${esc(p.navn)}">` : ''}
        <div class="etall">
          <div><span>Vårt verdianslag</span><b>${f.verdi ? beløp(f.verdi) : 'Ikke lagt inn'}</b>${f.prisantydning ? `<small>Prisantydning ${beløp(f.prisantydning)}</small>` : ''}</div>
          <div><span>Lån</span><b>${gjeld ? beløp(gjeld) : lån.length ? 'Mangler' : 'Ingen lån lagt inn'}</b>${gjeld && f.verdi ? `<small>${Math.round(gjeld / f.verdi * 100)} % av verdien</small>` : ''}</div>
          <div><span>Neste rentebetaling</span><b>${n ? dato(n.dato, false) : 'Ikke lagt inn'}</b>${n ? `<small>${n.belop ? kr(n.belop) : ''} ${n.anslag ? anslag(true) : ''}</small>` : ''}</div>
        </div></div>
      ${f.notat ? `<p class="ingress">${esc(f.notat)}</p>` : ''}
      ${mål.length ? `<p class="målrad"><span>Mål for 2027</span>${mål.map(m => esc(m.tekst)).join('. ')}</p>` : ''}

      <section class="del">${hodeMedKnapp('Hva skal til for å komme videre', 'e-steg', '+ Oppgave')}
        ${steg.length ? `<ul class="stegliste">${steg.map(s => stegrad(s)).join('')}</ul>` : '<p class="tomt panel">Ingen åpne oppgaver.</p>'}</section>

      <section class="del"><div class="seksjonshode"><h2>Siste tegninger</h2><a class="knapp lys liten" href="#/p/${esc(p.id)}/dokumenter">Alle dokumenter (${filer.length})</a></div>
        ${tegninger.length ? `<div class="tegninger">${tegninger.slice(0, 6).map((x, i) => `<button class="tegning" type="button" data-fil="${esc(x.id)}">${i === 0 ? '<span class="nyest">Nyeste</span>' : ''}<span class="type ${filtype(x)[0]}">${esc(filtype(x)[1])}</span><strong>${esc(x.navn.replace(/\.[a-z0-9]{2,5}$/i, ''))}</strong><small>${dato(tilTekst(new Date(tid(x))))}</small></button>`).join('')}</div>` : `<p class="tomt panel">Ingen tegninger ennå. <a href="#/p/${esc(p.id)}/dokumenter">Last opp den første</a>.</p>`}</section>

      <section class="del">${hodeMedKnapp('Muligheter', 'e-mulighet', '+ Mulighet')}
        ${muligheter.map(m => `<article class="mulighet ${['Ferdig', 'Lagt bort'].includes(m.status) ? 'dempet' : ''}">
          <div class="m-topp"><span class="status">${esc(m.status || 'Idé')}</span><button class="knapp lys liten" type="button" data-mulighet="${esc(m.id)}">Endre</button></div>
          <h3>${esc(m.tittel)}</h3>${m.tekst ? `<p>${esc(m.tekst)}</p>` : ''}
          ${m.kost || m.verdi ? `<dl class="regnestykke"><div><dt>Koster</dt><dd>${m.kost ? beløp(m.kost) : 'Ikke avklart'}</dd></div><div><dt>Øker verdien</dt><dd>${m.verdi ? beløp(m.verdi) : 'Ikke avklart'}</dd></div>${m.kost && m.verdi ? `<div><dt>Igjen til oss</dt><dd class="${m.verdi < m.kost ? 'fare' : 'ok'}">${beløp(m.verdi - m.kost)}</dd></div>` : ''}</dl>` : ''}
          ${m.fag.length ? `<details><summary>Hvem kan gjøre jobben? <span>${m.fag.map(esc).join(', ')}</span></summary>${m.fag.map(g => { const l = passer(g); return `<h4>${esc(g)}</h4>${l.length ? `<ul class="hvem">${l.slice(0, 5).map(x => `<li><div><strong>${esc(x.firma)}</strong><span>${[x.kontakt, x.tlf].filter(Boolean).map(esc).join(' · ')}</span><small>${x.eiendommer.includes(p.id) ? 'Har jobbet her' : x.erfaring === 'Tilbud' ? 'Ikke brukt ennå' : 'Brukt tidligere'}</small></div>${kontaktknapper(x, p.id)}</li>`).join('')}</ul>` : '<p class="hjelp">Ingen i dette faget ennå. Legg dem til under Leverandører.</p>'}`; }).join('')}</details>` : ''}
        </article>`).join('') || '<p class="tomt panel">Ingen muligheter skrevet ned ennå.</p>'}</section>

      ${lån.length ? `<section class="del">${hodeMedKnapp('Lån på eiendommen', 'e-lan', '+ Lån')}<div class="lånerad">${lån.map(l => lånekort(l)).join('')}</div></section>` : ''}
      <section class="del">${hodeMedKnapp('Fakta', 'e-fakta', 'Endre verdi og fakta')}
        ${f.punkter ? `<ul class="faktaliste">${f.punkter.split('\n').filter(x => x.trim()).map(x => { const [a, ...r] = x.split(':'); return r.length ? `<li><span>${esc(a)}</span><strong>${esc(r.join(':').trim())}</strong></li>` : `<li><strong>${esc(a)}</strong></li>`; }).join('')}</ul>` : '<p class="tomt panel">Ingen fakta lagt inn.</p>'}</section>
      ${egne.length ? `<details class="del"><summary>Alle som har jobbet her eller gitt tilbud (${egne.length})</summary><ul class="hvem">${egne.map(x => `<li><div><strong>${esc(x.firma)}</strong><span>${[x.fag, x.kontakt, x.tlf].filter(Boolean).map(esc).join(' · ')}</span></div>${kontaktknapper(x, p.id)}</li>`).join('')}</ul></details>` : ''}`;
    kobleSteg(el, igjen); kobleLån(el, igjen); kobleForespørsel(el);
    $('#e-steg').onclick = () => skjemaer.steg({ eiendom: p.id }, igjen);
    $('#e-mulighet').onclick = () => skjemaer.muligheter({ eiendom: p.id, status: 'Idé' }, igjen);
    if ($('#e-lan')) $('#e-lan').onclick = () => skjemaer.lan({ eiendom: p.id }, igjen);
    $('#e-fakta').onclick = () => skjemaer.fakta(f, igjen);
    el.querySelectorAll('[data-mulighet]').forEach(k => k.onclick = () => skjemaer.muligheter(D.muligheter.find(m => m.id === k.dataset.mulighet), igjen));
    el.querySelectorAll('[data-fil]').forEach(k => k.onclick = () => åpne(filer.find(x => x.id === k.dataset.fil)));
  }

  // ---------- forespørsel på e-post: åpner brukerens eget e-postprogram, ingenting sendes herfra ----------
  function kobleForespørsel(rot) {
    rot.querySelectorAll('[data-foresp]').forEach(b => b.onclick = () => forespørsel(D.leverandorer.find(l => l.id === b.dataset.foresp), b.dataset.pid));
  }
  function forespørsel(l, pid) {
    const d = document.createElement('dialog'); d.className = 'dialog';
    const fornavn = (l.kontakt || '').split(/[ ,]/)[0];
    d.innerHTML = `<form class="dialog-form"><h2>Forespørsel til ${esc(l.firma)}</h2><div class="dialog-felter">
      <label class="felt">Eiendom<select name="pid">${D.prosjekter.map(p => `<option value="${esc(p.id)}"${p.id === pid ? ' selected' : ''}>${esc(p.navn)}</option>`).join('')}</select></label>
      <label class="felt">Hva trenger du hjelp til?<textarea name="hva" rows="4" required placeholder="For eksempel: Nytt beslag på terrasse, cirka 8 meter"></textarea></label></div>
      <p class="hjelp">E-posten åpnes i e-postprogrammet ditt, så du kan lese gjennom og legge ved tegninger før du sender.</p>
      <div class="dialog-bunn"><button class="knapp">Åpne e-posten</button><button class="knapp lys" type="button">Avbryt</button></div></form>`;
    document.body.appendChild(d); d.addEventListener('close', () => d.remove());
    const f = d.querySelector('form'); f.querySelector('[type=button]').onclick = () => d.close();
    f.onsubmit = e => {
      e.preventDefault();
      const p = eiendom(f.pid.value), navn = meg().navn;
      const tekst = `Hei${fornavn ? ' ' + fornavn : ''},\n\nVi trenger pris på en jobb i ${p.navn}${p.sted ? ', ' + p.sted : ''}:\n\n${f.hva.value.trim()}\n\nKan du gi en pris, og si når dere kan komme? Si fra om du vil ha tegninger eller se på stedet først.\n\nHilsen\n${navn}`;
      location.href = `mailto:${encodeURIComponent(l.epost)}?subject=${encodeURIComponent('Forespørsel om pris: ' + p.navn)}&body=${encodeURIComponent(tekst)}`;
      d.close();
    };
    d.showModal(); f.hva.focus();
  }

  // ---------- leverandører ----------
  let levFilter = { søk: '', pid: '', bareBrukt: false };
  const åpneFag = new Set();
  async function visLeverandører() {
    await hent();
    main.innerHTML = `<div class="seksjonshode"><div class="p-hode"><h1>Leverandører</h1><p class="hjelp">Alle vi har brukt eller fått tilbud fra, sortert på fag. Trykk på et fag for å se firmaene.</p></div><button class="knapp" type="button" id="ny-lev">+ Ny leverandør</button></div>
      <div class="rad levfilter"><label class="felt">Søk<input type="search" id="lev-søk" placeholder="Navn, fag eller telefon" value="${esc(levFilter.søk)}"></label>
        <label class="felt">Eiendom<select id="lev-pid"><option value="">Alle eiendommer</option>${D.prosjekter.map(p => `<option value="${esc(p.id)}"${p.id === levFilter.pid ? ' selected' : ''}>${esc(p.navn)}</option>`).join('')}</select></label>
        <label class="kryss"><input type="checkbox" id="lev-brukt"${levFilter.bareBrukt ? ' checked' : ''}><span>Vis bare dem vi har brukt</span></label></div>
      <div id="lev-liste" class="del"></div>`;
    const tegn = () => {
      const ord = levFilter.søk.toLowerCase().split(/\s+/).filter(Boolean);
      const treff = D.leverandorer.filter(l => (!levFilter.pid || l.eiendommer.includes(levFilter.pid)) && (!levFilter.bareBrukt || l.erfaring !== 'Tilbud')
        && ord.every(o => [l.firma, l.fag, l.kontakt, l.tlf.replace(/\s/g, ''), l.tlf, l.epost, l.notat].join(' ').toLowerCase().includes(o)));
      const fag = [...FAG, ...new Set(D.leverandorer.map(l => l.fag).filter(x => !FAG.includes(x)))].filter(g => treff.some(l => l.fag === g));
      const filtrert = ord.length || levFilter.pid;
      $('#lev-liste').innerHTML = fag.map(g => `<details class="faggruppe" data-fag="${esc(g)}"${filtrert || åpneFag.has(g) ? ' open' : ''}><summary><h2>${esc(g || 'Uten fag')}</h2><span>${treff.filter(l => l.fag === g).length}</span></summary><div class="levkort-rad">${treff.filter(l => l.fag === g).sort((a, b) => ((a.erfaring === 'Tilbud') - (b.erfaring === 'Tilbud')) || (!(a.tlf || a.epost) - !(b.tlf || b.epost)) || a.firma.localeCompare(b.firma, 'nb')).map(l => `
        <article class="levkort"><div class="lk-topp"><h3>${esc(l.firma)}</h3><button class="knapp tekst" type="button" data-lev="${esc(l.id)}" aria-label="Endre ${esc(l.firma)}">Endre</button></div>
          ${l.kontakt ? `<p>${esc(l.kontakt)}</p>` : ''}${l.tlf ? `<p class="tlf">${esc(l.tlf)}</p>` : ''}${l.epost ? `<p class="epost">${esc(l.epost)}</p>` : ''}
          <p class="merkelapper">${l.erfaring === 'Tilbud' ? '<span class="grå">Ikke brukt ennå</span>' : ''}${l.eiendommer.map(eiendomsnavn).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</p>
          ${l.notat ? `<p class="hjelp">${esc(l.notat)}</p>` : ''}${kontaktknapper(l, l.eiendommer[0])}</article>`).join('')}</div></details>`).join('') || `<p class="tomt panel">${D.leverandorer.length ? 'Ingen passer med søket.' : 'Ingen leverandører ennå.'}</p>`;
      $('#lev-liste').querySelectorAll('[data-lev]').forEach(b => b.onclick = () => skjemaer.leverandorer(D.leverandorer.find(l => l.id === b.dataset.lev), visLeverandører));
      $('#lev-liste').querySelectorAll('[data-fag]').forEach(x => x.querySelector('summary').onclick = () => { x.open ? åpneFag.delete(x.dataset.fag) : åpneFag.add(x.dataset.fag); });
      kobleForespørsel($('#lev-liste'));
    };
    $('#lev-søk').oninput = e => { levFilter.søk = e.target.value; tegn(); };
    $('#lev-pid').onchange = e => { levFilter.pid = e.target.value; tegn(); };
    $('#lev-brukt').onchange = e => { levFilter.bareBrukt = e.target.checked; tegn(); };
    $('#ny-lev').onclick = () => skjemaer.leverandorer({}, visLeverandører);
    tegn();
  }

  // ---------- startpakke: en mappe på PC-en med portefolje.json og tegninger/<eiendom>/<kategori>/<fil> ----------
  async function visStartpakke() {
    await hent();
    main.innerHTML = `<a class="tilbake" href="#/">← Oversikt</a><div class="p-hode"><h1>Hent startpakken</h1>
      <p class="hjelp">Velg mappen «Startpakke portefølje» på PC-en. Det du har endret eller slettet selv, blir ikke rørt. Tegninger som ligger her fra før, hoppes over.</p></div>
      <div class="panel"><label class="felt">Mappen på PC-en<input type="file" id="sp-mappe" webkitdirectory multiple></label><div id="sp-status" role="status"></div></div>`;
    $('#sp-mappe').onchange = async e => {
      const filer = [...e.target.files], st = $('#sp-status');
      const deler = f => f.webkitRelativePath.split('/').slice(1);
      const j = filer.find(f => deler(f).join('/') === 'portefolje.json');
      if (!j) { st.innerHTML = '<p class="skjemafeil">Fant ikke portefolje.json i mappen. Har du valgt riktig mappe?</p>'; return; }
      e.target.disabled = true;
      try {
        const data = JSON.parse(await j.text());
        // Pakken bruker faste nøkler. Finn eiendommen på navnet, siden id-en kan være en annen her.
        const pid = {};
        for (const [nøkkel, navn] of Object.entries(data.eiendommer)) {
          const p = D.prosjekter.find(x => x.id === nøkkel) || D.prosjekter.find(x => x.navn.toLowerCase().replace(/\s/g, '') === navn.toLowerCase().replace(/\s/g, ''));
          if (!p) throw new Error(`Fant ikke eiendommen «${navn}».`);
          pid[nøkkel] = p.id;
        }
        const bytt = r => ({ ...r, ...(r.eiendom ? { eiendom: pid[r.eiendom] ?? '' } : {}), ...(r.eiendommer ? { eiendommer: r.eiendommer.map(x => pid[x]).filter(Boolean) } : {}) });
        const { eiendommer, ...samlinger } = data;
        st.innerHTML = '<p>Legger inn opplysningene …</p>';
        const s = await api('portefolje/startpakke', { metode: 'POST', data: Object.fromEntries(Object.entries(samlinger).map(([k, v]) => [k, v.map(bytt)])) });
        const tegninger = filer.filter(f => deler(f)[0] === 'tegninger' && deler(f).length === 4 && pid[deler(f)[1]]);
        const fra = {}; for (const id of new Set(tegninger.map(f => pid[deler(f)[1]]))) fra[id] = await api('filer?prosjekt=' + id);
        let lagt = 0, hoppet = 0, feilet = [];
        for (const [i, f] of tegninger.entries()) {
          const [, e1, kategori] = deler(f), id = pid[e1];
          if (fra[id].some(x => x.navn === f.name && x.storrelse === f.size)) { hoppet++; continue; }
          st.innerHTML = `<p>Laster opp dokument ${i + 1} av ${tegninger.length}: ${esc(f.name)}</p><progress max="${tegninger.length}" value="${i}"></progress>`;
          try { await lastOpp(f, id, kategori, () => {}); lagt++; } catch (x) { feilet.push(f.name); }
        }
        st.innerHTML = `<p><strong>Ferdig.</strong> ${s.nye} nye opplysninger, ${s.oppdatert} oppdatert og ${s.urort} urørt. ${lagt} dokumenter lastet opp${hoppet ? `, ${hoppet} lå her fra før` : ''}.</p>
          ${feilet.length ? `<p class="skjemafeil">Disse ble ikke lastet opp: ${feilet.map(esc).join(', ')}. Velg mappen på nytt for å prøve igjen.</p>` : ''}<p><a class="knapp" href="#/">Gå til oversikten</a></p>`;
      } catch (x) { st.innerHTML = `<p class="skjemafeil">${esc(x.message)}</p>`; }
      e.target.disabled = false;
    };
  }

  return { visOversikt, visOppgaver, visØkonomi, visEiendom, visLeverandører, visStartpakke, eiendomsskjema };
};
