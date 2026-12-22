/**
 * Formes tranchées après les remontées R-2 à R-4 du développeur :
 * - D-0199 : facteur de densité fait de segments de droite entre des points ;
 * - D-0200 : effet année tiré par une loi proche de la normale (12 tirages uniformes), bornée à 6 écarts-types ;
 * - D-0201 : croissance mensuelle de l'irrégulier, classe de capital relue chaque mois, gains composés.
 */
import { describe, expect, it } from 'vitest';
import { Climat, Croissance } from './branchement';
import type { EtatParcelleIrreguliere } from './contrat';
import { enQuatreClasses, LOIS_CHENES_DE_TEST, LONGUEURS_DES_MOIS, surPiedM3, TAUX_FEUILLUS_DE_TEST, toutDansLaClasse, volumes } from './fixtures';

const lois = LOIS_CHENES_DE_TEST;
/**
 * L'argument de facteurDensite est le sur-pied rapporté au plafond V(âge) × facteurDensiteMax.
 * Le seuil de sous-densité, `seuil_sous_densite` × V(âge), vaut donc 0,5 / 1,37 du plafond.
 */
const SEUIL = lois.seuilSousDensite / lois.facteurDensiteMax;

describe('facteur de densité en segments de droite [D-0199]', () => {
  it('à mi-chemin du plafond et de la densité optimale (0,85), il vaut la moyenne 1,08', () => {
    expect(Croissance.facteurDensite(0.85, lois)).toBeCloseTo(1.08, 6);
  });

  it('au quart du chemin depuis la densité optimale (0,775), il vaut 1,12', () => {
    expect(Croissance.facteurDensite(0.775, lois)).toBeCloseTo(1.12, 6);
  });

  it('il revient à 1 au seuil de sous-densité', () => {
    expect(Croissance.facteurDensite(SEUIL, lois)).toBeCloseTo(1, 6);
  });

  it('à mi-chemin de la densité optimale et du seuil, il vaut 1,08', () => {
    expect(Croissance.facteurDensite((lois.densiteOptimale + SEUIL) / 2, lois)).toBeCloseTo(1.08, 6);
  });

  // Lecture de « le ralentissement est proportionnel » : facteur = densité / seuil, nul à densité nulle.
  it('sous le seuil, le ralentissement est proportionnel : à la moitié du seuil, le facteur vaut 0,5', () => {
    expect(Croissance.facteurDensite(SEUIL / 2, lois)).toBeCloseTo(0.5, 6);
  });
});

describe('loi de l’effet année [D-0200]', () => {
  const ECART = 0.08;
  const tirer = () => Array.from({ length: 5_000 }, (_, i) => Climat.effetAnnee(42, 'region-test', 2000 + i, ECART));

  it('l’écart à 1 ne dépasse jamais 6 écarts-types (±0,48)', () => {
    for (const e of tirer()) expect(Math.abs(e - 1)).toBeLessThanOrEqual(6 * ECART + 1e-9);
  });

  it('la plupart des années tombent entre 0,92 et 1,08 (environ 68 %, comme une loi normale)', () => {
    const t = tirer();
    const part = t.filter((e) => e >= 1 - ECART && e <= 1 + ECART).length / t.length;
    expect(part).toBeGreaterThan(0.64);
    expect(part).toBeLessThan(0.72);
  });

  it('les années très sèches ou très fastes (au-delà de 2 écarts-types) sont rares (environ 5 %)', () => {
    const t = tirer();
    const part = t.filter((e) => Math.abs(e - 1) > 2 * ECART).length / t.length;
    expect(part).toBeGreaterThan(0.03);
    expect(part).toBeLessThan(0.07);
  });
});

describe('croissance mensuelle de l’irrégulier [D-0201]', () => {
  const irreguliere = (capitalM3: number, fertilite = 1): EtatParcelleIrreguliere => ({
    traitement: 'irregulier',
    groupe: 'feuillus',
    volumeParClasse: volumes(enQuatreClasses(capitalM3)),
    fertilite,
  });
  const unMois = (etat: EtatParcelleIrreguliere, joursDuMois: number, effetAnnee = 1) =>
    Croissance.pasMensuelIrregulier(etat, TAUX_FEUILLUS_DE_TEST, toutDansLaClasse(4), { joursDuMois, effetAnnee }).etat;

  it('un mois : capital × taux × jours / 365 × fertilité × effet année', () => {
    // 120 × 0,033 × 31 / 365 × 1,2 × 1,1
    const attendu = 120 * (1 + (0.033 * 31 / 365) * 1.2 * 1.1);
    expect(surPiedM3(unMois(irreguliere(120, 1.2), 31, 1.1))).toBeCloseTo(attendu, 2);
  });

  it('les gains se composent mois après mois sur une année', () => {
    let etat = irreguliere(120);
    let attendu = 120;
    for (const jours of LONGUEURS_DES_MOIS) {
      etat = unMois(etat, jours);
      attendu *= 1 + (0.033 * jours) / 365;
    }
    expect(surPiedM3(etat)).toBeCloseTo(attendu, 2);
  });

  it('la classe de capital est relue chaque mois : passé 150 m³/ha, le taux de la classe suivante s’applique', () => {
    // Janvier à 149,8 : taux 3,3 %, le capital passe à 150,22 ; février au taux 3 %.
    const apresJanvier = 149.8 * (1 + (0.033 * 31) / 365);
    const apresFevrier = apresJanvier * (1 + (0.03 * 28) / 365);
    expect(surPiedM3(unMois(unMois(irreguliere(149.8), 31), 28))).toBeCloseTo(apresFevrier, 2);
  });
});
