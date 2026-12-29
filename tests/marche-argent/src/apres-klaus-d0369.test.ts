/** Scénario « Après Klaus » (D-0369, R-84). Paramètres 2026-12-29.6. */
import { describe, expect, it } from 'vitest';
import { Etat, Marche } from './branchement';

const euros = (e: number) => e * 100;
const transport = { distance_min_km: 150, distance_plafond_km: 600, montant_plafond_eur_t: 15 };

describe('Coûts d’un scénario historique ramenés comme les prix [D-0369 P1]', () => {
  it('coût d’aujourd’hui × prix de l’année ÷ prix d’aujourd’hui : 20 € avec des prix passés de 40 à 28 € → 14 €', () => {
    expect(Marche.coutDuScenarioHistorique(euros(20), euros(28), euros(40))).toBe(euros(14));
  });

  it('la marge garde le même rapport au prix', () => {
    const prixAujourdhui = euros(40);
    const prixScenario = euros(28);
    const cout = Marche.coutDuScenarioHistorique(euros(30), prixScenario, prixAujourdhui);
    expect((prixScenario - cout) / prixScenario).toBeCloseTo((prixAujourdhui - euros(30)) / prixAujourdhui, 9);
  });
});

describe('Gré à gré de bois couché [D-0369 P2]', () => {
  it('la grande ligne du dehors fait son offre à chaque séance', () => {
    expect(Marche.grandeLigneOffreALaSeanceSurUnGreAGre(true)).toBe(true);
  });
});

describe('Aides aux chablis de 2009 [D-0369 P3]', () => {
  it('transport : rien sous 150 km', () => {
    expect(Etat.aideTransportChablisParTonne(100, false, transport)).toBe(0);
  });

  it('transport : saut voulu à 150 km inclus : 149 km → 0, 150 km → 3,75 €/t (précision)', () => {
    expect(Etat.aideTransportChablisParTonne(149, false, transport)).toBe(0);
    expect(Etat.aideTransportChablisParTonne(150, false, transport)).toBe(375);
  });

  it('transport : 15 × d ÷ 600 €/t de 150 à 600 km : 300 km → 7,50 €/t', () => {
    expect(Etat.aideTransportChablisParTonne(300, false, transport)).toBe(750);
  });

  it('transport : 15 €/t à 600 km et plus, ou par voie d’eau', () => {
    expect(Etat.aideTransportChablisParTonne(800, false, transport)).toBe(1_500);
    expect(Etat.aideTransportChablisParTonne(50, true, transport)).toBe(1_500);
  });

  it('rupture de charge : 5 €/t, une seule fois par volume', () => {
    expect(Etat.aideRuptureDeCharge(100, false, 5)).toBe(euros(500));
    expect(Etat.aideRuptureDeCharge(100, true, 5)).toBe(0);
  });

  it('stockage : moitié du coût de l’aire, au plus 12 €/t stockée', () => {
    expect(Etat.aideStockageChablis(euros(400_000), 25_000, 0.5, 12)).toBe(euros(200_000));
    expect(Etat.aideStockageChablis(euros(800_000), 25_000, 0.5, 12)).toBe(euros(300_000));
  });

  it('les aides valent deux ans après la tempête', () => {
    expect(Etat.aidesChablisEnVigueur(1.5, 2)).toBe(true);
    expect(Etat.aidesChablisEnVigueur(2.5, 2)).toBe(false);
  });

  it('le jour des deux ans est exclu (précision)', () => {
    expect(Etat.aidesChablisEnVigueur(0, 2)).toBe(true);
    expect(Etat.aidesChablisEnVigueur(2, 2)).toBe(false);
  });

  it('tonnes en m³ par la densité verte : 100 t à 0,9 t/m³ → 111,1 m³ [P3, lecture 4]', () => {
    expect(Etat.tonnesEnM3(100, 0.9)).toBeCloseTo(111.111, 3);
  });
});
