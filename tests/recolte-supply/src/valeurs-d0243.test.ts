/**
 * Paramètres et règles de la scierie (D-0243). Les valeurs sont celles du fichier de paramètres du registre
 * (version 2026-12-22.5), sauf mention.
 */
import { describe, expect, it } from 'vitest';
import { Transformation } from './branchement';

describe('ICPE [D-0243 P7]', () => {
  const SEUILS = { declaration: 50, enregistrement: 250 };

  it('sous 50 kW, aucun dossier ; de 50 à 250 kW, déclaration ; au-delà, enregistrement', () => {
    expect(Transformation.regimeICPE(40, SEUILS)).toBe('aucun');
    expect(Transformation.regimeICPE(120, SEUILS)).toBe('declaration');
    expect(Transformation.regimeICPE(2_000, SEUILS)).toBe('enregistrement');
  });

  it('pas de délai sans dossier ni en déclaration (preuve de dépôt immédiate)', () => {
    expect(Transformation.delaiICPEMois('aucun', 0.1, 0.25)).toBe(0);
    expect(Transformation.delaiICPEMois('declaration', 0.1, 0.25)).toBe(0);
  });

  it('enregistrement : 5 mois, ou 7 avec une chance de 0,25', () => {
    expect(Transformation.delaiICPEMois('enregistrement', 0.5, 0.25)).toBe(5);
    expect(Transformation.delaiICPEMois('enregistrement', 0.1, 0.25)).toBe(7);
  });
});

describe('connexes [D-0243 P5]', () => {
  const R = { plaquettes: 0.6, sciures: 0.4 };

  it('100 m³ de billons, 10 d’écorce, 55 sciés, 3 de perte de parc : 10 d’écorces, 19,2 + 3 de plaquettes, 12,8 de sciures', () => {
    const c = Transformation.connexesDuSciage({ billonsSurEcorce: 100, ecorce: 10, scie: 55, perteDeParc: 3 }, R);
    expect(c.ecorces).toBeCloseTo(10, 9);
    expect(c.plaquettes).toBeCloseTo(22.2, 9);
    expect(c.sciures).toBeCloseTo(12.8, 9);
  });

  it('rien ne se perd : sciages + connexes = billons', () => {
    const c = Transformation.connexesDuSciage({ billonsSurEcorce: 100, ecorce: 10, scie: 55, perteDeParc: 3 }, R);
    expect(55 + c.ecorces + c.plaquettes + c.sciures).toBeCloseTo(100, 9);
  });
});

describe('gros bois hors seuil [D-0243 P4]', () => {
  it('revendus à 50 % du prix du lot', () => {
    expect(Transformation.prixDuGrosBois(200_000, 0.5)).toBe(100_000);
  });

  it('après un délai tiré uniformément entre 2 et 12 semaines (14 à 84 jours, D-0241 R10)', () => {
    expect(Transformation.delaiDeReventeGrosBoisJours(0, [2, 12])).toBe(14);
    expect(Transformation.delaiDeReventeGrosBoisJours(0.5, [2, 12])).toBe(49);
    expect(Transformation.delaiDeReventeGrosBoisJours(0.9999, [2, 12])).toBeLessThanOrEqual(84);
  });
});

describe('commandes [D-0243 P8]', () => {
  it('pénalité de retard : 10 % de la valeur manquante à l’échéance [D-0243 P8, D-0344 P4]', () => {
    expect(Transformation.penaliteDeRetard(1_500_000, 0.1)).toBe(150_000);
  });
});

describe('rendement d’une grande ligne [D-0243 P1, P2]', () => {
  it('1 600 m³/j × 220 j × 0,97 × 0,62 × 0,95 : environ 201 100 m³ de sciages étiquetés par an (sciage corrigé à 0,62 par le fondateur)', () => {
    expect(Transformation.sciagesEtiquetesParAn(1_600, 220, { parc: 0.97, sciage: 0.62, tri: 0.95 })).toBeCloseTo(201_108.16, 6);
  });

  it('ce volume tombe dans le repère de 200 000 à 220 000 m³ (M06-2)', () => {
    const v = Transformation.sciagesEtiquetesParAn(1_600, 220, { parc: 0.97, sciage: 0.62, tri: 0.95 });
    expect(v).toBeGreaterThanOrEqual(200_000);
    expect(v).toBeLessThanOrEqual(220_000);
  });
});
