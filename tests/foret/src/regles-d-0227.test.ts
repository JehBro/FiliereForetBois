/**
 * Quatre règles de la forêt tranchées par D-0227 : effet année par essence (F1), bois mort en deux stocks (F2, R03-12),
 * coupe jardinée (F3), mortalité de fond de l'année (F4). Les valeurs de k et le stock de départ sont des valeurs de paramètres.
 */
import { describe, expect, it } from 'vitest';
import { BoisMortModule, Climat, Croissance } from './branchement';
import type { EtatParcelleIrreguliere } from './contrat';
import { m3, volumes } from './fixtures';

describe('effet année par essence [D-0227 F1]', () => {
  const ECART = 0.08;

  it('une sensibilité de 0,08 donne l’effet de la région', () => {
    for (const annee of [2027, 2028, 2029]) {
      expect(Climat.effetAnneeDeLEssence(42, 'R', annee, ECART, 0.08)).toBeCloseTo(Climat.effetAnnee(42, 'R', annee, ECART), 9);
    }
  });

  it('une sensibilité moitié moindre donne un écart à 1 moitié moindre, de même signe (même z)', () => {
    for (const annee of [2027, 2028, 2029, 2030]) {
      const region = Climat.effetAnnee(42, 'R', annee, ECART);
      expect(Climat.effetAnneeDeLEssence(42, 'R', annee, ECART, 0.04) - 1).toBeCloseTo((region - 1) / 2, 9);
    }
  });

  it('une essence insensible (0) a toujours un effet de 1', () => {
    expect(Climat.effetAnneeDeLEssence(42, 'R', 2027, ECART, 0)).toBeCloseTo(1, 9);
  });
});

describe('bois mort en deux stocks [D-0227 F2, R03-12]', () => {
  const stock = (surPied: number, auSol: number) => ({ surPied: volumes([surPied])[0], auSol: volumes([auSol])[0] });
  const rien = { mortalite: 0, chablisNonExploites: 0, remanents: 0 };

  it('la mortalité entre sur pied ; chablis non exploités et rémanents entrent au sol', () => {
    const apres = BoisMortModule.uneAnnee(stock(0, 0), { mortalite: volumes([2])[0], chablisNonExploites: volumes([3])[0], remanents: volumes([1])[0] }, { tauxChute: 0, k: 0 });
    expect(m3(apres.surPied)).toBeCloseTo(2, 6);
    expect(m3(apres.auSol)).toBeCloseTo(4, 6);
  });

  it('sans décomposition, la chute déplace 10 % du sur-pied vers le sol, sans rien perdre', () => {
    const apres = BoisMortModule.uneAnnee(stock(9.6, 18), rien, { tauxChute: 0.1, k: 0 });
    expect(m3(apres.surPied)).toBeCloseTo(8.64, 1);
    expect(m3(apres.surPied) + m3(apres.auSol)).toBeCloseTo(27.6, 6);
  });

  it('les deux stocks se décomposent en exponentielle négative : 27,6 × e^(−0,032) = 26,73 m³/ha en un an', () => {
    const apres = BoisMortModule.uneAnnee(stock(9.6, 18), rien, { tauxChute: 0.1, k: 0.032 });
    expect(m3(apres.surPied) + m3(apres.auSol)).toBeCloseTo(27.6 * Math.exp(-0.032), 2);
  });

  it('un k plus fort (hêtre 0,054) décompose plus vite qu’un k faible (chêne 0,032)', () => {
    const hetre = BoisMortModule.uneAnnee(stock(9.6, 18), rien, { tauxChute: 0.1, k: 0.054 });
    const chene = BoisMortModule.uneAnnee(stock(9.6, 18), rien, { tauxChute: 0.1, k: 0.032 });
    expect(m3(hetre.surPied) + m3(hetre.auSol)).toBeLessThan(m3(chene.surPied) + m3(chene.auSol));
  });
});

