// Actifs du joueur : départ, entretien, amortissement et revente (SP-08, D-0234).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';

const MOIS_PAR_AN = 12; // constante : calendrier

export type CategorieDActif =
  | 'camion'
  | 'ligne_scierie'
  | 'batiment'
  | 'desserte'
  | 'machine_chantier'
  | 'equipement_bucheron'
  | 'cheval'
  | 'sechoir'
  | 'atelier'
  | 'foret'
  | 'foncier';

// D-0234 A1 : durées d'amortissement par catégorie, en années (PARAMÈTRES) ;
// les forêts et le foncier ne s'amortissent pas.
export type DureesDAmortissement = Record<Exclude<CategorieDActif, 'foret' | 'foncier'>, number>;

// R08-01 : le joueur démarre sans aucun actif, avec son crédit initial.
export function departDuJoueur(creditInitial: Centimes): { tresorerie: Centimes; actifs: unknown[] } {
  return { tresorerie: creditInitial, actifs: [] };
}

// R08-04 : chaque actif coûte un entretien fixe par période.
export function entretienDeLaPeriode(actifs: { entretienParPeriode: Centimes }[]): Centimes {
  return actifs.reduce((total, actif) => total + actif.entretienParPeriode, 0);
}

export interface PartsDUneScierie {
  lignes: number;
  batiments_parc: number;
  terrain: number;
}

export function creerAmortissement(durees: DureesDAmortissement) {
  return {
    dureeDAmortissement(categorie: CategorieDActif): number | null {
      if (categorie === 'foret' || categorie === 'foncier') return null;
      return durees[categorie];
    },

    // D-0317 P5 : les lignes s'usent vite, les bâtiments lentement, le terrain jamais.
    valeurComptableDUneScierie: (prixNeuf: Centimes, ageDesLignesAnnees: number, ageDuSiteAnnees: number, parts: PartsDUneScierie): Centimes =>
      valeurComptable(Math.round(prixNeuf * parts.lignes), durees.ligne_scierie, ageDesLignesAnnees)
      + valeurComptable(Math.round(prixNeuf * parts.batiments_parc), durees.batiment, ageDuSiteAnnees)
      + Math.round(prixNeuf * parts.terrain),
  };
}

// D-0234 A1 : amortissement linéaire ; ce qui ne s'amortit pas garde sa valeur d'achat.
export function valeurComptable(prixDAchat: Centimes, dureeAnnees: number | null, ageAnnees: number): Centimes {
  if (dureeAnnees === null) return prixDAchat;
  if (ageAnnees >= dureeAnnees) return 0;
  return Math.round((prixDAchat * (dureeAnnees - ageAnnees)) / dureeAnnees);
}

const ANNEES_REELLES_EXIGEES = 3; // constante : D-0322 P4, la durée du jugement de fin de vie

// D-0326 P2 : plus son histoire est longue, plus une scierie se vend à ce qu'elle rapporte. Jamais
// moins que ce qu'en donnerait l'acheteur d'occasion.
export function prixDemandePourUneScierie(
  valeurComptableComplete: Centimes,
  dernieresMarges: Centimes[],
  anneesReelles: number,
  anneesValeurRendement: number,
  anneesPassage: number,
  decoteOccasion: number,
): Centimes {
  const passage = Math.min(1, Math.max(0, (anneesReelles - ANNEES_REELLES_EXIGEES) / anneesPassage));
  if (passage === 0 || dernieresMarges.length === 0) return valeurComptableComplete;
  const rendement = (dernieresMarges.reduce((s, m) => s + m, 0) / dernieresMarges.length) * anneesValeurRendement;
  return Math.max(prixDOccasion(valeurComptableComplete, decoteOccasion), Math.round(valeurComptableComplete * (1 - passage) + rendement * passage));
}

// D-0234 A3 : l'acheteur d'occasion abstrait paie la valeur comptable × (1 − decote_occasion).
export function prixDOccasion(valeurComptableRestante: Centimes, decoteOccasion: number): Centimes {
  return appliquerTaux(valeurComptableRestante, tauxEnDixMilliemes(1 - decoteOccasion));
}

