// Coupe jardinée de la futaie irrégulière (D-0227 F3).

import { volumeSurPied, type EtatParcelleIrreguliere } from './croissance';
import type { VolumeParHa } from './grandeurs';
import { lireNombre, type Parametres } from '../parametres';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
// D-0227 F3 : « réglable de 8 à 15 ».
export const BORNES_DE_LA_ROTATION = { min: 8, max: 15 }; // constante : D-0227 F3

// D-0406 P1 : « part enlevée de 1 à 25 % » ; le plafond est au fichier.
const PART_MINIMALE = 0.01; // constante : D-0406 P1

export interface OptionsJardinage {
  // Le joueur choisit de commencer par les gros ou par les petits bois.
  ordre: 'gros_d_abord' | 'petits_d_abord';
  // prelevement_max_jardinage : part du sur-pied à ne pas dépasser.
  prelevementMax: number;
}

// Ce que le propriétaire choisit pour sa futaie irrégulière (U-0020).
export interface ReglageDuJardinage extends OptionsJardinage {
  rotationAnnees: number;
}

// D-0131 P1, D-0227 F3 : la conduite d'une forêt dont personne n'a rien réglé, et celle des bots.
export const jardinageParDefaut = (p: Parametres): ReglageDuJardinage =>
  ({ rotationAnnees: lireNombre(p, 'rotation_jardinage'), prelevementMax: lireNombre(p, 'prelevement_max_jardinage'), ordre: 'gros_d_abord' });

export const reglageDuJardinagePermis = ({ rotationAnnees, prelevementMax }: ReglageDuJardinage, p: Parametres): boolean =>
  rotationAnnees >= BORNES_DE_LA_ROTATION.min && rotationAnnees <= BORNES_DE_LA_ROTATION.max && prelevementMax >= PART_MINIMALE && prelevementMax <= lireNombre(p, 'prelevement_max_jardinage');

// D-0406 P1 et P2 : une forêt jamais coupée dans la partie compte sa rotation depuis le premier jour.
export const prochainPassageLe = (dernierPassageLe: number | undefined, rotationAnnees: number): number => (dernierPassageLe ?? 0) + rotationAnnees * JOURS_PAR_AN;

// D-0227 F3 : on prélève l'excédent des classes au-dessus de leur cible, dans
// l'ordre choisi, sans dépasser prelevementMax du volume sur pied. Une classe
// sous sa cible n'est jamais touchée.
export function couperEnJardinant(
  etat: EtatParcelleIrreguliere,
  cibleParClasse: VolumeParHa[],
  options: OptionsJardinage,
): { etat: EtatParcelleIrreguliere; preleveParClasse: VolumeParHa[] } {
  if (cibleParClasse.length !== etat.volumeParClasse.length) {
    throw new RangeError('la cible n\'a pas le même nombre de classes que la parcelle');
  }
  if (!Number.isFinite(options.prelevementMax) || options.prelevementMax < 0 || options.prelevementMax > 1) {
    throw new RangeError(`prélèvement maximal refusé : ${options.prelevementMax}`);
  }
  let resteAPrelever = Math.round(volumeSurPied(etat) * options.prelevementMax);
  const preleveParClasse = etat.volumeParClasse.map(() => 0);
  const classes = etat.volumeParClasse.map((_, classe) => classe);
  if (options.ordre === 'gros_d_abord') classes.reverse();
  for (const classe of classes) {
    const excedent = Math.max(0, etat.volumeParClasse[classe] - cibleParClasse[classe]);
    const preleve = Math.min(excedent, resteAPrelever);
    preleveParClasse[classe] = preleve;
    resteAPrelever -= preleve;
  }
  const volumeParClasse = etat.volumeParClasse.map((volume, classe) => volume - preleveParClasse[classe]);
  return { etat: { ...etat, volumeParClasse }, preleveParClasse };
}

// D-0227 F3 : la coupe jardinée repasse tous les rotation_jardinage ans.
export function estAnneeDeJardinage(anneeDuDernierPassage: number, annee: number, rotationJardinage: number): boolean {
  if (!Number.isSafeInteger(rotationJardinage) || rotationJardinage <= 0) {
    throw new RangeError(`rotation du jardinage refusée : ${rotationJardinage}`);
  }
  const anneesEcoulees = annee - anneeDuDernierPassage;
  return anneesEcoulees > 0 && anneesEcoulees % rotationJardinage === 0;
}
