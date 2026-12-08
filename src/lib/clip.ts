// Bouton « + Stage Tracker » : un favori à glisser dans la barre du navigateur (Réglages → Bouton d'ajout).
// Sur la page d'une offre, il lit ce que le navigateur affiche déjà (titre, données JobPosting, texte de la page
// ou texte sélectionné) et ouvre Stage Tracker sur /#ajout=<données>. Le fragment (#…) n'est jamais envoyé au
// serveur, et rien n'est enregistré sans un clic sur « Ajouter » dans l'ajout rapide pré-rempli.
// Fichier léger (chargé au démarrage) : la lecture de l'offre elle-même est dans lib/domain/clip-offer.ts.

/** Ce que le bouton envoie. Noms courts : tout passe dans l'adresse. */
export type Clip = {
  v: 1;
  /** adresse de la page */
  u: string;
  /** titre de l'onglet */
  t: string;
  /** og:title */
  o: string;
  /** og:site_name */
  s: string;
  /** données structurées contenant un JobPosting (au plus une) */
  j: string[];
  /** texte sélectionné, sinon texte principal de la page */
  x: string;
};

export const CLIP_LIMITS = { text: 20_000, jsonLd: 40_000 } as const;
const HASH_RE = /^#ajout=([A-Za-z0-9_-]+)$/;
const STORAGE_KEY = "stage-tracker:ajout";

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded: string): string {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Même encodage que le bouton (utile aux tests). */
export function encodeClip(clip: Clip): string {
  return toBase64Url(JSON.stringify(clip));
}

const str = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

/** Données du bouton, ou null si elles sont illisibles ou trop grosses. */
export function decodeClip(encoded: string): Clip | null {
  let data: unknown;
  try {
    data = JSON.parse(fromBase64Url(encoded));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const ok =
    d.v === 1 &&
    str(d.u, 4_000) &&
    str(d.t, 1_000) &&
    str(d.o, 1_000) &&
    str(d.s, 200) &&
    Array.isArray(d.j) &&
    d.j.length <= 1 &&
    d.j.every((s) => str(s, CLIP_LIMITS.jsonLd)) &&
    str(d.x, CLIP_LIMITS.text);
  return ok ? { v: 1, u: d.u as string, t: d.t as string, o: d.o as string, s: d.s as string, j: d.j as string[], x: d.x as string } : null;
}

/**
 * À appeler au chargement, avant tout affichage : met de côté les données de l'adresse (#ajout=…) et les retire
 * de la barre d'adresse. Elles survivent ainsi à un passage par la page de connexion (même onglet).
 */
export function captureClipFromUrl(): void {
  const match = HASH_RE.exec(window.location.hash);
  if (!match) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, match[1]);
  } catch {
    // stockage indisponible (navigation privée stricte) : l'ajout sera simplement ignoré
  }
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
}

/** Données mises de côté par captureClipFromUrl (une seule fois), `undefined` s'il n'y en a pas, null si illisibles. */
export function takeCapturedClip(): Clip | null | undefined {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return undefined;
  }
  return raw ? decodeClip(raw) : undefined;
}

// Le code du favori, exécuté sur la page de l'offre. Volontairement compact, sans dépendance, et sans rien lire
// d'autre que la page affichée. JSON.stringify produit toujours un texte valide pour encodeURIComponent.
const BOOKMARKLET = `(()=>{const q=s=>document.querySelector(s),m=p=>(q('meta[property="'+p+'"],meta[name="'+p+'"]')||{}).content||"",j=[...document.querySelectorAll('script[type="application/ld+json"]')].map(e=>e.textContent||"").filter(s=>s.length<=${CLIP_LIMITS.jsonLd}&&/JobPosting/.test(s)).slice(0,1),g=String(getSelection()||"").trim(),r=q("main,article,[role=main]")||document.body,d={v:1,u:location.href.slice(0,4000),t:document.title.slice(0,1000),o:m("og:title").slice(0,1000),s:m("og:site_name").slice(0,200),j,x:(g||r.innerText||"").slice(0,${CLIP_LIMITS.text})},b=btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");window.open(__ORIGIN__+"/#ajout="+b,"_blank","noopener")})()`;

/** Adresse `javascript:` du favori, pour ce site (chaque personne obtient le bouton de sa propre adresse). */
export function bookmarkletHref(origin: string): string {
  return `javascript:${encodeURIComponent(BOOKMARKLET.replace("__ORIGIN__", JSON.stringify(origin)))}`;
}
