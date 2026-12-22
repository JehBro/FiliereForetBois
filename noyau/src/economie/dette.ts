// Emprunt, saisie et filet de relance (D-0064, U-0041).
//
// L'emprunt est plafonné par la valeur des actifs (plafond_emprunt). En cas de
// défaut, les actifs sont saisis dans l'ordre donné, avec une décote, jusqu'à
// couvrir l'impayé. La relance n'est possible ni sous dette, ni s'il reste de quoi vendre.

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';

export interface ActifSaisissable {
  id: number;
  valeurCentimes: number;
}

export interface SituationPourRelance {
  tresorerieCentimes: number;
  detteCentimes: number;
  actifsVendables: number;
  relancesDejaRecues: number;
}

export interface ParametresRelance {
  seuilRelanceCentimes: number;
  nbRelancesMax: number;
}

export function emprunter(detteCentimes: number, montantCentimes: number, valeurActifsCentimes: number, plafondEmprunt: number): number {
  if (!Number.isSafeInteger(montantCentimes) || montantCentimes <= 0) throw new RangeError(`emprunt refusé : ${montantCentimes}`);
  const plafond = appliquerTaux(valeurActifsCentimes, tauxEnDixMilliemes(plafondEmprunt));
  const nouvelleDette = detteCentimes + montantCentimes;
  if (nouvelleDette > plafond) {
    throw new RangeError(`emprunt refusé : la dette passerait à ${nouvelleDette} centimes, au-delà du plafond de ${plafond}`);
  }
  return nouvelleDette;
}

// L'ordre et la décote de saisie sont des PARAMÈTRES « à proposer » (D-0064).
export function saisir(
  actifs: ActifSaisissable[],
  impayeCentimes: number,
  decoteSaisie: number,
  ordre: number[],
): { saisis: number[]; produitCentimes: number } {
  const decote = tauxEnDixMilliemes(decoteSaisie);
  const saisis: number[] = [];
  let produitCentimes = 0;
  for (const id of ordre) {
    if (produitCentimes >= impayeCentimes) break;
    const actif = actifs.find((a) => a.id === id);
    if (actif === undefined) throw new RangeError(`actif à saisir inconnu : ${id}`);
    saisis.push(id);
    produitCentimes += actif.valeurCentimes - appliquerTaux(actif.valeurCentimes, decote);
  }
  return { saisis, produitCentimes };
}

export function relancePossible(situation: SituationPourRelance, parametres: ParametresRelance): boolean {
  return (
    situation.tresorerieCentimes < parametres.seuilRelanceCentimes &&
    situation.detteCentimes === 0 &&
    situation.actifsVendables === 0 &&
    situation.relancesDejaRecues < parametres.nbRelancesMax
  );
}

// D-0091 : l'argent d'une vente arrive avec un délai propre au type de vente.
export function jourDePaiement(jourDeVente: number, typeDeVente: string, delaisJours: Record<string, number>): number {
  const delai = delaisJours[typeDeVente];
  if (delai === undefined) throw new RangeError(`type de vente sans délai de paiement : ${typeDeVente}`);
  return jourDeVente + delai;
}
