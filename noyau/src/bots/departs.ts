// Départ de conteneurs d'un négociant exportateur (D-0220 N1 à N7, D-0221).
//
// Un départ est un lot de conteneurs de 40 pieds réservé à un port hors du bassin,
// avec une date. Les volumes sont en m³ ; les comparaisons de place se font en
// unités entières de volume (D-0136), pour qu'un départ plein le soit exactement.

import { depuisEuros, type Centimes } from '../argent/argent';
import { depuisM3, versM3 } from '../foret/grandeurs';
import { lireNombre, type Parametres } from '../parametres/lecture';
import { auCentime, borner } from './moule';

export interface ParametresDepart {
  nbConteneursDepart: number; // nb_conteneurs_depart
  echeanceDepartJours: number; // echeance_depart_jours
  chargeUtileKg: number; // charge utile d'un conteneur (S-0286)
  volumeInterieurM3: number;
  tauxRemplissageConteneur: number; // taux_remplissage_conteneur
  longueurMaxBillonM: number;
  coutEmpotage: number; // cout_empotage, par conteneur, en centimes
  coutConteneurVide: number; // cout_conteneur_vide, par conteneur, en centimes
  stockMaxNegociantDeparts: number; // stock_max_negociant, en départs pleins (D-0221)
}

export function parametresDesDeparts(p: Parametres): ParametresDepart {
  const nombre = (nom: string) => lireNombre(p, nom);
  return {
    nbConteneursDepart: nombre('nb_conteneurs_depart'),
    echeanceDepartJours: nombre('echeance_depart_jours'),
    chargeUtileKg: nombre('charge_utile_conteneur_kg'),
    volumeInterieurM3: nombre('volume_conteneur_m3'),
    tauxRemplissageConteneur: nombre('taux_remplissage_conteneur'),
    longueurMaxBillonM: nombre('longueur_max_billon_conteneur_m'),
    coutEmpotage: depuisEuros(nombre('cout_empotage')),
    coutConteneurVide: depuisEuros(nombre('cout_conteneur_vide')),
    stockMaxNegociantDeparts: nombre('stock_max_negociant_departs'),
  };
}

export interface DepartDeConteneurs {
  port: string;
  dateDepart: number;
  conteneurs: number;
  capaciteConteneurM3: number;
  chargeM3: number;
}

// N2 : la charge utile ou le volume intérieur rempli, selon ce qui limite d'abord.
export function capaciteConteneurM3(densiteVerteKgM3: number, p: ParametresDepart): number {
  if (!(densiteVerteKgM3 > 0)) throw new RangeError(`densité verte refusée : ${densiteVerteKgM3}`);
  return Math.min(p.chargeUtileKg / densiteVerteKgM3, p.volumeInterieurM3 * p.tauxRemplissageConteneur);
}

// N3 : un départ de nb_conteneurs_depart conteneurs vides, daté à echeance_depart_jours.
export function reserver(port: string, jour: number, capacite: number, p: ParametresDepart): DepartDeConteneurs {
  return { port, dateDepart: jour + p.echeanceDepartJours, conteneurs: p.nbConteneursDepart, capaciteConteneurM3: capacite, chargeM3: 0 };
}

export function capaciteDuDepartM3(d: DepartDeConteneurs): number {
  return d.conteneurs * d.capaciteConteneurM3;
}

export function placeRestanteM3(d: DepartDeConteneurs): number {
  return versM3(Math.max(0, depuisM3(capaciteDuDepartM3(d)) - depuisM3(d.chargeM3)));
}

// N2 : des billons d'au plus longueurMaxBillonM, dans la place qui reste.
export function charger(d: DepartDeConteneurs, volumeM3: number, longueurBillonM: number, p: ParametresDepart): DepartDeConteneurs {
  if (longueurBillonM > p.longueurMaxBillonM) {
    throw new RangeError(`billons de ${longueurBillonM} m refusés : au plus ${p.longueurMaxBillonM} m dans un conteneur`);
  }
  if (!(volumeM3 >= 0)) throw new RangeError(`volume refusé : ${volumeM3}`);
  if (depuisM3(volumeM3) > depuisM3(placeRestanteM3(d))) {
    throw new RangeError(`${volumeM3} m³ refusés : il reste ${placeRestanteM3(d)} m³ dans le départ`);
  }
  return { ...d, chargeM3: versM3(depuisM3(d.chargeM3) + depuisM3(volumeM3)) };
}

