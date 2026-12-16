// Plattformen til Brusletto Eiendom: innlogging, portefølje, eiendommer, dokumentarkiv og byggeregnskap.
// Alt lagres i Netlify Blobs (butikken «plattform»). Ingen data ligger i repoet.
//
// Store filer lastes opp og ned i deler på 4 MB, fordi Netlify-funksjoner tar inntil 6 MB per kall.
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { lagOkt, lesOkt, settKake, slettKake, hashPassord, lik, hemmelighet } from "../lib/okt.mts";

const DEL = 4 * 1024 * 1024;
const KATEGORIER = ["Tegninger", "Kontrakter", "Byggesak", "Bank og finansiering", "Salg", "Bilder", "Annet"];
const STANDARDPOSTER = ["Tomt", "Prosjektering og rådgivning", "Byggesak og gebyrer", "Grunnarbeid", "Betong og mur", "Tømrer og råbygg",
  "Tak", "Vinduer og dører", "Elektro", "Rør og sanitær", "Ventilasjon", "Kjøkken og innredning", "Overflater", "Utomhus",
  "Finanskostnader", "Uforutsett"];

type Bruker = { navn: string; rolle: "admin" | "familie"; salt: string; hash: string; opprettet: string };
type Brukere = Record<string, Bruker>;

const lager = () => getStore({ name: "plattform", consistency: "strong" });
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const feil = (melding: string, status = 400) => json({ feil: melding }, status);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nå = () => new Date().toISOString();

async function hent<T>(nøkkel: string, standard: T): Promise<T> {
  return ((await lager().get(nøkkel, { type: "json" })) as T) ?? standard;
}
const lagre = (nøkkel: string, data: unknown) => lager().setJSON(nøkkel, data);

const standardBruker = () => ((Netlify.env.get("PROFIL_BRUKER") || "job@reserva.as").trim().toLowerCase());

const EIENDOMMER = [
  { id: "heyerdahlsvei8", kjenn: /heyerdahl/i, navn: "Heyerdahls vei 8B", sted: "Slemdal, Oslo", status: "Til salgs", side: "/heyerdahlsvei8/" },
  { id: "tangenodden13", kjenn: /tangenodden/i, navn: "Tangenodden 13", sted: "Sandefjord", status: "Til salgs" },
  { id: "varden8", kjenn: /varden/i, navn: "Varden 8", sted: "Kvitfjell", status: "Til salgs", side: "/varden8/" },
  { id: "helleveien8f", kjenn: /helleveien\s*8\s*f/i, navn: "Helleveien 8F", sted: "Vinderen, Oslo", status: "Beholdes" },
];

// Legger bare til eiendommer som mangler. Det som finnes fra før, røres ikke.
async function prosjekter() {
  const p = await hent<any[]>("prosjekter", []);
  const mangler = EIENDOMMER.filter((e) => !p.some((x) => x.id === e.id || e.kjenn.test(x.navn || "")));
  if (mangler.length) {
    p.push(...mangler.map(({ kjenn, ...e }) => ({ ...e, opprettet: nå() })));
    await lagre("prosjekter", p);
  }
  return p;
}

// ---------- porteføljen: én samling per nøkkel, alltid lister med { id, endret, av, ... } ----------
const t = (n: number) => (v: unknown) => String(v ?? "").trim().slice(0, n);
const tallfelt = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : +String(v).replace(/\s|kr|%/g, "").replace(",", ".");
  return Number.isFinite(n) ? n : null;
};
const datofelt = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "");
const ja = (v: unknown) => !!v;
const liste = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x).trim().slice(0, 80)).filter(Boolean))].slice(0, 40) : []);
type Felter = Record<string, (v: unknown) => unknown>;
const SAMLINGER: Record<string, Felter> = {
  kasse: { navn: t(120), belop: tallfelt, dato: datofelt, rente: tallfelt, notat: t(600), anslag: ja },
  lan: { eiendom: t(60), bank: t(120), saldo: tallfelt, rente: tallfelt, nesteRente: datofelt, hyppighet: tallfelt, rentebelop: tallfelt, utloper: datofelt, kontakt: t(300), notat: t(800), anslag: ja },
  maal: { tekst: t(300), eiendom: t(60), frist: datofelt, ansvarlig: t(80), status: t(30), notat: t(800) },
  steg: { tekst: t(300), eiendom: t(60), frist: datofelt, ansvarlig: t(80), belop: tallfelt, ferdig: ja, notat: t(800) },
  muligheter: { eiendom: t(60), tittel: t(160), tekst: t(1500), kost: tallfelt, verdi: tallfelt, status: t(30), fag: liste },
  leverandorer: { firma: t(160), fag: t(80), kontakt: t(120), tlf: t(60), epost: t(160), eiendommer: liste, erfaring: t(30), notat: t(800) },
  fakta: { eiendom: t(60), verdi: tallfelt, prisantydning: tallfelt, notat: t(1500), punkter: t(3000) },
};
const vask = (samling: string, d: any) => Object.fromEntries(Object.entries(SAMLINGER[samling]).map(([k, f]) => [k, f(d?.[k])]));
const hentSamling = (s: string) => hent<any[]>(`portefolje/${s}`, []);

