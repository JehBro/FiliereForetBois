// Fichiers des scénarios de janvier et du mégafeu (D-0172, D-0214, D-0216 à D-0218).
//
// Un scénario fixe seulement l'état de départ et l'événement ; prix, pertes et délais
// découlent ensuite des mécanismes du jeu (D-0166 amendée, I-0058 G4). Les valeurs
// ci-dessous sont le contenu des fichiers de scénario, tranché par chaque décision citée ;
// les PARAMÈTRES (`surface_joueur_sc1`…) sont passés par l'appelant.
// Le joueur ne connaît jamais la date de l'événement : les fiches d'ouverture ne la
// montrent pas (D-0214 K3, K6 ; D-0216 P6 ; D-0217 C1).

import { auCentime } from '../bots/moule';
import { lireTable, type Parametres } from '../parametres';
import { joursParAnnee, longueurDuMois } from '../temps/calendrier';

export type Scenario = 'klaus' | 'scolytes' | 'corbieres' | 'megafeu';

export interface DateCivile {
  annee: number;
  mois: number;
  jour: number;
}

export type SorteDAide = 'transport_chablis' | 'stockage_arrose' | 'nettoyage_reconstitution';

export interface FichierDeScenario {
  id: 'klaus';
  ouverture: DateCivile;
  anneeAfficheeDepart: number;
  essenceDeReference: string;
  prixDeReferenceM3: number;
  joueur: {
    essence: string;
    surfaceHa: number;
    agesMinMax: [number, number];
    dette: number;
    assure: boolean;
    certifie: boolean;
  };
  evenement: {
    date: DateCivile;
    partDeLaSurfaceTouchee: number;
    partLourdeDansLaZoneTouchee: number;
    seuilDegatLourd: number;
    toutesLesParcellesDuJoueurTouchees: boolean;
  };
  aides: { sorte: SorteDAide; ouvertureMoisApres: number; dureeAns?: number }[];
  fin: DateCivile;
}

export interface ReglagesDeScierie {
  ligne: 'moyenne';
  // Ce que cette ligne scie dans l'année.
  consommationAnnuelleM3: number;
  parcEnMois: number;
  partSousContratsAnnuels: number;
  moisDAchatsEnTresorerie: number;
  moisDeCommandesFermes: number;
  dette: number;
  aUneForet: boolean;
}

export interface SaisonDesFoyers {
  debutMois: number;
  finMois: number;
}

export interface FichierScolytes {
  id: 'scolytes';
  ouverture: DateCivile;
  fin: DateCivile;
  anneeAfficheeDepart: number;
  essenceDeReference: string;
  prixDeReferenceM3: number;
  scierie: ReglagesDeScierie;
  // L'été sec : les premiers foyers.
  declenchement: DateCivile;
  // Les années suivantes, bornes comprises.
  saisonDesFoyers: SaisonDesFoyers;
  // Où les forêts du territoire ont été relevées, avant la crise.
  placettes: { rayonKm: number; premiereAnnee: number; derniereAnnee: number };
  partTueeParAn: number[];
  foyersQuiSEtendent: boolean;
  aideTransportHorsBassin: { montantM3: number; aPartirDu: DateCivile; joueurCompris: boolean };
}

// Les scénarios qui se jouent dans la partie complète.
export type FichierDePartie = FichierDeScenario | FichierScolytes | FichierCorbieres;

export interface DepartDeLaScierieSc2 {
  stockM3: number;
  volumeSousContratParAnM3: number;
  tresorerie: number;
  commandesFermesSciagesM3: number;
}

export interface FichierCorbieres {
  id: 'corbieres';
  ouverture: DateCivile;
  anneeAfficheeDepart: number;
  feu: DateCivile;
  fin: DateCivile;
  joueur: { surfaceHa: number; essences: string[]; zoneDfci: boolean; assure: boolean; massifEquipe: boolean; paieLaCotisationDfci: boolean };
  feuTraverseToutesLesParcellesDuJoueur: boolean;
  partDetruiteSansPreparation: number;
  aidesPropres: string[];
}

