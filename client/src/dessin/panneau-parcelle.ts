// Dessin de V2 : la fiche d'une parcelle, en quatre onglets (D-0265), et le total de
// plusieurs parcelles (D-0169).

import type { Bassin } from '../vues/bassin';
import { indicationDeClasseDeQualite, type ClasseDeQualite } from '../vues/charte';
import {
  additionner, chiffreEnGrand, enPourCent, foncier, historique, montantEstime, nomDeLEssence, phraseDeMarge, volumeEstime, volumes,
  type Ligne, type VueDeParcelle,
} from '../vues/fiche-de-parcelle';
import { element } from './elements';
import { barreDeParts, courbe, histogramme } from './graphiques';

const CLASSES: ClasseDeQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

const lignes = (contenu: Ligne[]) =>
  element('dl', { class: 'fiche-lignes' }, ...contenu.map(([intitule, valeur]) => element('div', {}, element('dt', {}, intitule), element('dd', {}, valeur))));

const aide = (texte: string) => element('p', { class: 'aide' }, texte);

export function ficheDeParcelle(p: VueDeParcelle, bassin: Bassin): HTMLElement[] {
  const [titre, , propriete] = bassin.infoBulle(p.unite);
  return [
    element('h2', {}, titre),
    element('p', {}, `${bassin.nomDuType(p.type)} · ${propriete}`),
    ...onglets([
      { nom: 'Peuplement', contenu: () => peuplement(p) },
      { nom: 'Foncier', contenu: () => [lignes(foncier(p, bassin.nomDeLaDesserte(p.desserte)))] },
      { nom: 'Actions', contenu: () => [aide('Cette forêt n’est pas à vous : vous pouvez la regarder, pas y travailler.')] },
      { nom: 'Historique', contenu: () => evenements(p) },
    ]),
  ];
}

export function ficheDeSelection(parcelles: VueDeParcelle[]): HTMLElement[] {
  const total = additionner(parcelles);
  return [element('div', { class: 'fiche-page' },
    lignes([['Bois sur pied', volumeEstime(total.volumeM3)], ['Valeur du bois sur pied', montantEstime(total.valeurCentimes)]]),
    ...essencesEtDiametres(total.essences, total.classes, total.volumesParClasseM3),
    aide('Volumes estimés à vue.'),
  )];
}

function peuplement(p: VueDeParcelle): HTMLElement[] {
  const [intitule, valeur] = chiffreEnGrand(p);
  if (p.volumeM3 < 1) return [enGrand(intitule, valeur), aide('Peuplement trop jeune : aucun arbre n’a encore la taille d’être compté.')];
  return [
    enGrand(intitule, valeur),
    lignes(volumes(p)),
    ...essencesEtDiametres(p.essences, p.classesDeDiametre, p.volumesParClasseM3),
    barreDeParts('Qualité habituelle de ces essences dans la région', CLASSES.map((classe) => {
      const { libelle, couleur } = indicationDeClasseDeQualite(classe);
      return { nom: libelle, part: p.qualites[classe], texte: enPourCent(p.qualites[classe]), couleur };
    })),
    courbe('Volume par hectare si personne ne coupe', 'années à partir d’aujourd’hui', p.projection.map(({ dansAns, volumeM3Ha }) => ({
      repere: dansAns === 0 ? 'Aujourd’hui' : `${dansAns} ans`,
      valeur: volumeM3Ha,
      texte: volumeEstime(volumeM3Ha),
    }))),
    aide(phraseDeMarge(p)),
  ];
}

function enGrand(intitule: string, valeur: string): HTMLElement {
  return element('p', { class: 'fiche-grand' }, element('strong', {}, valeur), element('span', {}, intitule));
}

// Les boutons d'essence filtrent l'histogramme (D-0265 point 2).
function essencesEtDiametres(essences: { essence: string; part: number }[], classes: string[], volumesM3: number[]): HTMLElement[] {
  const dessiner = (part: number, nom: string) =>
    histogramme(`Diamètres, ${nom}`, 'diamètre des arbres à 1,30 m, en cm', classes.map((classe, rang) => ({
      repere: rang === classes.length - 1 ? `${classe} et +` : classe,
      valeur: volumesM3[rang] * part,
      texte: volumeEstime(volumesM3[rang] * part),
    })));
  const cadre = element('div', {}, dessiner(1, 'toutes essences'));
  const bouton = (nom: string, part: number, titre: string, choisi: boolean) => {
    const b = element('button', { type: 'button', 'aria-pressed': String(choisi) }, nom, element('span', {}, enPourCent(part)));
    b.addEventListener('click', () => {
      liste.querySelectorAll('button').forEach((autre) => autre.setAttribute('aria-pressed', String(autre === b)));
      cadre.replaceChildren(dessiner(part, titre));
    });
    return element('li', {}, b);
  };
  const liste: HTMLElement = element('ul', { class: 'fiche-essences', 'aria-label': 'Essences' });
  // Une seule essence : rien à filtrer.
  const toutes = essences.length > 1 ? [bouton('Toutes', 1, 'toutes essences', true)] : [];
  liste.append(...toutes, ...essences.map((e) => bouton(nomDeLEssence(e.essence), e.part, nomDeLEssence(e.essence).toLowerCase(), essences.length === 1)));
  return [liste, cadre];
}

function evenements(p: VueDeParcelle): HTMLElement[] {
  const liste = historique(p);
  if (liste.length === 0) return [aide('Aucune coupe vendue ici depuis un an.')];
  return [element('ul', { class: 'fiche-historique' }, ...liste.map((texte) => element('li', {}, texte)))];
}

// ---------------------------------------------------------------- onglets

function onglets(liste: { nom: string; contenu: () => HTMLElement[] }[]): HTMLElement[] {
  const page = element('div', { class: 'fiche-page', role: 'tabpanel', id: 'fiche-page' });
  const barre = element('div', { class: 'fiche-onglets', role: 'tablist', 'aria-label': 'Fiche de la parcelle' });
  const boutons = liste.map(({ nom }, rang) => {
    const bouton = element('button', { type: 'button', role: 'tab', id: `fiche-onglet-${rang}`, 'aria-controls': 'fiche-page' }, nom);
    bouton.addEventListener('click', () => ouvrir(rang));
    return bouton;
  });
  const ouvrir = (rang: number) => {
    boutons.forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === rang));
      b.tabIndex = i === rang ? 0 : -1;
    });
    page.setAttribute('aria-labelledby', `fiche-onglet-${rang}`);
    page.replaceChildren(...liste[rang].contenu());
  };
  barre.addEventListener('keydown', (e) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (pas === undefined) return;
    const suivant = (boutons.findIndex((b) => b === document.activeElement) + pas + boutons.length) % boutons.length;
    ouvrir(suivant);
    boutons[suivant].focus();
  });
  barre.append(...boutons);
  ouvrir(0);
  return [barre, page];
}
