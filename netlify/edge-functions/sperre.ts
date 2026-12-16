// Interne filer (AI-instruksjoner, læringslogg, referanser, kildekode) skal aldri kunne leses på nettet.
// Reglene i netlify.toml skiller mellom store og små bokstaver, men Netlify finner filen uansett
// (/ai_os.md gir AI_OS.md). Her sammenlignes adressen dekodet og med små bokstaver.
import type { Config } from "@netlify/edge-functions";

const MAPPER = /^\/(references|docs|netlify|\.github)(\/|$)/;
const FILER = /\.(md|mdx|py|ts|mts|toml|lock)\/?$|^\/package(-lock)?\.json\/?$|^\/\.gitignore$/;

export default (req: Request) => {
  let sti = new URL(req.url).pathname;
  try { sti = decodeURIComponent(sti); } catch { /* ugyldig koding: bruk adressen som den er */ }
  sti = sti.toLowerCase().replace(/\/{2,}/g, "/");
  if (!MAPPER.test(sti) && !FILER.test(sti)) return;
  return new Response("Fant ikke siden.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
};

export const config: Config = { path: "/*", excludedPath: ["/assets/*", "/api/*"], onError: "bypass" };