describe('coupe jardinée [D-0227 F3]', () => {
  const parcelle = (m3ParClasse: number[]): EtatParcelleIrreguliere => ({ traitement: 'irregulier', groupe: 'feuillus', volumeParClasse: volumes(m3ParClasse), fertilite: 1 });
  const enM3 = (v: number[]) => v.map((x) => Math.round(m3(x) * 1000) / 1000);
  const AVANT = [40, 40, 40, 40, 40, 0, 0]; // 200 m³/ha, au plus 25 % = 50 m³/ha

  it('un excédent sous 25 % est prélevé en entier', () => {
    const r = Croissance.couperEnJardinant(parcelle(AVANT), volumes([40, 40, 30, 30, 20, 0, 0]), { ordre: 'gros_d_abord', prelevementMax: 0.25 });
    expect(enM3(r.preleveParClasse)).toEqual([0, 0, 10, 10, 20, 0, 0]);
  });

  it('un excédent au-delà de 25 % : 50 m³/ha, gros bois d’abord', () => {
    const r = Croissance.couperEnJardinant(parcelle(AVANT), volumes([40, 40, 20, 10, 0, 0, 0]), { ordre: 'gros_d_abord', prelevementMax: 0.25 });
    expect(enM3(r.preleveParClasse)).toEqual([0, 0, 0, 10, 40, 0, 0]);
    expect(enM3(r.etat.volumeParClasse)).toEqual([40, 40, 40, 30, 0, 0, 0]);
  });

  it('ou petits bois d’abord, au choix du joueur', () => {
    const r = Croissance.couperEnJardinant(parcelle(AVANT), volumes([40, 40, 20, 10, 0, 0, 0]), { ordre: 'petits_d_abord', prelevementMax: 0.25 });
    expect(enM3(r.preleveParClasse)).toEqual([0, 0, 20, 30, 0, 0, 0]);
  });

  it('une classe sous sa cible n’est jamais prélevée', () => {
    const r = Croissance.couperEnJardinant(parcelle(AVANT), volumes([50, 50, 30, 30, 30, 0, 0]), { ordre: 'gros_d_abord', prelevementMax: 0.25 });
    expect(enM3(r.preleveParClasse)).toEqual([0, 0, 10, 10, 10, 0, 0]);
  });

  it('elle repasse tous les `rotation_jardinage` ans', () => {
    expect(Croissance.estAnneeDeJardinage(2027, 2037, 10)).toBe(true);
    expect(Croissance.estAnneeDeJardinage(2027, 2036, 10)).toBe(false);
    expect(Croissance.estAnneeDeJardinage(2027, 2035, 8)).toBe(true);
  });
});

describe('mortalité de fond de l’année [D-0227 F4, amendée par D-0287]', () => {
  const P = { cvMortalite: 0.5, sensibMortaliteSecheresse: 0.5 };
  // facteur sécheresse = (1 + 0,5 × max(0, −z)) / 1,20 ; tolérance de 1e-4 sur un taux de 0,01

  it('z nuls (année humide ou moyenne) : le taux du type × 0,83', () => {
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, 0, 0, P)).toBeCloseTo(0.01 / 1.2, 4);
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, 0, 1, P)).toBeCloseTo(0.01 / 1.2, 4);
  });

  it('une parcelle à z = 1 meurt 1,5 fois plus', () => {
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, 1, 0, P)).toBeCloseTo(0.015 / 1.2, 4);
  });

  it('une année sèche (z région = −1) : × 1,5 / 1,20 = × 1,25', () => {
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, 0, -1, P)).toBeCloseTo(0.0125, 4);
  });

  it('les deux effets se multiplient : 0,01 × 1,5 × 2 / 1,20 = 0,025', () => {
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, 1, -2, P)).toBeCloseTo(0.025, 4);
  });

  it('jamais négatif', () => {
    expect(Croissance.tauxDeMortaliteDeLAnnee(0.01, -3, 0, P)).toBe(0);
  });
});

describe('mortalité de fond ou au plafond : la plus forte, pas la somme [D-0287 P1]', () => {
  it('une parcelle au plafond perd la mortalité au plafond si elle est plus forte', () => {
    expect(Croissance.mortaliteRetenueDeLAnnee(2, 5)).toBe(5);
  });

  it('loin du plafond, la mortalité de fond seule', () => {
    expect(Croissance.mortaliteRetenueDeLAnnee(2, 0)).toBe(2);
  });
});