export interface FichierMegafeu {
  id: 'megafeu';
  date: false;
  ouverture: DateCivile;
  fin: DateCivile;
  scierie: ReglagesDeScierie;
  aidesPropres: string[];
  stockageArrosePossible: boolean;
}

const MOIS_PAR_AN = 12; // constante : calendrier

// ---------------------------------------------------------------- SC1 « Après Klaus » (D-0214)

export function sc1(surfaceJoueurHa: number): FichierDeScenario {
  const tempete: DateCivile = { annee: 2009, mois: 1, jour: 24 }; // constante : D-0214 K3
  return {
    id: 'klaus',
    ouverture: { annee: 2008, mois: 10, jour: 1 }, // constante : D-0214 K1
    anneeAfficheeDepart: 2008, // constante : D-0214 K1
    essenceDeReference: 'pin_maritime',
    prixDeReferenceM3: 2_500, // constante : 25 €/m³ sur pied, D-0214 K1 (S-0228)
    joueur: { essence: 'pin_maritime', surfaceHa: surfaceJoueurHa, agesMinMax: [5, 50], dette: 0, assure: false, certifie: false }, // constante : âges de D-0214 K2
    evenement: {
      date: tempete,
      partDeLaSurfaceTouchee: 0.45, // constante : D-0214 K4
      partLourdeDansLaZoneTouchee: 0.4, // constante : D-0214 K4
      seuilDegatLourd: 0.4, // constante : D-0214 K4, « plus de 40 % du volume abattu »
      toutesLesParcellesDuJoueurTouchees: true,
    },
    aides: [
      { sorte: 'transport_chablis', ouvertureMoisApres: 2 }, // constante : D-0214 K5
      { sorte: 'stockage_arrose', ouvertureMoisApres: 2 }, // constante : D-0214 K5
      { sorte: 'nettoyage_reconstitution', ouvertureMoisApres: 2, dureeAns: 8 }, // constante : D-0214 K5
    ],
    fin: { ...tempete, annee: tempete.annee + 5 }, // constante : 5e anniversaire de la tempête, D-0214 K7
  };
}

// D-0290 P4 : l'année des bots seuls précède l'ouverture.
export const premiereAnnee = ({ ouverture }: Pick<FichierDeScenario, 'ouverture'>): number => ouverture.annee - 1;

export function jourDeJeuDe({ annee, mois, jour }: DateCivile, fichier: Pick<FichierDeScenario, 'ouverture'>): number {
  let rang = (annee - premiereAnnee(fichier)) * joursParAnnee() + jour - 1;
  for (let m = 1; m < mois; m++) rang += longueurDuMois(m);
  return rang;
}

// D-0291 P5 : une scierie bot arrose si la perte évitée dépasse le coût de l'aire.
export function scierieBotArrose(perteParDegradationEvitee: number, coutDeLAireArrosee: number): boolean {
  return perteParDegradationEvitee > coutDeLAireArrosee;
}

// D-0214 K1, D-0216 P1 : les autres produits gardent leur rapport actuel au prix de référence.
export function prixDeDepart(prixActuelsM3: Record<string, number>, essenceDeReference: string, prixDeReferenceM3: number): Record<string, number> {
  const actuelDeReference = prixActuelsM3[essenceDeReference];
  if (!(actuelDeReference > 0)) throw new RangeError(`prix actuel de « ${essenceDeReference} » absent ou nul`);
  const prix: Record<string, number> = {};
  for (const [produit, actuel] of Object.entries(prixActuelsM3)) prix[produit] = auCentime((actuel * prixDeReferenceM3) / actuelDeReference);
  return prix;
}

// D-0369 P1 : un coût suit les prix, dans le même rapport.
export const coutDuScenarioHistorique = (coutAujourdhui: number, prixDeLAnnee: number, prixAujourdhui: number): number =>
  auCentime((coutAujourdhui * prixDeLAnnee) / prixAujourdhui);

// D-0214 K2 : un an de frais de gestion.
export function tresorerieDeDepart(fraisDeGestionAnnuels: number): number {
  return fraisDeGestionAnnuels;
}

// D-0214 K2 : une assurance souscrite après l'ouverture ne couvre pas la tempête.
export function assuranceCouvreLEvenement(fichier: FichierDeScenario, souscriteLe: DateCivile): boolean {
  return comparerDates(souscriteLe, fichier.ouverture) <= 0;
}