// N4 : u = part manquante × (1 − jours restants / échéance), bornée entre 0 et 1.
export function urgence(d: DepartDeConteneurs, jour: number, p: ParametresDepart): number {
  const partManquante = 1 - d.chargeM3 / capaciteDuDepartM3(d);
  const joursRestants = d.dateDepart - jour;
  return borner(partManquante * (1 - joursRestants / p.echeanceDepartJours));
}

// D-0345 P2 : pas de réservation sans de quoi remplir au moins un conteneur.
export const peutReserverUnDepart = (boisAcheteEnAttenteM3: number, capaciteM3: number): boolean => depuisM3(boisAcheteEnAttenteM3) >= depuisM3(capaciteM3);

// N3, N5 : le départ part à sa date avec ce qui est chargé ; chaque conteneur vide
// est payé. Le suivant est réservé au même port si le bois en attente (D-0221) le permet, et
// ce bois y est chargé dans la place disponible.
export function partir(
  d: DepartDeConteneurs,
  jour: number,
  p: ParametresDepart,
  enAttenteM3 = 0,
): { conteneursVides: number; coutConteneursVides: number; suivant: DepartDeConteneurs | null; resteEnAttenteM3: number } {
  if (jour < d.dateDepart) throw new RangeError(`le départ du jour ${d.dateDepart} ne part pas le jour ${jour}`);
  const conteneursServis = Math.ceil(depuisM3(d.chargeM3) / depuisM3(d.capaciteConteneurM3));
  const conteneursVides = d.conteneurs - conteneursServis;
  const coutConteneursVides = conteneursVides * p.coutConteneurVide;
  if (!peutReserverUnDepart(enAttenteM3, d.capaciteConteneurM3)) return { conteneursVides, coutConteneursVides, suivant: null, resteEnAttenteM3: enAttenteM3 };
  const reserve = reserver(d.port, jour, d.capaciteConteneurM3, p);
  const { depart: suivant, surplusM3 } = repartirAchat(reserve, enAttenteM3);
  return { conteneursVides, coutConteneursVides, suivant, resteEnAttenteM3: surplusM3 };
}

// D-0221 : un lot acheté entier ; ce qui tient va dans le départ, le surplus reste en stock.
export function repartirAchat(d: DepartDeConteneurs, volumeM3: number): { depart: DepartDeConteneurs; surplusM3: number } {
  const place = depuisM3(placeRestanteM3(d));
  const volume = depuisM3(volumeM3);
  const charge = Math.min(place, volume);
  return {
    depart: { ...d, chargeM3: versM3(depuisM3(d.chargeM3) + charge) },
    surplusM3: versM3(volume - charge),
  };
}

// N6, R07-10 bis : V au m³ = prix extérieur − transport jusqu'au port − empotage
// ramené au m³ d'un conteneur plein.
export function empotageAuM3(capacite: number, p: ParametresDepart): number {
  return auCentime(p.coutEmpotage / capacite);
}

export function valeurAuM3(prixExterieurM3: number, transportAuPortM3: number, capacite: number, p: ParametresDepart): number {
  return prixExterieurM3 - transportAuPortM3 - empotageAuM3(capacite, p);
}

// D-0357 : pour l'impôt, son stock compte au prix payé, ou à ce qu'il peut en tirer si c'est moins.
export const valeurDuStockPourLImpot = (prixPaye: Centimes, valeurRealisable: Centimes): Centimes => Math.min(prixPaye, valeurRealisable);

// D-0351 P1 : son port d'export dépend de la région, pas de la distance des autres échanges.
export function distanceAuPortDExport(region: string, distancePortKm: Record<string, number>): number {
  const distance = distancePortKm[region];
  if (distance === undefined) throw new RangeError(`aucune distance au port pour la région ${region}`);
  return distance;
}

const MOIS_D_ACHATS_DE_DEPART = 2; // constante : règle de D-0340 P1, un départ par mois

// D-0340 P1 : de quoi acheter le bois de ses deux premiers départs, au bord de la route.
export const tresorerieDeDepartDuNegociant = (nbConteneursDepart: number, capaciteM3: number, prixBordDeRouteM3: Centimes): Centimes =>
  Math.round(MOIS_D_ACHATS_DE_DEPART * nbConteneursDepart * capaciteM3 * prixBordDeRouteM3);
