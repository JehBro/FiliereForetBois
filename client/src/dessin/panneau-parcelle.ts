// Dessin de V2 : la fiche d'une parcelle, en quatre onglets (D-0265), et le total de
// plusieurs parcelles (D-0169).

import type { Bassin } from '../vues/bassin';
import { indicationDeClasseDeQualite, type ClasseDeQualite } from '../vues/charte';
import {
  additionner, apercu, chiffreEnGrand, classeEnClair, enPourCent, foncier, historique, montantEstime, nomDeLEssence, phraseDeLExpertise, volumeEstime, volumes,
  type Ligne, type VueDeParcelle, type VueDExpertise,
} from '../vues/fiche-de-parcelle';
import { actionsDeLaParcelle, demanderUneExpertise, type Commander } from './actions-de-parcelle';
import { element } from './elements';
import { barreDeParts, courbe, histogramme } from './graphiques';
import type { LireLePlan } from './redessin';
import { onglets } from './onglets';

const CLASSES: ClasseDeQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

const lignes = (contenu: Ligne[]) =>
  element('dl', { class: 'fiche-lignes' }, ...contenu.map(([intitule, valeur]) => element('div', {}, element('dt', {}, intitule), element('dd', {}, valeur))));

const aide = (texte: string) => element('p', { class: 'aide' }, texte);

export function ficheDeParcelle(p: VueDeParcelle, bassin: Bassin, commander: Commander, ongletOuvert: { rang: number }, lireLePlan: LireLePlan): HTMLElement[] {
  const [titre, , propriete] = bassin.infoBulle(p.unite);
  return [
    element('h2', {}, titre),
    element('p', {}, `${bassin.nomDuType(p.type)} · ${propriete}`),
    ...onglets('Fiche de la parcelle', 'fiche', [
      { nom: 'Peuplement', contenu: () => [...peuplement(p), demanderUneExpertise(p, commander)] },
      { nom: 'Foncier', contenu: () => [lignes(foncier(p, bassin.nomDeLaDesserte(p.desserte)))] },
      { nom: 'Actions', contenu: () => actionsDeLaParcelle(p, commander, lireLePlan) },
      { nom: 'Historique', contenu: () => evenements(p) },
    ], ongletOuvert),
  ];
}

export function ficheDeSelection(parcelles: VueDeParcelle[]): HTMLElement[] {
  const total = additionner(parcelles);
  if (total === null) return [aide('Aucune de ces parcelles n’est expertisée : leur volume est inconnu.')];
  return [element('div', { class: 'fiche-page' },
    lignes([['Bois sur pied', volumeEstime(total.volumeM3)], ['Valeur du bois sur pied', montantEstime(total.valeurCentimes)]]),
    ...essencesEtDiametres(total.essences, total.classes, total.volumesParClasseM3),
    aide(total.expertisees === parcelles.length ? 'Volumes tirés des expertises.' : `Volumes des ${total.expertisees} parcelles expertisées, sur ${parcelles.length}.`),
  )];
}

// D-0302 : sans expertise, seulement ce qui se voit du chemin.
function peuplement(p: VueDeParcelle): HTMLElement[] {
  if (p.expertise !== null) return expertise(p.expertise);
  const [intitule, valeur] = classeEnClair(p.classe);
  return [enGrand(intitule, valeur), lignes(apercu(p).filter(([nom]) => nom !== intitule))];
}

function expertise(e: VueDExpertise): HTMLElement[] {
  const [intitule, valeur] = chiffreEnGrand(e);
  if (e.volumeM3 < 1) return [enGrand(intitule, valeur), aide('Peuplement trop jeune : aucun arbre n’a encore la taille d’être compté.'), aide(phraseDeLExpertise(e))];
  return [
    enGrand(intitule, valeur),
    lignes(volumes(e)),
    ...essencesEtDiametres(e.essences, e.classesDeDiametre, e.volumesParClasseM3),
    barreDeParts('Qualité habituelle de ces essences dans la région', CLASSES.map((classe) => {
      const { libelle, couleur } = indicationDeClasseDeQualite(classe);
      return { nom: libelle, part: e.qualites[classe], texte: enPourCent(e.qualites[classe]), couleur };
    })),
    courbe('Volume par hectare si personne ne coupe', 'années après l’expertise', e.projection.map(({ dansAns, volumeM3Ha }) => ({
      repere: dansAns === 0 ? 'Visite' : `${dansAns} ans`,
      valeur: volumeM3Ha,
      texte: volumeEstime(volumeM3Ha),
    }))),
    aide(phraseDeLExpertise(e)),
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
  if (liste.length === 0) return [aide('Rien à signaler ici depuis un an.')];
  return [element('ul', { class: 'fiche-historique' }, ...liste.map((texte) => element('li', {}, texte)))];
}