export function degat(partDuVolumeAbattue: number, seuilDegatLourd: number): 'lourd' | 'leger' {
  return partDuVolumeAbattue > seuilDegatLourd ? 'lourd' : 'leger';
}

// D-0214 K3, K6 : la situation de départ, et seulement le risque de l'hiver.
export function ficheDOuverture(fichier: FichierDeScenario): Record<string, unknown> {
  return {
    scenario: fichier.id,
    ouverture: fichier.ouverture,
    anneeAffichee: fichier.anneeAfficheeDepart,
    essenceDeReference: fichier.essenceDeReference,
    prixDeReferenceM3: fichier.prixDeReferenceM3,
    joueur: fichier.joueur,
    risque: 'hiver à risque de tempête',
  };
}

// ---------------------------------------------------------------- SC2 « Scolytes dans l'Est » (D-0216)

export function reglagesDeScierie(consommationAnnuelleM3: number): ReglagesDeScierie {
  return {
    ligne: 'moyenne', // D-0289 P7, D-0375 P3
    consommationAnnuelleM3,
    parcEnMois: 2, // constante : D-0216 P2
    partSousContratsAnnuels: 0.5, // constante : D-0216 P2
    moisDAchatsEnTresorerie: 2, // constante : D-0216 P2
    moisDeCommandesFermes: 3, // constante : D-0216 P2
    dette: 0,
    aUneForet: false,
  };
}

export function saisonDesScolytes(p: Parametres): SaisonDesFoyers {
  const { debut_mois: debutMois, fin_mois: finMois } = lireTable(p, 'saison_scolytes');
  return { debutMois, finMois };
}

// D-0381 P2 : des foyers apparaissent ou s'étendent ce mois-là. L'année du déclenchement, ils commencent
// avec lui.
export function foyersActifs({ annee, mois }: { annee: number; mois: number }, declenchement: DateCivile, { debutMois, finMois }: SaisonDesFoyers): boolean {
  if (annee < declenchement.annee) return false;
  return mois >= (annee === declenchement.annee ? declenchement.mois : debutMois) && mois <= finMois;
}

export function sc2(consommationAnnuelleM3: number, saisonDesFoyers: SaisonDesFoyers): FichierScolytes {
  return {
    id: 'scolytes',
    ouverture: { annee: 2018, mois: 4, jour: 1 }, // constante : D-0216 P1
    fin: { annee: 2021, mois: 3, jour: 31 }, // constante : D-0216 P1
    anneeAfficheeDepart: 2018, // constante : D-0216 P1
    essenceDeReference: 'epicea',
    prixDeReferenceM3: 4_600, // constante : environ 46 €/m³, D-0216 P1 (S-0229)
    scierie: reglagesDeScierie(consommationAnnuelleM3),
    declenchement: { annee: 2018, mois: 7, jour: 1 }, // constante : D-0216 P3
    saisonDesFoyers,
    placettes: { rayonKm: 24, premiereAnnee: 2005, derniereAnnee: 2017 }, // constante : D-0381 P1
    partTueeParAn: [0.02, 0.07, 0.09], // constante : D-0216 P4 (S-0230)
    foyersQuiSEtendent: true,
    aideTransportHorsBassin: { montantM3: 1_500, aPartirDu: { annee: 2019, mois: 4, jour: 1 }, joueurCompris: true }, // constante : D-0216 P5 (S-0230), D-0381 P3
  };
}

// D-0216 P2 : parc, contrats, trésorerie (en mois d'achats) et commandes fermes de sciages.
export function departDeLaScierieSc2(fichier: FichierScolytes, prixGrumesM3: number, rendementSciage: number): DepartDeLaScierieSc2 {
  const s = fichier.scierie;
  const parMois = s.consommationAnnuelleM3 / MOIS_PAR_AN;
  return {
    stockM3: parMois * s.parcEnMois,
    volumeSousContratParAnM3: s.consommationAnnuelleM3 * s.partSousContratsAnnuels,
    tresorerie: auCentime(parMois * s.moisDAchatsEnTresorerie * prixGrumesM3),
    commandesFermesSciagesM3: parMois * rendementSciage * s.moisDeCommandesFermes,
  };
}

