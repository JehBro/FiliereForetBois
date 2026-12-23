// Stocks amont et dégradation des bois stockés.
//
// A-0003 : chaque lot est toujours en un seul emplacement.
// D-0206 (amende D-0103 à D-0105) :
// - deux sortes de dégâts : la coloration abîme l'aspect et ne fait pas descendre
//   le lot sous plancher_coloration (Q3) ; la pourriture peut le mener au rebut (J1 à J3) ;
// - L1 : chaque jour, le dégât apparaît avec la probabilité chance_apparition ×
//   facteur_chaleur[mois], multipliée par effet_attaque en cas d'attaque d'insectes ;
// - L2 : à l'apparition, le lot tire sa vitesse : vitesse × facteur en cloche (D-0200) ;
// - L3 : l'intensité croît de vitesse × chaleur × (1 + accélération × intensité) ;
//   elle s'arrête au froid, et, pour la coloration, quand le bois est sec ;
// - L4 : le lot perd une classe à chaque seuil franchi ;
// - L6 : un arrosage, possible seulement en amont du parc à grumes (bord de route,
//   dépôt), suspend tout au plus duree_suspension_arrose ; à l'arrêt, le lot repart
//   comme un bois abattu le jour même. Ailleurs, camion et parc compris, le bois se dégrade.

import { ecartEnCloche } from '../calcul/cloche';
import type { Volume } from '../foret/grandeurs';

export type ClasseQualite = 'Q1' | 'Q2' | 'Q3' | 'rebut';
const ORDRE_DES_QUALITES: ClasseQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];

export type GroupeDEssences = 'pins' | 'epicea_sapin' | 'douglas_meleze' | 'chene_chataignier' | 'hetre_peuplier';
export type SorteDeDegat = 'coloration' | 'pourriture';
const SORTES_DE_DEGAT: SorteDeDegat[] = ['coloration', 'pourriture'];

export type Emplacement =
  | { type: 'bord_de_route'; parcelle: number }
  | { type: 'depot'; depot: number }
  | { type: 'camion'; camion: number }
  | { type: 'stock_entree'; scierie: number }
  | { type: 'box'; scierie: number; classe: number };

export interface Degat {
  installe: boolean;
  // En % : de la section pour la coloration, de perte de masse pour la pourriture.
  intensite: number;
  vitesse: number;
}

export interface LotEnStock {
  id: number;
  essence: string;
  volume: Volume;
  qualiteALAbattage: ClasseQualite;
  qualite: ClasseQualite;
  jourAbattage: number;
  emplacement: Emplacement;
  degats: Record<SorteDeDegat, Degat>;
  attaque: boolean;
  sec: boolean;
}

export interface Depot {
  id: number;
}

export interface Arrosage {
  emplacement: Emplacement;
  depuis: number;
}

export interface EtatStocks {
  lots: LotEnStock[];
  depots: Depot[];
  arrosages: Arrosage[];
}

export interface LoiDeDegat {
  chanceApparition: number;
  vitesse: number;
  acceleration: number;
}

export interface ParametresDegradation {
  groupeDeLEssence: Record<string, GroupeDEssences>;
  lois: Record<GroupeDEssences, Record<SorteDeDegat, LoiDeDegat>>;
  // Indice 0 = janvier ; nul quand il fait froid.
  facteurChaleur: number[];
  // D-0242 P4 : facteur propre à un groupe et à une sorte, qui remplace le facteur commun
  // (chêne et châtaignier : coloration de juin à septembre seulement).
  facteurChaleurDuGroupe?: Partial<Record<GroupeDEssences, Partial<Record<SorteDeDegat, number[]>>>>;
  effetAttaque: number;
  seuilsColoration: number[];
  seuilsPourriture: number[];
  dureeSuspensionArroseJours: number;
  // plancher_coloration (D-0206 J2).
  plancherColoration: ClasseQualite;
  // ecart_vitesse_degradation : écart-type du facteur en cloche de la vitesse (D-0208 N1).
  ecartVitesse: number;
}

