// Croissance de la forêt : courbes par âge et volume par classe de diamètre.
//
// Ce module ne contient que les règles tranchées. Le pas mensuel (régulier
// et irrégulier) et le facteur de densité attendent les remontées R-2 et R-4.

import { exponentielle, puissance } from '../calcul/fonctions';
import { depuisM3ParHa, versM3ParHa, type VolumeParHa } from './grandeurs';

// Courbe A × (1 − exp(−k × t))^c, t = âge total en années (R03-05, D-0109, D-0110).
export interface CourbeParAge {
  A: number;
  k: number;
  c: number;
}

// Part de la croissance qui va dans chaque classe de diamètre, pour une
// tranche d'âge (régulier) ou de capital (irrégulier). D-0180, I-0060 D3.
export interface TrancheDeRepartition {
  reference: number;
  parts: number[];
}

export interface EtatParcelleReguliere {
  traitement: 'regulier' | 'taillis';
  ageJours: number;
  productionTotale: VolumeParHa;
  volumeParClasse: VolumeParHa[];
  fertilite: number;
}

export interface EtatParcelleIrreguliere {
  traitement: 'irregulier';
  groupe: 'feuillus' | 'resineux';
  volumeParClasse: VolumeParHa[];
  fertilite: number;
}

export type ModeEclaircie = 'par_le_bas' | 'par_le_haut' | 'selective';

export function volumeCourbe(courbe: CourbeParAge, ageAnnees: number): VolumeParHa {
  if (!Number.isFinite(ageAnnees) || ageAnnees < 0) throw new RangeError(`âge refusé : ${ageAnnees}`);
  const avancement = 1 - exponentielle(-courbe.k * ageAnnees);
  return depuisM3ParHa(courbe.A * puissance(avancement, courbe.c));
}

export function volumeSurPied(etat: { volumeParClasse: VolumeParHa[] }): VolumeParHa {
  return etat.volumeParClasse.reduce((total, volume) => total + volume, 0);
}

// Parts de croissance à un âge (ou un capital) donné : linéaires entre deux
// tranches, celles de la tranche du bord avant la première et après la dernière.
// « Interpolée entre les tranches » est décidé (I-0060 D3) ; la forme linéaire
// est celle que proposent les tests du registre.
export function repartitionA(reference: number, tranches: TrancheDeRepartition[]): number[] {
  if (tranches.length === 0) throw new Error('répartition : aucune tranche');
  const triees = [...tranches].sort((a, b) => a.reference - b.reference);
  const premiere = triees[0];
  const derniere = triees[triees.length - 1];
  if (reference <= premiere.reference) return [...premiere.parts];
  if (reference >= derniere.reference) return [...derniere.parts];
  const indiceSuivante = triees.findIndex((tranche) => tranche.reference > reference);
  const avant = triees[indiceSuivante - 1];
  const apres = triees[indiceSuivante];
  const poids = (reference - avant.reference) / (apres.reference - avant.reference);
  return avant.parts.map((part, classe) => part + (apres.parts[classe] - part) * poids);
}

// Retire un volume en partant des plus petites classes (I-0060 D4 et D5).
function retirerParLeBas(volumeParClasse: VolumeParHa[], volume: VolumeParHa): VolumeParHa[] {
  let resteARetirer = volume;
  return volumeParClasse.map((volumeDeLaClasse) => {
    const retire = Math.min(volumeDeLaClasse, resteARetirer);
    resteARetirer -= retire;
    return retire;
  });
}

// Retire la même part de chaque classe (I-0060 D5, éclaircie sélective).
// Les arrondis sont faits sur les volumes cumulés : la somme retirée vaut
// exactement le volume demandé, sans perte d'unité.
function retirerLaMemePart(volumeParClasse: VolumeParHa[], volume: VolumeParHa): VolumeParHa[] {
  const total = volumeParClasse.reduce((somme, v) => somme + v, 0);
  let cumul = 0;
  let dejaRetire = 0;
  return volumeParClasse.map((volumeDeLaClasse) => {
    cumul += volumeDeLaClasse;
    const retireCumule = Math.round((cumul * volume) / total);
    const retire = retireCumule - dejaRetire;
    dejaRetire = retireCumule;
    return retire;
  });
}

