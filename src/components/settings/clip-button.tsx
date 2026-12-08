import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { Panel } from "@/components/page-header";
import { bookmarkletHref } from "@/lib/clip";

/** Bouton « + Stage Tracker » à glisser dans la barre de favoris (voir lib/clip.ts). */
export function ClipButtonPanel() {
  const link = useRef<HTMLAnchorElement>(null);

  // React refuse les liens javascript: dans href : on le pose directement sur l'élément.
  // L'adresse du favori est celle de ce site, pour que chaque personne invitée ait le sien.
  useEffect(() => {
    link.current?.setAttribute("href", bookmarkletHref(window.location.origin));
  }, []);

  return (
    <Panel title="Ajouter une offre en un clic">
      <div className="grid gap-4 py-2 text-[13px]">
        <p className="text-muted-foreground">
          Glisse ce bouton dans ta barre de favoris. Ensuite, sur la page d&apos;une offre, clique dessus : Stage Tracker s&apos;ouvre dans
          un nouvel onglet avec la candidature pré-remplie (entreprise, poste, lien, texte de l&apos;offre). Tu vérifies, puis
          « Ajouter ».
        </p>
        <div>
          <a
            ref={link}
            draggable
            onClick={(e) => e.preventDefault()}
            title="Glisse-moi dans ta barre de favoris"
            className="inline-flex cursor-grab items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm active:cursor-grabbing"
          >
            <Plus className="size-4" />
            Stage Tracker
          </a>
        </div>
        <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
          <li>Barre de favoris cachée : Ctrl+Maj+B (Cmd+Maj+B sur Mac).</li>
          <li>
            Page mal lue ? Sélectionne le texte de l&apos;offre avant de cliquer : seul le texte sélectionné est envoyé.
          </li>
          <li>
            Le bouton lit seulement la page affichée, au moment où tu cliques, et l&apos;envoie à ton Stage Tracker. Rien n&apos;est
            enregistré tant que tu n&apos;as pas cliqué sur « Ajouter ».
          </li>
          <li>Sur téléphone, colle plutôt le lien de l&apos;offre dans l&apos;ajout rapide (bouton +).</li>
        </ul>
      </div>
    </Panel>
  );
}
