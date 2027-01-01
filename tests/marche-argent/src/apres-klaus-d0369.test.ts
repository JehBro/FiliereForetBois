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

  it('les aides s’ouvrent au début du 2e mois après la tempête : le 1er mars 2009 [D-0370 P4, D-0371]', () => {
    expect(Etat.aidesChablisEnVigueur('2009-01-24', '2009-02-20', 2)).toBe(false);
    expect(Etat.aidesChablisEnVigueur('2009-01-24', '2009-03-01', 2)).toBe(true);
  });

  it('elles se ferment deux ans après la tempête, ce dernier jour exclu', () => {
    expect(Etat.aidesChablisEnVigueur('2009-01-24', '2011-01-23', 2)).toBe(true);
    expect(Etat.aidesChablisEnVigueur('2009-01-24', '2011-01-24', 2)).toBe(false);
  });

  it('aide au stockage : tout dépôt arrosé, sans taille minimale ; tonnes = capacité ; terrain non compris [D-0370 P2, D-0371]', () => {
    const petit = { arrose: true, capaciteT: 2_000, coutAmenagement: euros(30_000), coutTerrain: euros(10_000) };
    expect(Etat.aideStockageDUnDepot(petit, 0.5, 12)).toBe(euros(15_000));
    expect(Etat.aideStockageDUnDepot({ ...petit, coutAmenagement: euros(60_000) }, 0.5, 12)).toBe(euros(24_000));
    expect(Etat.aideStockageDUnDepot({ ...petit, arrose: false }, 0.5, 12)).toBe(0);
  });

  it('l’aide ne compte pas dans la valeur du dépôt [D-0371]', () => {
    expect(Etat.valeurDuDepot({ coutAmenagement: euros(30_000), coutTerrain: euros(10_000) }, euros(15_000))).toBe(euros(40_000));
  });

  it('tonnes en m³ par la densité verte : 100 t à 0,9 t/m³ → 111,1 m³ [P3, lecture 4]', () => {
    expect(Etat.tonnesEnM3(100, 0.9)).toBeCloseTo(111.111, 3);
  });
});

describe('Prix du dehors pour le pin maritime dans « Après Klaus » [D-0370 P1]', () => {
  const serie = { '2008': 28.7, '2009': 10.4, '2010': 24.0, '2014': 34.6 };

  const tempete = '2009-01-24';

  it('par paliers : la valeur d’une année connue tient toute l’année', () => {
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2008-05-01', tempete)).toBe(2_870);
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2009-11-30', tempete)).toBe(1_040);
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2014-01-02', tempete)).toBe(3_460);
  });

  it('années manquantes par la droite, chacune tenue toute l’année : 2011 = 26,65 ; 2012 = 29,30 ; 2013 = 31,95 (précision)', () => {
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2011-12-31', tempete)).toBe(2_665);
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2012-01-01', tempete)).toBe(2_930);
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2013-07-14', tempete)).toBe(3_195);
  });

  it('2009 : valeur de 2008 avant la tempête, celle de 2009 dès le 24 janvier (précision)', () => {
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2009-01-23', tempete)).toBe(2_870);
    expect(Marche.prixDuDehorsPinMaritimeSC1(serie, '2009-01-24', tempete)).toBe(1_040);
  });

  it('prix bord de route = sur pied + abattage + débardage moyens', () => {
    expect(Marche.prixDuDehorsBordDeRoute(1_040, 900, 700)).toBe(2_640);
  });
});

describe('Prix du dehors pour l’épicéa dans « Scolytes dans l’Est » [D-0375 P1]', () => {
  const serie = { '2018': 46, '2019': 36, '2020': 36, '2021': 44 };

  it('par palier annuel, 2018 dès l’ouverture du 1er avril 2018', () => {
    expect(Marche.prixDuDehorsEpiceaSC2(serie, '2018-04-01')).toBe(4_600);
    expect(Marche.prixDuDehorsEpiceaSC2(serie, '2018-12-31')).toBe(4_600);
    expect(Marche.prixDuDehorsEpiceaSC2(serie, '2019-01-01')).toBe(3_600);
    expect(Marche.prixDuDehorsEpiceaSC2(serie, '2021-03-31')).toBe(4_400);
  });
});

describe('La série historique est un prix payé en forêt [D-0378 P1]', () => {
  const base = { valeurDeLaSerie: 1_040, prixExterieur: 7_000, transportExterieur: 1_500 };

  it('essence de la série dans un scénario historique : la valeur de la série, sans retirer le transport (vers 10 € en 2009)', () => {
    expect(Marche.offreDuDehorsSurPied({ ...base, scenarioHistorique: true, essenceDeLaSerie: true })).toBe(1_040);
  });

  it('une autre essence, ou hors scénario historique : prix extérieur moins le transport', () => {
    expect(Marche.offreDuDehorsSurPied({ ...base, scenarioHistorique: true, essenceDeLaSerie: false })).toBe(5_500);
    expect(Marche.offreDuDehorsSurPied({ ...base, scenarioHistorique: false, essenceDeLaSerie: true })).toBe(5_500);
  });

  it('la limite du bois menacé se calcule sur ce même prix', () => {
    expect(Marche.prixPourLaValeurDuBoisMenace(3_000, 1_040)).toBe(1_040);
  });
});
