import type { Clip } from "@/lib/clip";
import type { RemoteMode, Status } from "./constants";
import { parseOfferHtml } from "./offer-parsing";

// Lecture d'une offre envoyée par le bouton « + Stage Tracker » (lib/clip.ts) : on reconstitue une page minimale
// (données JobPosting + texte) pour réutiliser la même lecture que l'import par lien ; le titre et le nom du site
// viennent directement de ce que le bouton a lu.

export type ClipPrefill = {
  company: string;
  title: string;
  offerUrl: string;
  offerText: string | null;
  location: string | null;
  deadline: string | null;
  remote: RemoteMode | null;
  status: Status;
};

// Sites d'annonces : leur og:site_name n'est pas le nom de l'entreprise.
const JOB_BOARDS = /linkedin|indeed|welcome to the jungle|hellowork|jobteaser|glassdoor|monster|apec|france travail|meteojob|jobijoba|stepstone/i;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Lien http(s) uniquement, jamais javascript: ni data:. */
function httpUrl(raw: string): string {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export function clipToHtml(clip: Clip): string {
  const scripts = clip.j
    .map((json) => `<script type="application/ld+json">${json.replace(/<\/(script)/gi, "<\\/$1")}</script>`)
    .join("");
  const paragraphs = clip.x
    .split("\n")
    .map((line) => `<p>${esc(line)}</p>`)
    .join("");
  return `<html><head>${scripts}</head><body><main>${paragraphs}</main></body></html>`;
}

/** Champs de l'ajout rapide pré-remplis à partir de la page de l'offre. */
export function prefillFromClip(clip: Clip): ClipPrefill {
  const offer = parseOfferHtml(clipToHtml(clip));
  const site = clip.s.trim();
  const company = offer.company ?? (site && !JOB_BOARDS.test(site) ? site : "");
  return {
    company,
    title: offer.title ?? (clip.o.trim() || clip.t.trim()),
    offerUrl: httpUrl(clip.u),
    offerText: offer.offerText,
    location: offer.location,
    deadline: offer.deadline,
    remote: offer.remote,
    // On l'ajoute depuis la page où l'on va postuler : « À postuler » plutôt qu'« À explorer ».
    status: "to_apply",
  };
}
