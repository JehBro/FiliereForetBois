// Coût d'un chantier d'exploitation.
//
// D-0189 L9 : un seul niveau de coût. Somme des postes de la chaîne (S-0163),
// majorée de la structure et de la marge, plus l'organisation par m³ (S-0157).

import { versM3, type Volume } from '../foret/grandeurs';

export type NomDeChaine = 'manuelle' | 'mecanisee' | 'cable' | 'cheval';

export interface PosteDeChaine {
  nom: string;
  coutCentimesParM3: number;
}

export interface ChaineExploitation {
  nom: NomDeChaine;
  postes: PosteDeChaine[];
  rendementM3ParJour: number;
}

export interface ParametresCoutExploitation {
  tauxStructureEtMarge: number;
  organisationCentimesParM3: number;
}

const MILLIEMES = 1000; // constante : le taux est compté en millièmes, pour rester en entiers

export function coutDuChantier(chaine: ChaineExploitation, volume: Volume, parametres: ParametresCoutExploitation): number {
  if (!Number.isSafeInteger(volume) || volume < 0) throw new RangeError(`volume refusé : ${volume}`);
  const tauxEnMilliemes = Math.round(parametres.tauxStructureEtMarge * MILLIEMES);
  const postes = chaine.postes.reduce((somme, poste) => somme + poste.coutCentimesParM3, 0);
  // Coût d'un m³, en millièmes de centime : entier exact.
  const coutDuM3EnMilliemes = postes * (MILLIEMES + tauxEnMilliemes) + parametres.organisationCentimesParM3 * MILLIEMES;
  return Math.round((versM3(volume) * coutDuM3EnMilliemes) / MILLIEMES);
}
