// Dessin de V12 : l'index, la fiche sur le côté, et les mots soulignés en pointillé.

import { renvoisDe, repereDuNiveau, type Niveau, type Notion } from '../../../noyau/src/encyclopedie/encyclopedie';
import { NOMS_DES_NIVEAUX, sourceEtAdresse, type Encyclopedie } from '../vues/encyclopedie';
import { mesCartes, type AccesAuxCartes } from './cartes';
import { creerEcran } from './ecran';
import { element } from './elements';
import { onglets } from './onglets';

// Là où un mot n'est jamais rendu cliquable : ce qui se clique ou se saisit déjà, et les titres.
const JAMAIS_DANS = 'button, a, input, select, textarea, label, legend, summary, h1, h2, h3, svg, table, .carte-etiquettes, .mot-cliquable';

// Une fiche s'ouvre de l'index comme de n'importe quel mot du jeu : c'est ici qu'on sait qu'elle a
// été lue jusqu'au bout.
let signalerLaLecture: (fiche: string) => void = () => undefined;
export const suivreLesLectures = (signaler: (fiche: string) => void): void => void (signalerLaLecture = signaler);

export function ouvrirLEncyclopedie(encyclopedie: Encyclopedie, cartes: AccesAuxCartes): void {
  const { contenu } = creerEcran('Encyclopédie');
  const recherche = element('input', { type: 'search' });
  const liste = element('div', {});
  const lien = (nom: string, notion: string) => {
    const bouton = element('button', { class: 'ventes-voir', type: 'button' }, nom);
    bouton.addEventListener('click', () => ouvrirLaFiche(encyclopedie, notion));
    return bouton;
  };
  const alphabetique = () => {
    const trouves = encyclopedie.index(recherche.value);
    liste.replaceChildren(trouves.length === 0
      ? element('p', {}, 'Aucune fiche pour ce mot.')
      : element('ul', { class: 'encyclopedie-index' }, ...trouves.map((e) => element('li', {}, lien(e.forme, e.notion), ...(e.estUneVariante ? [element('span', { class: 'aide' }, ` : voir ${e.renvoieA}`)] : [])))));
  };
  recherche.addEventListener('input', alphabetique);
  contenu.append(...onglets('Index', 'encyclopedie', [
    { nom: 'De A à Z', contenu: () => {
      alphabetique();
      return [element('label', { class: 'essai-recherche' }, 'Chercher un mot', recherche), liste];
    } },
    { nom: 'Par thème', contenu: () => encyclopedie.parDiscipline().map(({ nom, notions }) =>
      element('section', {}, element('h2', {}, nom), element('ul', { class: 'encyclopedie-index' }, ...notions.map((n) => element('li', {}, lien(n.titre, n.id)))))) },
    { nom: 'Mes cartes', contenu: () => {
      const page = element('div', { class: 'mes-cartes' }, element('p', { role: 'status' }, 'Chargement de vos cartes…'));
      cartes.lire().then(
        (lues) => page.replaceChildren(...mesCartes(lues, cartes, (fiche) => ouvrirLaFiche(encyclopedie, fiche))),
        () => page.replaceChildren(element('p', { class: 'message' }, 'Vos cartes n’ont pas pu être chargées. Fermez cet écran et réessayez.')));
      return [page];
    } },
  ]));
}

// La fiche s'ouvre par-dessus ce que le joueur regarde, sans le fermer (U-0106).
function ouvrirLaFiche(encyclopedie: Encyclopedie, id: string): void {
  const notion = encyclopedie.notion(id);
  if (notion === undefined) return;
  const { dialogue, contenu, fermer } = creerEcran(notion.titre, 'fiche-titre');
  dialogue.classList.add('encyclopedie-fiche');
  contenu.append(
    ...onglets('Niveau', 'fiche', encyclopedie.niveaux(id).map((niveau) => ({ nom: NOMS_DES_NIVEAUX[niveau], contenu: () => texteDuNiveau(notion, niveau) }))),
    ...variantes(encyclopedie, id),
    ...renvois(encyclopedie, notion, fermer),
    element('section', {}, element('h2', {}, 'Sources'), element('ul', {}, ...notion.sources.map(source))),
    finDeLaFiche(id),
  );
}

