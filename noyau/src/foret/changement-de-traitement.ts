// Passer une forêt de la futaie régulière à l'irrégulière, ou l'inverse (U-0038, D-0020, D-0233).
//
// Vers l'irrégulier, le changement vaut tout de suite. Vers le régulier, il attend une coupe qui
// renouvelle tout : d'ici là, la forêt pousse et se coupe comme une futaie irrégulière.

import { puissance } from '../calcul/fonctions';
import { repartitionA, volumeSurPied } from './croissance';
import { versM3ParHa } from './grandeurs';
import type { LoisDePeuplement, TypeDePeuplement } from './lois-du-fichier';
import type { UniteForestiere } from './module-croissance';
import { apresUneCoupeVersLeRegulier, enConversion } from './transition';

export type TraitementChoisi = 'regulier' | 'irregulier';

type Lecture = (type: TypeDePeuplement, irregulier: boolean) => LoisDePeuplement;

// D-0020 : ni les résineux de plantation, ni la peupleraie, ni le taillis ne laissent le choix.
// Les feuillus irréguliers forment un seul type, quelle que soit l'essence.
const TYPE_IRREGULIER: Partial<Record<TypeDePeuplement, TypeDePeuplement>> = { '1': '3', '2': '3', '5': '5' };
const CHENES = ['chene_rouvre', 'chene_pedoncule', 'chene_pubescent'];

// Ce que le propriétaire peut choisir aujourd'hui, ou null.
export function autreTraitement({ type, peuplement, conversion }: UniteForestiere): TraitementChoisi | null {
  if (peuplement.traitement === 'irregulier') return conversion === 'regulier' ? 'irregulier' : 'regulier';
  return peuplement.traitement === 'regulier' && TYPE_IRREGULIER[type] !== undefined ? 'irregulier' : null;
}

export function changerDeTraitement(unite: UniteForestiere, lois: Lecture): UniteForestiere {
  const vers = autreTraitement(unite);
  if (vers === null) throw new RangeError(`unité ${unite.id} : son type ne laisse pas le choix du traitement (D-0020)`);
  const { peuplement } = unite;
  if (peuplement.traitement === 'irregulier') return { ...unite, conversion: vers };
  const type = TYPE_IRREGULIER[unite.type]!;
  const loi = lois(type, true);
  if (loi.traitement !== 'irregulier') throw new Error(`le type ${type} n'a pas de lois en irrégulier`);
  return {
    ...unite,
    type,
    conversion: vers,
    // D-0233 X1 : le capital est le volume sur pied, et les diamètres ne changent pas.
    peuplement: { traitement: 'irregulier', groupe: loi.groupe, volumeParClasse: peuplement.volumeParClasse, fertilite: memeStation(peuplement.fertilite, lois(unite.type, false), loi) },
  };
}

// D-0233 X2 : la coupe rase fait commencer le régime régulier, à l'âge zéro.
export function renouvelerEnRegulier(unite: UniteForestiere, lois: Lecture): UniteForestiere {
  const { conversion: _finie, jardinage: _sansObjet, ...reste } = unite;
  const { peuplement } = unite;
  if (peuplement.traitement !== 'irregulier') return unite;
  const type = unite.type === '3' ? typeRegulierDesFeuillus(unite) : unite.type;
  const fertilite = memeStation(peuplement.fertilite, lois(unite.type, true), lois(type, false));
  return { ...reste, type, peuplement: { ...apresUneCoupeVersLeRegulier(peuplement, 'rase'), fertilite } as UniteForestiere['peuplement'] };
}

// D-0233 X1 : « en conversion » tant que les diamètres sont loin de ceux d'une futaie irrégulière.
export function conversionEnCours({ type, peuplement, conversion }: UniteForestiere, lois: Lecture, tolerance: number): TraitementChoisi | null {
  if (conversion === undefined || peuplement.traitement !== 'irregulier') return null;
  if (conversion === 'regulier') return conversion;
  const loi = lois(type, true);
  if (loi.traitement !== 'irregulier') return null;
  const cible = repartitionA(versM3ParHa(volumeSurPied(peuplement)), loi.tranches);
  return enConversion(peuplement, cible, tolerance) ? conversion : null;
}

// Les chênes ont leur propre type en régulier.
function typeRegulierDesFeuillus({ essences }: UniteForestiere): TypeDePeuplement {
  const principale = essences.reduce((plus, e) => (e.dixMilliemes > plus.dixMilliemes ? e : plus)).essence;
  return CHENES.includes(principale) ? '1' : '2';
}

// D-0284 P2 : la station ne change pas, mais chaque type y répond avec son propre exposant.
const memeStation = (fertilite: number, avant: LoisDePeuplement, apres: LoisDePeuplement): number =>
  (avant.exposantDeFertilite === 0 ? 1 : puissance(fertilite, apres.exposantDeFertilite / avant.exposantDeFertilite));
