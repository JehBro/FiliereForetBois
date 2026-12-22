// Coupe jardinée de la futaie irrégulière (D-0227 F3).

import { volumeSurPied, type EtatParcelleIrreguliere } from './croissance';
import type { VolumeParHa } from './grandeurs';

export interface OptionsJardinage {
  // Le joueur choisit de commencer par les gros ou par les petits bois.
  ordre: 'gros_d_abord' | 'petits_d_abord';
  // prelevement_max_jardinage : part du sur-pied à ne pas dépasser.
  prelevementMax: number;
}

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