export interface Tirage {
  uniforme(): number;
}

const INTENSITE_MAX = 100; // constante : une intensité est un pourcentage

// Un lot se déplace entier : il quitte son emplacement et se pose au nouveau.
export function deplacer(etat: EtatStocks, lot: number, vers: Emplacement): EtatStocks {
  if (!etat.lots.some((l) => l.id === lot)) throw new RangeError(`lot inconnu : ${lot}`);
  return { ...etat, lots: etat.lots.map((l) => (l.id === lot ? { ...l, emplacement: { ...vers } } : l)) };
}

export function installerArrosage(etat: EtatStocks, emplacement: Emplacement, jour: number): EtatStocks {
  if (emplacement.type !== 'bord_de_route' && emplacement.type !== 'depot') {
    throw new RangeError(`arrosage refusé en ${emplacement.type} : seulement en amont du parc à grumes (D-0206 L6)`);
  }
  if (etat.arrosages.some((a) => memeEmplacement(a.emplacement, emplacement))) {
    throw new RangeError('cet emplacement est déjà arrosé');
  }
  return { ...etat, arrosages: [...etat.arrosages, { emplacement: { ...emplacement }, depuis: jour }] };
}

export function arreterArrosage(etat: EtatStocks, emplacement: Emplacement, jour: number): EtatStocks {
  if (!etat.arrosages.some((a) => memeEmplacement(a.emplacement, emplacement))) {
    throw new RangeError("aucun arrosage à cet emplacement");
  }
  return {
    ...etat,
    arrosages: etat.arrosages.filter((a) => !memeEmplacement(a.emplacement, emplacement)),
    lots: etat.lots.map((l) => (memeEmplacement(l.emplacement, emplacement) ? { ...l, jourAbattage: jour } : l)),
  };
}

// D-0215 J2 : étape « transport et stocks » d'une journée. Les arrivées du jour entrent
// d'abord, puis tout le stock se dégrade : un lot arrivé ce jour se dégrade dès ce jour.
export function journeeDesStocks(
  etat: EtatStocks,
  arrivees: LotEnStock[],
  jour: number,
  mois: number,
  parametres: ParametresDegradation,
  tirage: Tirage,
): EtatStocks {
  const ids = new Set(etat.lots.map((l) => l.id));
  for (const lot of arrivees) {
    if (ids.has(lot.id)) throw new RangeError(`lot ${lot.id} déjà en stock`);
    ids.add(lot.id);
  }
  return degraderUnJour({ ...etat, lots: [...etat.lots, ...arrivees] }, jour, mois, parametres, tirage);
}

// Les lots sont traités dans l'ordre de l'état, la coloration avant la pourriture :
// cet ordre fixe les tirages, donc le résultat (D-0136).
export function degraderUnJour(
  etat: EtatStocks,
  jour: number,
  mois: number,
  parametres: ParametresDegradation,
  tirage: Tirage,
): EtatStocks {
  return {
    ...etat,
    lots: etat.lots.map((lot) => {
      if (estArrose(lot, etat.arrosages, jour, parametres)) return lot;
      const degats = { ...lot.degats };
      for (const sorte of SORTES_DE_DEGAT) {
        const chaleur = facteurChaleurDuMois(groupeDuLot(lot, parametres), sorte, mois, parametres);
        degats[sorte] = degaterUnJour(lot, sorte, chaleur, parametres, tirage);
      }
      return { ...lot, degats, qualite: qualiteApres(lot, degats, parametres) };
    }),
  };
}