// D-0329 P3 : la fiche est lue jusqu'au bout quand sa fin est passée à l'écran.
function finDeLaFiche(id: string): HTMLElement {
  const fin = element('p', { class: 'aide' }, 'Fin de la fiche.');
  const guet = new IntersectionObserver((vues) => {
    if (!vues.some((v) => v.isIntersecting)) return;
    guet.disconnect();
    signalerLaLecture(id);
  });
  guet.observe(fin);
  return fin;
}

function texteDuNiveau(notion: Notion, niveau: Niveau): HTMLElement[] {
  const repere = repereDuNiveau(niveau);
  const paragraphes = notion.textes[niveau]!.split(/\n\s*\n/).map((p) => element('p', {}, p));
  return repere === null ? paragraphes : [...paragraphes, element('p', { class: 'aide' }, `Repère : ${repere}.`)];
}

function variantes(encyclopedie: Encyclopedie, id: string): HTMLElement[] {
  const formes = encyclopedie.termes.filter((t) => t.notion === id).flatMap((t) => t.variantes);
  if (formes.length === 0) return [];
  const enClair = formes.map(({ forme, region, metier, epoque }) => {
    const usage = [region, metier, epoque].filter((x) => x !== undefined).join(', ');
    return element('li', {}, usage === '' ? forme : `${forme} (${usage})`);
  });
  return [element('section', {}, element('h2', {}, 'On dit aussi'), element('ul', {}, ...enClair))];
}

function renvois(encyclopedie: Encyclopedie, notion: Notion, fermer: () => void): HTMLElement[] {
  const vers = renvoisDe(notion, encyclopedie.notions);
  if (vers.length === 0) return [];
  const liens = vers.map(({ id, titre }) => {
    const bouton = element('button', { class: 'ventes-voir', type: 'button' }, titre);
    bouton.addEventListener('click', () => {
      fermer();
      ouvrirLaFiche(encyclopedie, id);
    });
    return element('li', {}, bouton);
  });
  return [element('section', {}, element('h2', {}, 'Voir aussi'), element('ul', {}, ...liens))];
}

function source(reference: string): HTMLElement {
  const { texte, adresse } = sourceEtAdresse(reference);
  // U-0068 : les liens externes s'ouvrent hors du jeu.
  return element('li', {}, texte, ...(adresse === null ? [] : [' ', element('a', { href: adresse, target: '_blank', rel: 'noopener noreferrer' }, 'Lire la source')]));
}

// U-0067 : partout où un mot du jeu a une fiche, il s'ouvre d'un clic. Les textes sont repris au
// fur et à mesure que les écrans les affichent, sans que chaque écran ait à y penser.
export function rendreLesMotsCliquables(encyclopedie: Encyclopedie): void {
  // Ce qui a déjà été découpé, et que le navigateur signale comme ajouté.
  const vus = new WeakSet<Node>();
  const traiter = (racine: Node) => {
    const textes: Text[] = [];
    const parcours = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    if (racine instanceof Text) textes.push(racine);
    while (parcours.nextNode()) textes.push(parcours.currentNode as Text);
    for (const texte of textes) {
      if (vus.has(texte) || texte.parentElement === null || texte.parentElement.closest(JAMAIS_DANS) !== null) continue;
      const morceaux = encyclopedie.decouper(texte.data);
      if (morceaux.every((m) => m.notion === null)) continue;
      const noeuds = morceaux.map(({ texte: t, notion }) => (notion === null ? document.createTextNode(t) : mot(t, notion)));
      noeuds.forEach((n) => vus.add(n));
      texte.replaceWith(...noeuds);
    }
  };
  const mot = (texte: string, notion: string) => {
    const bouton = element('button', { class: 'mot-cliquable', type: 'button' }, texte);
    bouton.addEventListener('click', () => ouvrirLaFiche(encyclopedie, notion));
    return bouton;
  };
  traiter(document.body);
  new MutationObserver((changements) => changements.forEach((c) => c.addedNodes.forEach(traiter))).observe(document.body, { childList: true, subtree: true });
}