async function regnskap(pid: string) {
  return hent<any>(`regnskap/${pid}`, {
    poster: STANDARDPOSTER.map((navn) => ({ id: id(), navn, budsjett: 0 })),
    bilag: [],
    oppdatert: null,
  });
}

export default async (req: Request, _ctx: Context) => {
  const url = new URL(req.url);
  // (Netlify kan prøve /api/x.html eller /api/x/index.html som reserve; behandle dem likt.)
  const sti = url.pathname.replace(/^\/api\/?/, "").replace(/(\/index)?\.html?$/, "");
  const m = req.method;

  if (!hemmelighet()) return feil("Plattformen er ikke satt opp (PROFIL_PASSORD mangler i Netlify).", 503);

  // ---------- innlogging ----------
  if (sti === "logg-inn" && m === "POST") {
    const { epost = "", passord = "" } = await req.json().catch(() => ({}));
    const e = String(epost).trim().toLowerCase();
    const brukere = await hent<Brukere>("brukere", {});
    let ok = false;
    const b = brukere[e];
    if (b) ok = lik((await hashPassord(String(passord), b.salt)).hash, b.hash);
    else if (e === standardBruker() && lik(String(passord), hemmelighet())) {
      // Første innlogging: eieren av plattformen blir administrator.
      const h = await hashPassord(String(passord));
      brukere[e] = { navn: "Brusletto Eiendom", rolle: "admin", ...h, opprettet: nå() };
      await lagre("brukere", brukere);
      ok = true;
    }
    if (!ok) { await new Promise((r) => setTimeout(r, 700)); return feil("Feil e-post eller passord.", 401); }
    return json({ ok: true }, 200, { "set-cookie": settKake(await lagOkt(e)) });
  }
  if (sti === "logg-ut") return json({ ok: true }, 200, { "set-cookie": slettKake() });

  // ---------- alt under krever innlogging ----------
  const epost = await lesOkt(req);
  const brukere = await hent<Brukere>("brukere", {});
  const meg = epost ? brukere[epost] : null;
  if (!epost || !meg) return feil("Du må logge inn.", 401);
  const admin = meg.rolle === "admin";

  if (sti === "meg") return json({ epost, navn: meg.navn, rolle: meg.rolle, kategorier: KATEGORIER });

  if (sti === "passord" && m === "POST") {
    const { gammelt = "", nytt = "" } = await req.json();
    if (String(nytt).length < 8) return feil("Det nye passordet må ha minst 8 tegn.");
    if (!lik((await hashPassord(String(gammelt), meg.salt)).hash, meg.hash)) return feil("Det nåværende passordet stemmer ikke.");
    Object.assign(meg, await hashPassord(String(nytt)));
    await lagre("brukere", brukere);
    return json({ ok: true });
  }

  // ---------- brukere (bare administrator) ----------
  if (sti === "brukere") {
    if (!admin) return feil("Bare administrator kan endre brukere.", 403);
    if (m === "GET") return json(Object.entries(brukere).map(([e, b]) => ({ epost: e, navn: b.navn, rolle: b.rolle, opprettet: b.opprettet })));
    if (m === "POST") {
      const { navn = "", epost: ny = "", passord = "", rolle = "familie" } = await req.json();
      const e = String(ny).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return feil("Skriv inn en gyldig e-postadresse.");
      if (String(passord).length < 8) return feil("Passordet må ha minst 8 tegn.");
      if (!String(navn).trim()) return feil("Skriv inn navnet.");
      const fantes = !!brukere[e];
      brukere[e] = { navn: String(navn).trim(), rolle: rolle === "admin" ? "admin" : "familie", ...(await hashPassord(String(passord))), opprettet: brukere[e]?.opprettet ?? nå() };
      await lagre("brukere", brukere);
      return json({ ok: true, oppdatert: fantes });
    }
    if (m === "DELETE") {
      const e = (url.searchParams.get("epost") || "").toLowerCase();
      if (e === epost) return feil("Du kan ikke slette deg selv.");
      delete brukere[e];
      await lagre("brukere", brukere);
      return json({ ok: true });
    }
  }

  // ---------- prosjekter ----------
  if (sti === "prosjekter") {
    const liste = await prosjekter();
    if (m === "GET") return json(liste);
    if (m === "POST") {
      const { navn = "", sted = "" } = await req.json();
      if (!String(navn).trim()) return feil("Skriv inn navnet på prosjektet.");
      const p = { id: id(), navn: String(navn).trim(), sted: String(sted).trim(), status: "Under arbeid", opprettet: nå() };
      liste.push(p); await lagre("prosjekter", liste);
      return json(p);
    }
    if (m === "PUT") {
      const d = await req.json();
      const p = liste.find((x) => x.id === d.id);
      if (!p) return feil("Fant ikke prosjektet.", 404);
      for (const k of ["navn", "sted", "status"]) if (typeof d[k] === "string") p[k] = d[k].trim();
      await lagre("prosjekter", liste);
      return json(p);
    }
  }

  // ---------- portefølje ----------
  if (sti === "portefolje" && m === "GET") {
    const navn = Object.keys(SAMLINGER);
    const [p, ...rader] = await Promise.all([prosjekter(), ...navn.map(hentSamling)]);
    return json({ prosjekter: p, ...Object.fromEntries(navn.map((n, i) => [n, rader[i]])) });
  }
  if (sti === "portefolje" && (m === "POST" || m === "DELETE")) {
    const d = m === "POST" ? await req.json() : Object.fromEntries(url.searchParams);
    const samling = String(d.samling || "");
    if (!Object.hasOwn(SAMLINGER, samling)) return feil("Ukjent samling.");
    const rader = await hentSamling(samling);
    const post = m === "POST" ? d.post || {} : d;
    const fra = rader.find((x) => x.id === post.id);
    if (post.id && !fra) return feil("Denne er slettet av noen andre. Last siden på nytt.", 404);
    if (fra && post.endret !== fra.endret) return feil("Noen andre har endret dette i mellomtiden. Last siden på nytt og prøv igjen.", 409);
    if (m === "DELETE") {
      await lagre(`portefolje/${samling}`, rader.filter((x) => x.id !== post.id));
      // Husk det som er slettet, så startpakken ikke legger det inn igjen.
      const borte = await hent<string[]>("portefolje/slettet", []);
      await lagre("portefolje/slettet", [...borte, post.id].slice(-2000));
      return json({ ok: true });
    }
    const ny = { ...vask(samling, post), id: fra?.id ?? id(), endret: nå(), av: meg.navn };
    if (fra) rader[rader.indexOf(fra)] = ny; else rader.push(ny);
    if (rader.length > 2000) return feil("Listen er full.");
    await lagre(`portefolje/${samling}`, rader);
    return json(ny);
  }
  // Startpakke: legger inn det som mangler. Overskriver aldri noe en person har endret eller slettet.
  if (sti === "portefolje/startpakke" && m === "POST") {
    const d = await req.json();
    const borte = new Set(await hent<string[]>("portefolje/slettet", []));
    const sum = { nye: 0, oppdatert: 0, urort: 0 };
    for (const samling of Object.keys(SAMLINGER)) {
      const inn = Array.isArray(d[samling]) ? d[samling].slice(0, 1000) : [];
      if (!inn.length) continue;
      const rader = await hentSamling(samling);
      for (const r of inn) {
        const rid = "sp-" + String(r.id || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
        if (rid === "sp-" || borte.has(rid)) { sum.urort++; continue; }
        const fra = rader.find((x) => x.id === rid);
        if (fra && fra.av !== "Startpakke") { sum.urort++; continue; }
        const ny = { ...vask(samling, r), id: rid, endret: nå(), av: "Startpakke" };
        if (fra) { rader[rader.indexOf(fra)] = ny; sum.oppdatert++; } else { rader.push(ny); sum.nye++; }
      }
      await lagre(`portefolje/${samling}`, rader);
    }
    return json(sum);
  }

  // ---------- dokumentarkiv ----------
  if (sti === "filer" && m === "GET") {
    const pid = url.searchParams.get("prosjekt") || "";
    return json(await hent<any[]>(`filer/${pid}`, []));
  }
  if (sti === "filer/start" && m === "POST") {
    const { prosjekt, navn, type, storrelse, kategori, filDato } = await req.json();
    if (!(await prosjekter()).some((p) => p.id === prosjekt)) return feil("Fant ikke prosjektet.", 404);
    const fid = id();
    await lagre(`opplasting/${fid}`, { prosjekt, navn: String(navn).slice(0, 200), type: String(type || "application/octet-stream"),
      filDato: Number.isFinite(Date.parse(filDato)) ? new Date(filDato).toISOString() : null,
      storrelse: +storrelse || 0, kategori: KATEGORIER.includes(kategori) ? kategori : "Annet", deler: Math.max(1, Math.ceil((+storrelse || 0) / DEL)) });
    return json({ id: fid, del: DEL });
  }
  if (sti === "filer/del" && m === "PUT") {
    const fid = url.searchParams.get("id") || "", n = +(url.searchParams.get("n") || 0);
    const info = await hent<any>(`opplasting/${fid}`, null) ?? (await hent<any>(`fil/${fid}`, null));
    if (!info || n < 0 || n >= info.deler) return feil("Ukjent opplasting.", 404);
    const buf = await req.arrayBuffer();
    if (buf.byteLength > DEL + 1024) return feil("Delen er for stor.", 413);
    await lager().set(`fildel/${fid}/${n}`, buf);
    return json({ ok: true });
  }
  if (sti === "filer/ferdig" && m === "POST") {
    const { id: fid } = await req.json();
    const info = await hent<any>(`opplasting/${fid}`, null);
    if (!info) return feil("Ukjent opplasting.", 404);
    const meta = { id: fid, navn: info.navn, type: info.type, storrelse: info.storrelse, kategori: info.kategori, deler: info.deler, filDato: info.filDato ?? null, lastetOpp: nå(), av: meg.navn };
    const liste = await hent<any[]>(`filer/${info.prosjekt}`, []);
    liste.unshift(meta);
    await lagre(`filer/${info.prosjekt}`, liste);
    await lagre(`fil/${fid}`, { ...meta, prosjekt: info.prosjekt });
    await lager().delete(`opplasting/${fid}`);
    return json(meta);
  }
  if (sti === "filer/del" && m === "GET") {
    const fid = url.searchParams.get("id") || "", n = +(url.searchParams.get("n") || 0);
    const data = await lager().get(`fildel/${fid}/${n}`, { type: "arrayBuffer" });
    if (!data) return feil("Fant ikke filen.", 404);
    return new Response(data, { headers: { "content-type": "application/octet-stream", "cache-control": "private, no-store" } });
  }
  if (sti === "filer" && m === "PUT") {
    const { id: fid, prosjekt, navn, kategori } = await req.json();
    const liste = await hent<any[]>(`filer/${prosjekt}`, []);
    const f = liste.find((x) => x.id === fid);
    if (!f) return feil("Fant ikke filen.", 404);
    if (typeof navn === "string" && navn.trim()) f.navn = navn.trim().slice(0, 200);
    if (KATEGORIER.includes(kategori)) f.kategori = kategori;
    await lagre(`filer/${prosjekt}`, liste);
    return json(f);
  }
  if (sti === "filer" && m === "DELETE") {
    const fid = url.searchParams.get("id") || "", pid = url.searchParams.get("prosjekt") || "";
    const liste = await hent<any[]>(`filer/${pid}`, []);
    const f = liste.find((x) => x.id === fid);
    if (!f) return feil("Fant ikke filen.", 404);
    await lagre(`filer/${pid}`, liste.filter((x) => x.id !== fid));
    for (let n = 0; n < f.deler; n++) await lager().delete(`fildel/${fid}/${n}`);
    await lager().delete(`fil/${fid}`);
    return json({ ok: true });
  }

  // ---------- byggeregnskap ----------
  if (sti === "regnskap") {
    const pid = url.searchParams.get("prosjekt") || "";
    if (!(await prosjekter()).some((p) => p.id === pid)) return feil("Fant ikke prosjektet.", 404);
    if (m === "GET") return json(await regnskap(pid));
    if (m === "PUT") {
      const d = await req.json();
      const nåværende = await regnskap(pid);
      if (nåværende.oppdatert && d.oppdatert !== nåværende.oppdatert)
        return feil("Noen andre har endret regnskapet i mellomtiden. Last siden på nytt og prøv igjen.", 409);
      const tall = (v: unknown) => Math.round((+String(v).replace(/\s/g, "").replace(",", ".") || 0) * 100) / 100;
      const ny = {
        poster: (d.poster || []).slice(0, 200).map((p: any) => ({ id: String(p.id || id()), navn: String(p.navn || "").slice(0, 120), budsjett: tall(p.budsjett) })),
        bilag: (d.bilag || []).slice(0, 5000).map((b: any) => ({ id: String(b.id || id()), dato: String(b.dato || "").slice(0, 10), leverandor: String(b.leverandor || "").slice(0, 120),
          post: String(b.post || ""), belop: tall(b.belop), notat: String(b.notat || "").slice(0, 500), fil: b.fil ? String(b.fil) : null, av: String(b.av || meg.navn) })),
        oppdatert: nå(), av: meg.navn,
      };
      await lagre(`regnskap/${pid}`, ny);
      return json(ny);
    }
  }

  return feil("Ukjent forespørsel.", 404);
};

export const config: Config = { path: "/api/*" };