function degaterUnJour(lot: LotEnStock, sorte: SorteDeDegat, chaleur: number, parametres: ParametresDegradation, tirage: Tirage): Degat {
  const degat = lot.degats[sorte];
  if (sorte === 'coloration' && lot.sec) return degat;
  const loi = loiDuLot(lot, sorte, parametres);
  if (!degat.installe) {
    const chance = loi.chanceApparition * chaleur * (lot.attaque ? parametres.effetAttaque : 1);
    if (tirage.uniforme() >= chance) return degat;
    const facteur = 1 + parametres.ecartVitesse * ecartEnCloche(() => tirage.uniforme());
    return { installe: true, intensite: degat.intensite, vitesse: loi.vitesse * facteur };
  }
  const hausse = degat.vitesse * chaleur * (1 + loi.acceleration * degat.intensite);
  return { ...degat, intensite: Math.min(INTENSITE_MAX, degat.intensite + hausse) };
}

function groupeDuLot(lot: LotEnStock, parametres: ParametresDegradation): GroupeDEssences {
  const groupe = parametres.groupeDeLEssence[lot.essence];
  if (groupe === undefined) throw new RangeError(`essence sans groupe de dégradation : ${lot.essence}`);
  return groupe;
}

function loiDuLot(lot: LotEnStock, sorte: SorteDeDegat, parametres: ParametresDegradation): LoiDeDegat {
  return parametres.lois[groupeDuLot(lot, parametres)][sorte];
}

// D-0242 P4 : le facteur du groupe pour cette sorte s'il existe, sinon le facteur commun.
export function facteurChaleurDuMois(groupe: GroupeDEssences, sorte: SorteDeDegat, mois: number, parametres: ParametresDegradation): number {
  const propre = parametres.facteurChaleurDuGroupe?.[groupe]?.[sorte];
  const chaleur = (propre ?? parametres.facteurChaleur)[mois];
  if (chaleur === undefined || !(chaleur >= 0)) throw new RangeError(`facteur de chaleur absent pour le mois ${mois}`);
  return chaleur;
}

// Classes perdues par chaque sorte de dégât ; la qualité ne remonte jamais.
// D-0208 N2 : un lot qui porte les deux dégâts prend la pire des deux classes,
// les pertes ne s'additionnent pas.
function qualiteApres(lot: LotEnStock, degats: Record<SorteDeDegat, Degat>, parametres: ParametresDegradation): ClasseQualite {
  const depart = ORDRE_DES_QUALITES.indexOf(lot.qualiteALAbattage);
  const pertesColoration = seuilsFranchis(degats.coloration.intensite, parametres.seuilsColoration);
  const pertesPourriture = seuilsFranchis(degats.pourriture.intensite, parametres.seuilsPourriture);
  const plancher = Math.max(depart, ORDRE_DES_QUALITES.indexOf(parametres.plancherColoration));
  const parColoration = Math.min(depart + pertesColoration, plancher);
  const parPourriture = Math.min(depart + pertesPourriture, ORDRE_DES_QUALITES.length - 1);
  const rang = Math.max(ORDRE_DES_QUALITES.indexOf(lot.qualite), parColoration, parPourriture);
  return ORDRE_DES_QUALITES[rang];
}

function seuilsFranchis(intensite: number, seuils: number[]): number {
  return seuils.filter((seuil) => intensite >= seuil).length;
}

function estArrose(lot: LotEnStock, arrosages: Arrosage[], jour: number, parametres: ParametresDegradation): boolean {
  return arrosages.some(
    (a) => memeEmplacement(a.emplacement, lot.emplacement) && jour - a.depuis < parametres.dureeSuspensionArroseJours,
  );
}

function memeEmplacement(a: Emplacement, b: Emplacement): boolean {
  switch (a.type) {
    case 'bord_de_route':
      return b.type === a.type && b.parcelle === a.parcelle;
    case 'depot':
      return b.type === a.type && b.depot === a.depot;
    case 'camion':
      return b.type === a.type && b.camion === a.camion;
    case 'stock_entree':
      return b.type === a.type && b.scierie === a.scierie;
    case 'box':
      return b.type === a.type && b.scierie === a.scierie && b.classe === a.classe;
  }
}
