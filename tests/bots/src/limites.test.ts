/**
 * Limites et urgences, type par type (D-0184, I-0061 §3 et §11) : chaque limite se calcule sur
 * les comptes de l'acteur ; un effet de prix sort d'un mécanisme, jamais d'un réglage (D-0166 amendée).
 */
import { describe, expect, it } from 'vitest';
import type { ComptesDeSciage } from './contrat';
import { Limites } from './branchement';
import { euros } from './fixtures';

describe('B1 propriétaire qui vend un lot [D-0184]', () => {
  it('sans urgence, sa limite est son estimation du lot', () => {
    expect(Limites.limiteProprietaire(euros(10_000), 0.3, 0)).toBe(euros(10_000));
  });

  it('pressé, il baisse sa limite : estimation × (1 − remise × u)', () => {
    expect(Limites.limiteProprietaire(euros(10_000), 0.3, 0.5)).toBe(euros(8_500));
    expect(Limites.limiteProprietaire(euros(10_000), 0.3, 1)).toBe(euros(7_000));
  });

  it('un bois menacé (chablis, scolytes, dépérissement) met son urgence à 1', () => {
    expect(Limites.urgenceProprietaire({ besoinArgent: 0, boisMenace: true, degradation: 0 })).toBe(1);
  });

  it('sinon, la plus forte du besoin d\'argent et de la dégradation bord de route [D-0015]', () => {
    expect(Limites.urgenceProprietaire({ besoinArgent: 0.2, boisMenace: false, degradation: 0.6 })).toBe(0.6);
    expect(Limites.urgenceProprietaire({ besoinArgent: 0, boisMenace: false, degradation: 0 })).toBe(0);
  });
});

describe('B2 scierie qui achète des grumes [D-0184]', () => {
  const comptes: ComptesDeSciage = {
    rendementSciage: 0.53, // FAIT, résineux (S-0236)
    prixSciagesM3: euros(400),
    valeurConnexesM3: euros(40),
    coutSciageM3: euros(50),
    transportM3: euros(20),
    exploitationM3: euros(30),
    surPied: false,
  };

  it('valeur d\'usage : rendement × sciages + (1 − rendement) × connexes − sciage − transport', () => {
    // 0,53 × 400 + 0,47 × 40 − 50 − 20 = 212 + 18,80 − 70 = 160,80 €
    expect(Limites.valeurDUsage(comptes)).toBe(euros(160.8));
  });

  it('l\'exploitation ne se retranche que pour un lot sur pied', () => {
    expect(Limites.valeurDUsage({ ...comptes, surPied: true })).toBe(euros(130.8));
  });

  it('le chêne rend moins de sciages au m³ de grumes (rendement 0,43, S-0236)', () => {
    const chene = Limites.valeurDUsage({ ...comptes, rendementSciage: 0.43 });
    // 0,43 × 400 + 0,57 × 40 − 70 = 172 + 22,80 − 70 = 124,80 €
    expect(chene).toBe(euros(124.8));
  });

  it('stock confortable : elle garde sa marge (L = V − marge)', () => {
    expect(Limites.limiteScierie(euros(150), euros(15), euros(30), 0)).toBe(euros(135));
  });

  it('stock qui va manquer : elle peut payer au-dessus de sa valeur d\'usage (R07-10)', () => {
    expect(Limites.limiteScierie(euros(150), euros(15), euros(30), 1)).toBe(euros(180));
    // u = 0,5 : 150 − 7,50 + 15 = 157,50 €
    expect(Limites.limiteScierie(euros(150), euros(15), euros(30), 0.5)).toBe(euros(157.5));
  });

  it('le coût d\'arrêt évité vaut ses frais fixes par jour divisés par sa consommation par jour', () => {
    expect(Limites.coutArretEvite(euros(3_000), 100)).toBe(euros(30));
  });

  it('urgence de stock : (jours cible − jours couverts) / jours cible', () => {
    // (1 000 + 500 m³) / 100 m³ par jour = 15 jours couverts sur 30 visés
    const u = Limites.urgenceStock(30, { stockM3: 1_000, achetesNonLivresM3: 500, contratsAttendusM3: 0, consommationJourM3: 100 });
    expect(u).toBe(0.5);
  });

  it('les livraisons sous contrat attendues comptent dans la couverture', () => {
    const u = Limites.urgenceStock(30, { stockM3: 1_000, achetesNonLivresM3: 500, contratsAttendusM3: 1_500, consommationJourM3: 100 });
    expect(u).toBe(0);
  });

  it('l\'urgence de stock reste entre 0 et 1', () => {
    expect(Limites.urgenceStock(30, { stockM3: 0, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 100 })).toBe(1);
    expect(Limites.urgenceStock(30, { stockM3: 9_000, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 100 })).toBe(0);
  });
});

describe('B3, B4, B6, B7 : scierie qui vend, négociant, transporteur, ETF [D-0184]', () => {
  it('scierie qui vend ses sciages : coût de revient × (1 − remise × u)', () => {
    expect(Limites.limiteVenteDuStock(euros(300), 0.2, 0)).toBe(euros(300));
    expect(Limites.limiteVenteDuStock(euros(300), 0.2, 0.5)).toBe(euros(270));
  });

  it('négociant : prix extérieur − transport − frais, moins sa marge tant qu\'il n\'est pas pressé', () => {
    expect(Limites.limiteNegociant(euros(200), euros(30), euros(10), euros(20), 0)).toBe(euros(140));
    expect(Limites.limiteNegociant(euros(200), euros(30), euros(10), euros(20), 1)).toBe(euros(160));
  });

  it('transporteur : coût de revient du voyage plus sa marge minimale', () => {
    // (100 + 1,50 × 80) × 1,05 = 231 €
    expect(Limites.limiteTransporteur(euros(100), euros(1.5), 80, 0.05)).toBe(euros(231));
  });

  it('ETF : une file courte la presse, une file longue lui permet d\'être chère', () => {
    expect(Limites.urgenceETF(2, 8)).toBe(0.75);
    expect(Limites.urgenceETF(8, 8)).toBe(0);
    expect(Limites.urgenceETF(12, 8)).toBe(0);
  });
});

describe('B15 urgence de trésorerie [D-0184]', () => {
  it('(seuil d\'alerte − trésorerie) / seuil, entre 0 et 1', () => {
    expect(Limites.urgenceTresorerie(euros(30_000), euros(40_000))).toBe(0.25);
    expect(Limites.urgenceTresorerie(euros(50_000), euros(40_000))).toBe(0);
    expect(Limites.urgenceTresorerie(euros(-5_000), euros(40_000))).toBe(1);
  });
});