function verifierVolumeARetirer(etat: { volumeParClasse: VolumeParHa[] }, volume: VolumeParHa): void {
  if (!Number.isSafeInteger(volume) || volume < 0) throw new RangeError(`volume à retirer refusé : ${volume}`);
  if (volume > volumeSurPied(etat)) {
    throw new RangeError(`volume à retirer (${volume}) supérieur au volume sur pied (${volumeSurPied(etat)})`);
  }
}

// D-0121 : une éclaircie ne change pas la production totale P ; seul le sur-pied baisse.
export function eclaircir<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
  etat: E,
  volume: VolumeParHa,
  mode: ModeEclaircie,
): { etat: E; preleveParClasse: VolumeParHa[] } {
  verifierVolumeARetirer(etat, volume);
  let preleveParClasse: VolumeParHa[];
  if (mode === 'par_le_bas') preleveParClasse = retirerParLeBas(etat.volumeParClasse, volume);
  else if (mode === 'selective') preleveParClasse = retirerLaMemePart(etat.volumeParClasse, volume);
  else throw new Error('éclaircie par le haut : répartition entre les classes non tranchée (remontée R-5)');
  const volumeParClasse = etat.volumeParClasse.map((v, classe) => v - preleveParClasse[classe]);
  return { etat: { ...etat, volumeParClasse }, preleveParClasse };
}

// R03-15 : chaque année, la part tirée du sur-pied meurt ; D-0180 (I-0060 D4) :
// d'abord dans les petites classes. Le volume mort va au bois mort (D-0152).
export function mortaliteDeFond<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
  etat: E,
  tauxTire: number,
): { etat: E; mortalite: VolumeParHa } {
  if (!Number.isFinite(tauxTire) || tauxTire < 0 || tauxTire > 1) {
    throw new RangeError(`taux de mortalité refusé : ${tauxTire}`);
  }
  const mortalite = Math.round(volumeSurPied(etat) * tauxTire);
  const retire = retirerParLeBas(etat.volumeParClasse, mortalite);
  const volumeParClasse = etat.volumeParClasse.map((v, classe) => v - retire[classe]);
  return { etat: { ...etat, volumeParClasse }, mortalite };
}

// U-0061, R03-08 : le taillis est coupé à blanc et repousse de souche, sans
// plantation. Tout le sur-pied est récolté ; l'âge et P repartent de zéro.
export function couperTaillisARas(etat: EtatParcelleReguliere): { etat: EtatParcelleReguliere; recolte: VolumeParHa } {
  if (etat.traitement !== 'taillis') throw new Error('coupe rase de taillis refusée : la parcelle n\'est pas un taillis');
  return {
    etat: { ...etat, ageJours: 0, productionTotale: 0, volumeParClasse: etat.volumeParClasse.map(() => 0) },
    recolte: volumeSurPied(etat),
  };
}

// D-0131, C-0003 point 17 : au passage en irrégulier, le capital vaut le
// volume sur pied, classe par classe. La parcelle n'a plus d'âge.
export function passerEnIrregulier(
  etat: EtatParcelleReguliere,
  groupe: 'feuillus' | 'resineux',
): EtatParcelleIrreguliere {
  return { traitement: 'irregulier', groupe, volumeParClasse: [...etat.volumeParClasse], fertilite: etat.fertilite };
}

// I-0060 D1 : les tiges se déduisent du volume moyen d'un arbre de chaque classe.
export function tigesParHa(etat: { volumeParClasse: VolumeParHa[] }, volumeMoyenArbreM3: number[]): number {
  const tiges = etat.volumeParClasse.reduce(
    (somme, volume, classe) => somme + versM3ParHa(volume) / volumeMoyenArbreM3[classe],
    0,
  );
  return Math.round(tiges);
}
