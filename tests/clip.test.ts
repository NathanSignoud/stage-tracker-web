import { afterEach, describe, expect, it, vi } from "vitest";
import { bookmarkletHref, captureClipFromUrl, decodeClip, encodeClip, takeCapturedClip, type Clip } from "@/lib/clip";
import { prefillFromClip } from "@/lib/domain/clip-offer";

const clip = (over: Partial<Clip> = {}): Clip => ({ v: 1, u: "https://exemple.fr/offre/42", t: "", o: "", s: "", j: [], x: "", ...over });

const JOB_POSTING = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "JobPosting",
  title: "Stage Data Scientist",
  hiringOrganization: { "@type": "Organization", name: "Mistral AI" },
  jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: "Paris" } },
  validThrough: "2027-01-31T23:59",
  description: "<p>Missions : entraîner des modèles.</p><p>Profil : Python, PyTorch.</p>",
});

afterEach(() => vi.unstubAllGlobals());

describe("bouton « + Stage Tracker » : encodage", () => {
  it("aller-retour sans perte (accents, émojis, retours à la ligne)", () => {
    const original = clip({ t: "Stagiaire IA – Équipe R&D", x: "Ligne 1 🚀\nCafé, crème « brûlée »", j: [JOB_POSTING] });
    const encoded = encodeClip(original);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeClip(encoded)).toEqual(original);
  });

  it("refuse les données illisibles, d'une autre version ou trop grosses", () => {
    expect(decodeClip("pas-du-base64-valide!!")).toBeNull();
    expect(decodeClip(encodeClip({ ...clip(), v: 2 } as unknown as Clip))).toBeNull();
    expect(decodeClip(encodeClip(clip({ x: "a".repeat(20_001) })))).toBeNull();
    expect(decodeClip(encodeClip(clip({ j: ["{}", "{}"] })))).toBeNull();
  });
});

describe("bouton « + Stage Tracker » : le favori", () => {
  /** Exécute le favori sur une fausse page et renvoie l'adresse qu'il ouvre. */
  function runOnPage(page: { title: string; text: string; selection?: string; meta?: Record<string, string>; jsonLd?: string[] }) {
    const opened: string[] = [];
    const main = { innerText: page.text };
    vi.stubGlobal("document", {
      title: page.title,
      body: main,
      querySelector: (selector: string) => {
        if (selector.startsWith("meta")) {
          const name = /property="([^"]+)"/.exec(selector)?.[1] ?? "";
          return page.meta?.[name] ? { content: page.meta[name] } : null;
        }
        return selector.startsWith("main") ? main : null;
      },
      querySelectorAll: () => (page.jsonLd ?? []).map((textContent) => ({ textContent })),
    });
    vi.stubGlobal("getSelection", () => page.selection ?? "");
    vi.stubGlobal("location", { href: "https://www.welcometothejungle.com/fr/companies/mistral/jobs/stage-ia" });
    vi.stubGlobal("window", { open: (url: string) => opened.push(url) });
    const href = bookmarkletHref("https://stage-tracker.exemple.workers.dev");
    expect(href.startsWith("javascript:")).toBe(true);
    new Function(decodeURIComponent(href.slice("javascript:".length)))();
    expect(opened).toHaveLength(1);
    return opened[0];
  }

  it("envoie titre, données JobPosting et texte à l'adresse de ce site", () => {
    const url = runOnPage({
      title: "Stage IA - Mistral AI | Welcome to the Jungle",
      text: "Stage IA\nMissions : entraîner des modèles. Café ☕",
      meta: { "og:title": "Stage IA", "og:site_name": "Welcome to the Jungle" },
      jsonLd: ['{"@type":"Organization"}', JOB_POSTING],
    });
    const match = /^https:\/\/stage-tracker\.exemple\.workers\.dev\/#ajout=([A-Za-z0-9_-]+)$/.exec(url);
    expect(match).not.toBeNull();
    const received = decodeClip(match![1]);
    expect(received).toMatchObject({
      u: "https://www.welcometothejungle.com/fr/companies/mistral/jobs/stage-ia",
      t: "Stage IA - Mistral AI | Welcome to the Jungle",
      o: "Stage IA",
      s: "Welcome to the Jungle",
      j: [JOB_POSTING],
      x: "Stage IA\nMissions : entraîner des modèles. Café ☕",
    });
  });

  it("n'envoie que le texte sélectionné quand il y en a un, et coupe les pages trop longues", () => {
    const selected = runOnPage({ title: "Offre", text: "Tout le reste de la page", selection: "  Seulement ceci  " });
    expect(decodeClip(selected.split("#ajout=")[1])?.x).toBe("Seulement ceci");

    const long = runOnPage({ title: "Offre", text: "é".repeat(50_000) });
    expect(decodeClip(long.split("#ajout=")[1])?.x).toHaveLength(20_000);
  });
});

describe("bouton « + Stage Tracker » : arrivée sur le site", () => {
  it("met les données de côté, nettoie l'adresse, puis ne les rend qu'une fois", () => {
    const store = new Map<string, string>();
    const replaceState = vi.fn();
    const encoded = encodeClip(clip({ t: "Offre" }));
    vi.stubGlobal("window", { location: { hash: `#ajout=${encoded}`, pathname: "/", search: "" } });
    vi.stubGlobal("history", { state: null, replaceState });
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });

    captureClipFromUrl();
    expect(replaceState).toHaveBeenCalledWith(null, "", "/");
    expect(takeCapturedClip()).toMatchObject({ t: "Offre" });
    expect(takeCapturedClip()).toBeUndefined();
  });
});

describe("bouton « + Stage Tracker » : lecture de l'offre", () => {
  it("préfère les données structurées JobPosting", () => {
    const prefill = prefillFromClip(clip({ t: "Titre de l'onglet", s: "Welcome to the Jungle", j: [JOB_POSTING], x: "Bruit de la page" }));
    expect(prefill).toMatchObject({
      company: "Mistral AI",
      title: "Stage Data Scientist",
      offerUrl: "https://exemple.fr/offre/42",
      location: "Paris",
      deadline: "2027-01-31",
      status: "to_apply",
    });
    expect(prefill.offerText).toContain("entraîner des modèles");
    expect(prefill.offerText).not.toContain("Bruit de la page");
  });

  it("sans données structurées : texte de la page, et jamais le nom du site d'annonces comme entreprise", () => {
    const prefill = prefillFromClip(
      clip({ t: "Stage IA | LinkedIn", o: "Stagiaire IA <b>Paris</b>", s: "LinkedIn", x: "Stagiaire IA\n\nMissions : RAG & agents." }),
    );
    expect(prefill.title).toBe("Stagiaire IA <b>Paris</b>");
    expect(prefill.company).toBe("");
    expect(prefill.offerText).toContain("Missions : RAG & agents.");
  });

  it("garde le nom du site quand c'est celui de l'entreprise (page carrière)", () => {
    expect(prefillFromClip(clip({ s: "Doctolib", x: "Stage" })).company).toBe("Doctolib");
  });

  it("n'accepte qu'un lien http(s)", () => {
    expect(prefillFromClip(clip({ u: "javascript:alert(1)", x: "Stage" })).offerUrl).toBe("");
  });
});
