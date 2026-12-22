// Marché des forêts et joueur investisseur (D-0061, D-0163 J1 et J5).
//
// Prix de référence = fonds + peuplement ; le prix payé est majoré de
// `frais_acquisition_foret` ; la revente suit les mêmes règles, plus une décote.
// Sous 4 ha, trois acteurs bots ont un droit de priorité, l'État en premier
// lorsqu'il en a un (S-0205, code forestier).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

export type TitulaireDePriorite = 'etat' | 'commune' | 'voisins';

export interface DroitDePriorite {
  titulaire: TitulaireDePriorite;
  delaiMois: number;
}

// D-0163 J1, S-0205 : seuil et délais fixés par la loi, cités par la décision.
const SURFACE_MAX_AVEC_PRIORITE_HA = 4; // constante : seuil légal (D-0163 J1, S-0205)
const DELAI_ETAT_MOIS = 3; // constante : délai légal de l'État (D-0163 J1, S-0205)
const DELAI_COMMUNE_ET_VOISINS_MOIS = 2; // constante : délai légal (D-0163 J1, S-0205)

export function prixDeReference(valeurDuFonds: Centimes, valeurDuPeuplement: Centimes): Centimes {
  return valeurDuFonds + valeurDuPeuplement;
}

export function prixDAchat(prixDeReference: Centimes, fraisAcquisition: number): Centimes {
  if (fraisAcquisition < 0) throw new RangeError(`frais_acquisition_foret négatifs : ${fraisAcquisition}`);
  return prixDeReference + appliquerTaux(prixDeReference, tauxEnDixMilliemes(fraisAcquisition));
}

// L'État n'a de droit que si le bien jouxte une forêt domaniale ; il passe alors avant tous.
export function droitsDePriorite(surfaceHa: number, jouxteUneForetDomaniale: boolean): DroitDePriorite[] {
  if (surfaceHa >= SURFACE_MAX_AVEC_PRIORITE_HA) return [];
  const droits: DroitDePriorite[] = [];
  if (jouxteUneForetDomaniale) droits.push({ titulaire: 'etat', delaiMois: DELAI_ETAT_MOIS });
  droits.push({ titulaire: 'commune', delaiMois: DELAI_COMMUNE_ET_VOISINS_MOIS });
  droits.push({ titulaire: 'voisins', delaiMois: DELAI_COMMUNE_ET_VOISINS_MOIS });
  return droits;
}

// Les droits sont rangés par ordre de passage : le premier titulaire qui exerce l'emporte.
export function emporteLaVente(
  droits: DroitDePriorite[],
  exercent: TitulaireDePriorite[],
  acheteur: number,
): number | TitulaireDePriorite {
  const premier = droits.find((droit) => exercent.includes(droit.titulaire));
  return premier === undefined ? acheteur : premier.titulaire;
}

export function valeurDeRevente(prixDeReference: Centimes, decote: number): Centimes {
  if (decote < 0 || decote > 1) throw new RangeError(`décote de revente hors de 0 à 1 : ${decote}`);
  return prixDeReference - appliquerTaux(prixDeReference, tauxEnDixMilliemes(decote));
}
