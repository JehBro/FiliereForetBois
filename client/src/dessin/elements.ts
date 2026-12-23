// Petites aides pour construire la page. Les textes passent toujours par le navigateur comme
// du texte, jamais comme du HTML : un pseudonyme ne peut rien injecter.

type Enfant = Node | string;

export function element<N extends keyof HTMLElementTagNameMap>(
  nom: N,
  attributs: Record<string, string> = {},
  ...enfants: Enfant[]
): HTMLElementTagNameMap[N] {
  const noeud = document.createElement(nom);
  for (const [cle, valeur] of Object.entries(attributs)) noeud.setAttribute(cle, valeur);
  noeud.append(...enfants);
  return noeud;
}

// `svg` vient toujours du code du jeu (icônes, paysages), jamais du serveur ni du joueur.
// Le dessin est décoratif : l'information est aussi écrite à côté.
export function dessin(svg: string, classe: string): HTMLElement {
  const cadre = element('span', { class: classe, 'aria-hidden': 'true' });
  cadre.innerHTML = svg;
  return cadre;
}