// D-0216 P6 : la fiche 2018, sans la date du déclenchement ni son ampleur.
export function ficheDOuvertureSc2(fichier: FichierScolytes): Record<string, unknown> {
  return {
    scenario: fichier.id,
    ouverture: fichier.ouverture,
    fin: fichier.fin,
    anneeAffichee: fichier.anneeAfficheeDepart,
    essenceDeReference: fichier.essenceDeReference,
    prixDeReferenceM3: fichier.prixDeReferenceM3,
    scierie: fichier.scierie,
  };
}

// ---------------------------------------------------------------- SC3 « Feu des Corbières » (D-0217)

// partDetruiteSansPreparation : part_detruite_sans_preparation du fichier de paramètres (D-0250 P4).
export function sc3(surfaceJoueurHa: number, partDetruiteSansPreparation: number): FichierCorbieres {
  return {
    id: 'corbieres',
    ouverture: { annee: 2024, mois: 9, jour: 1 }, // constante : D-0217 C1
    anneeAfficheeDepart: 2024, // constante : D-0217 C1
    feu: { annee: 2025, mois: 8, jour: 5 }, // constante : D-0217 C1
    fin: { annee: 2029, mois: 8, jour: 31 }, // constante : D-0217 C1
    joueur: {
      surfaceHa: surfaceJoueurHa,
      essences: ['pin_d_alep', 'pin_parasol', 'garrigue', 'chene_vert'],
      zoneDfci: true,
      assure: false,
      // D-0383 P4 : les massifs méditerranéens ont déjà leur plan de protection.
      massifEquipe: true,
      paieLaCotisationDfci: true,
    },
    feuTraverseToutesLesParcellesDuJoueur: true,
    partDetruiteSansPreparation,
    aidesPropres: [],
  };
}

// D-0217 C2 : un an de frais, plus de quoi payer le débroussaillement OU l'assurance.
export function tresorerieDeDepartSc3(fraisAnnuels: number, debroussaillement: number, assurance: number): number {
  return fraisAnnuels + Math.max(debroussaillement, assurance);
}

// D-0217 C3 : la préparation (0 à 1) réduit la part détruite selon `effet_equipements_dfci`,
// lu ici comme la réduction relative obtenue par une préparation complète.
export function partDetruite(fichier: FichierCorbieres, preparation: number, effetEquipementsDfci: number): number {
  if (!(preparation >= 0 && preparation <= 1) || !(effetEquipementsDfci >= 0 && effetEquipementsDfci <= 1)) {
    throw new RangeError('préparation et effet_equipements_dfci doivent être entre 0 et 1');
  }
  return fichier.partDetruiteSansPreparation * (1 - effetEquipementsDfci * preparation);
}

export function ficheDOuvertureSc3(fichier: FichierCorbieres): Record<string, unknown> {
  return {
    scenario: fichier.id,
    ouverture: fichier.ouverture,
    fin: fichier.fin,
    anneeAffichee: fichier.anneeAfficheeDepart,
    joueur: fichier.joueur,
  };
}

// ---------------------------------------------------------------- SC4 « Supply après le mégafeu » (D-0218)

export function sc4(consommationAnnuelleM3: number): FichierMegafeu {
  return {
    id: 'megafeu',
    date: false,
    ouverture: { annee: 1, mois: 9, jour: 15 }, // constante : D-0218 M1
    fin: { annee: 3, mois: 3, jour: 15 }, // constante : D-0218 M1
    scierie: reglagesDeScierie(consommationAnnuelleM3),
    aidesPropres: [],
    stockageArrosePossible: true,
  };
}

// D-0218 M3 : environ six mois de récolte normale du bassin.
export function volumeBrule(recolteAnnuelleDuBassinM3: number): number {
  const MOIS_DE_RECOLTE = 6; // constante : D-0218 M3
  return (recolteAnnuelleDuBassinM3 * MOIS_DE_RECOLTE) / MOIS_PAR_AN;
}

function comparerDates(a: DateCivile, b: DateCivile): number {
  return a.annee - b.annee || a.mois - b.mois || a.jour - b.jour;
}