// D-0234 A3 : l'écart avec la valeur comptable entre dans le résultat.
export function plusValue(prixObtenu: Centimes, valeurComptableRestante: Centimes): Centimes {
  return prixObtenu - valeurComptableRestante;
}

// D-0234 A2, D-0241 R7 : entretien × (1 + hausse_entretien_vieillesse × années au-delà
// de la durée d'amortissement). Ce qui ne s'amortit pas ne vieillit pas. D-0315 P2 : la hausse
// ne dépasse pas plafond_hausse_entretien.
export function entretienAvecLAge(entretienDeBase: Centimes, dureeAnnees: number | null, ageAnnees: number, hausseParAn: number, plafondHausse: number): Centimes {
  if (dureeAnnees === null || ageAnnees <= dureeAnnees) return entretienDeBase;
  const hausse = Math.min(plafondHausse, hausseParAn * (ageAnnees - dureeAnnees));
  return entretienDeBase + appliquerTaux(entretienDeBase, tauxEnDixMilliemes(hausse));
}

// D-0316 P1 : ce qui reste de la cadence normale d'une ligne qui a dépassé sa durée d'amortissement.
export function partDeCadenceAvecLAge(dureeAnnees: number, ageAnnees: number, baisseParAn: number, plafondBaisse: number): number {
  return 1 - Math.min(plafondBaisse, baisseParAn * Math.max(0, ageAnnees - dureeAnnees));
}

export type TrancheDAge = [part: number, ageMin: number, ageMax: number];

// D-0315 P1 : le premier tirage choisit la tranche selon les parts cumulées, le second l'âge
// dans cette tranche.
export function ageDeDepartDUneLigne(tranches: TrancheDAge[], tirageTranche: number, tirageAge: number): number {
  let cumul = 0;
  const choisie = tranches.find(([part]) => tirageTranche < (cumul += part)) ?? tranches[tranches.length - 1];
  const [, ageMin, ageMax] = choisie;
  return ageMin + (ageMax - ageMin) * tirageAge;
}

// D-0320 P8 : des bâtiments ne sont jamais plus jeunes que la ligne qu'ils abritent.
export const ageDeDepartDuSite = (tranches: TrancheDAge[], tirageTranche: number, tirageAge: number, ageDeLaLigneAnnees: number): number =>
  Math.max(ageDeLaLigneAnnees, ageDeDepartDUneLigne(tranches, tirageTranche, tirageAge));

// D-0258 : le cheval n'est pas ici, son entretien est un montant fixe par an.
export type CategorieEntretenue = Exclude<CategorieDActif, 'foret' | 'foncier' | 'cheval'>;

// D-0246 P7 : entretien annuel en part du prix d'achat, lu dans entretien_par_actif.
export function creerEntretien(parametres: Parametres) {
  const parts = lireTable(parametres, 'entretien_par_actif');
  return {
    entretienAnnuel(prixDAchat: Centimes, categorie: CategorieEntretenue): Centimes {
      return appliquerTaux(prixDAchat, tauxEnDixMilliemes(valeurDeLaTable(parts, categorie, 'entretien_par_actif')));
    },
  };
}

// D-0234 A1, D-0258 : durées lues dans duree_amortissement et, pour les machines de
// chantier et les équipements, dans duree_amortissement_equipements.
export function dureesDepuis(parametres: Parametres): DureesDAmortissement {
  const lireDans = (nom: string) => {
    const table = lireTable(parametres, nom);
    return (categorie: string) => valeurDeLaTable(table, categorie, nom);
  };
  const base = lireDans('duree_amortissement');
  const equipement = lireDans('duree_amortissement_equipements');
  return {
    camion: base('camion'),
    ligne_scierie: base('ligne_scierie'),
    batiment: base('batiment'),
    desserte: base('desserte'),
    machine_chantier: equipement('machine_chantier'),
    equipement_bucheron: equipement('equipement_bucheron'),
    cheval: equipement('cheval'),
    sechoir: equipement('sechoir'),
    atelier: equipement('atelier'),
  };
}

// D-0246 P7, D-0407 P1 : une desserte déjà là au départ n'a rien coûté au joueur.
export const entretienMensuelDeLaDesserte = (paye: Centimes, tauxAnnuel: number): Centimes => Math.round((paye * tauxAnnuel) / MOIS_PAR_AN);
