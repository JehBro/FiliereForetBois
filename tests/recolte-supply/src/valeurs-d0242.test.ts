/**
 * Paramètres de la supply (D-0242) : ce qui change la forme d'un calcul ou que l'on peut vérifier
 * avec les valeurs décidées. Les autres valeurs vivent dans le fichier de paramètres du registre
 * (`registre/parametres/parametres-foretbois.json`, version 2026-12-22.3).
 */
import { describe, expect, it } from 'vitest';
import { Pilotage, Stocks, Transport } from './branchement';
import type { ParametresDegradation, VueGeographie } from './contrat';
import { DEGRADATION_DE_TEST } from './fixtures';

const A_200_KM: VueGeographie = { distanceReseauKm: (o, d) => (o === d ? 0 : 200), distanceVolDOiseauKm: () => 150 };
const A_100_KM: VueGeographie = { distanceReseauKm: (o, d) => (o === d ? 0 : 100), distanceVolDOiseauKm: () => 80 };
const TARIF_D0242 = { partFixeCentimes: 9_000, partParKmCentimes: 540, palierKm: 150, partParKmAuDelaCentimes: 270 };

describe('coût du voyage [D-0242 P2, P2 bis]', () => {
  it('90 € + 5,40 € par km sous le palier : 100 km coûtent 630 €', () => {
    expect(Transport.coutDuVoyage(1, 2, A_100_KM, TARIF_D0242)).toBe(63_000);
  });

  it('au-delà de 150 km, le km coûte moitié : 200 km coûtent 90 + 150 × 5,40 + 50 × 2,70 = 1 035 €', () => {
    expect(Transport.coutDuVoyage(1, 2, A_200_KM, TARIF_D0242)).toBe(103_500);
  });
});

describe('charge d’un camion avec les valeurs décidées [D-0242 P1, R05-09]', () => {
  const CAMION = { ptraKg: 48_000, masseTracteurKg: 9_000, masseRemorqueKg: 14_000 };

  it('épicéa-sapin à 790 kg/m³ : environ 31,6 m³, près du repère de 30 m³ (M05-4)', () => {
    expect(Transport.chargeParCamionM3(CAMION, 790)).toBeCloseTo(25_000 / 790, 6);
  });

  it('hêtre à 1 025 kg/m³ : environ 24,4 m³ ; douglas à 710 kg/m³ : environ 35,2 m³', () => {
    expect(Transport.chargeParCamionM3(CAMION, 1_025)).toBeCloseTo(25_000 / 1_025, 6);
    expect(Transport.chargeParCamionM3(CAMION, 710)).toBeCloseTo(25_000 / 710, 6);
  });
});

describe('annulation d’un camion [D-0242 P6 bis]', () => {
  const GRILLE = [
    { preavisMinJours: 1, fraisCentimes: 0 },
    { preavisMinJours: 0, fraisCentimes: 63_000 },
  ];

  it('24 h ou plus avant le voyage : rien à payer', () => {
    expect(Pilotage.fraisDAnnulation(1, GRILLE)).toBe(0);
    expect(Pilotage.fraisDAnnulation(5, GRILLE)).toBe(0);
  });

  it('moins de 24 h avant : le prix du voyage', () => {
    expect(Pilotage.fraisDAnnulation(0, GRILLE)).toBe(63_000);
  });
});

describe('facteur de chaleur par groupe [D-0242 P4]', () => {
  const CHALEUR = [0, 0, 0.1, 0.15, 0.4, 0.8, 1, 1, 0.7, 0.3, 0.1, 0];
  const CHENE_COLORATION = [0, 0, 0, 0, 0, 0.8, 1, 1, 0.7, 0, 0, 0];
  const P = (): ParametresDegradation => ({
    ...DEGRADATION_DE_TEST,
    facteurChaleur: CHALEUR,
    facteurChaleurDuGroupe: { chene_chataignier: { coloration: CHENE_COLORATION } },
  });

  it('épicéa en mai : le facteur commun, 0,4', () => {
    expect(Stocks.facteurChaleurDuMois('epicea_sapin', 'coloration', 4, P())).toBeCloseTo(0.4, 12);
  });

  it('chêne : pas de coloration en mai, celle de juillet suit le facteur du groupe', () => {
    expect(Stocks.facteurChaleurDuMois('chene_chataignier', 'coloration', 4, P())).toBe(0);
    expect(Stocks.facteurChaleurDuMois('chene_chataignier', 'coloration', 6, P())).toBe(1);
  });

  it('le facteur propre au chêne ne touche pas sa pourriture', () => {
    expect(Stocks.facteurChaleurDuMois('chene_chataignier', 'pourriture', 4, P())).toBeCloseTo(0.4, 12);
  });
});

describe('voyage avec son propre camion [D-0259]', () => {
  it('0,67 du tarif transporteur : 100 km → 0,67 × 630 € = 422,10 €', () => {
    expect(Transport.coutDuVoyageCamionPropre(1, 2, A_100_KM, TARIF_D0242, 0.67)).toBe(42_210);
  });

  it('au-delà du palier aussi : 200 km → 0,67 × 1 035 € = 693,45 €', () => {
    expect(Transport.coutDuVoyageCamionPropre(1, 2, A_200_KM, TARIF_D0242, 0.67)).toBe(69_345);
  });
});

describe('voyages d’un camion par jour [D-0289 P1]', () => {
  it('9 h / (aller-retour à 50 km/h + 1,5 h), arrondi vers le bas', () => {
    expect(Transport.voyagesParJour(10)).toBe(4); // 9 / 1,9
    expect(Transport.voyagesParJour(30)).toBe(3); // 9 / 2,7
    expect(Transport.voyagesParJour(100)).toBe(1); // 9 / 5,5
  });

  it('au moins un voyage, même au-delà d’une journée de conduite', () => {
    expect(Transport.voyagesParJour(200)).toBe(1); // 9 / 9,5
  });
});
