/** Carnet de commandes de la scierie du joueur (D-0338, D-0344). Paramètres 2026-12-28.10. */
import { describe, expect, it } from 'vitest';
import { Carnet } from './branchement';

describe('Commandes proposées [D-0338 P1, P2]', () => {
  it('seulement sur les familles et essences que la scierie scie déjà', () => {
    const sciees = [{ famille: 'construction', essence: 'douglas' }];
    expect(Carnet.commandeProposable('construction', 'douglas', sciees)).toBe(true);
    expect(Carnet.commandeProposable('construction', 'epicea', sciees)).toBe(false);
    expect(Carnet.commandeProposable('emballage', 'douglas', sciees)).toBe(false);
  });

  it('une commande se paie au prix du jour : prime 0', () => {
    expect(Carnet.prixDUneCommande(25_000, 0)).toBe(25_000);
  });

  it('échéance à 4 semaines', () => {
    expect(Carnet.echeanceDUneCommande(100, 4)).toBe(128);
  });

  it('le volume proposé suit la production de la semaine (part inventée : la vraie est privée)', () => {
    expect(Carnet.volumeProposeEnCommandes(600, 0.5, 1)).toBeCloseTo(300, 9);
  });
});

describe('Réputation [D-0338 P4]', () => {
  it('sans retard, la part est entière', () => {
    expect(Carnet.facteurDeReputation([], 0.1, 6)).toBe(1);
  });

  it('un retard récent réduit la part de 10 %', () => {
    expect(Carnet.facteurDeReputation([2], 0.1, 6)).toBeCloseTo(0.9, 12);
  });

  it('un retard de plus de 6 mois est oublié', () => {
    expect(Carnet.facteurDeReputation([7], 0.1, 6)).toBe(1);
  });

  it('plusieurs retards : les baisses se multiplient, 0,9 × 0,9 = 0,81 [précision]', () => {
    expect(Carnet.facteurDeReputation([1, 3], 0.1, 6)).toBeCloseTo(0.81, 12);
  });

  it('un retard de 6 mois pile compte encore [précision]', () => {
    expect(Carnet.facteurDeReputation([6], 0.1, 6)).toBeCloseTo(0.9, 12);
  });

  it('la part ne tombe jamais à zéro', () => {
    expect(Carnet.facteurDeReputation([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5], 0.1, 6)).toBeGreaterThan(0);
  });

  it('le volume proposé suit la réputation', () => {
    expect(Carnet.volumeProposeEnCommandes(600, 0.5, 0.9)).toBeCloseTo(270, 9);
  });
});

describe('Saison de la demande [D-0338 P2, précision]', () => {
  const table = { avril_octobre: 1.0833, novembre_mars: 0.8833 };
  const f = (m: number) => Carnet.facteurSaisonnierDeLaDemande(m, table);

  it('fort d’avril à octobre inclus : 1,0833', () => {
    for (const m of [4, 5, 6, 7, 8, 9, 10]) expect(f(m)).toBe(1.0833);
  });

  it('faible de novembre à mars : 0,8833', () => {
    for (const m of [11, 12, 1, 2, 3]) expect(f(m)).toBe(0.8833);
  });

  it('la moyenne des 12 mois vaut 1', () => {
    let somme = 0;
    for (let m = 1; m <= 12; m++) somme += f(m);
    expect(somme / 12).toBeCloseTo(1, 3);
  });
});

describe('Stock de sciages plein [D-0338 P3, précision, D-0354 P1]', () => {
  it('le surplus se vend au comptant, le stock reste au plein', () => {
    expect(Carnet.entreeAuStockDeSciages(900, 200, 1000)).toEqual({ stockM3: 1000, surplusVenduAuComptantM3: 100 });
  });

  it('avec de la place, tout entre au parc', () => {
    expect(Carnet.entreeAuStockDeSciages(500, 200, 1000)).toEqual({ stockM3: 700, surplusVenduAuComptantM3: 0 });
  });
});

describe('Parc, comptant, consigne et échéance [D-0344]', () => {
  it('stock de sciages, vert et sec ensemble = un nombre de semaines de production (inventé : le vrai est privé) [D-0354 P1]', () => {
    expect(Carnet.capaciteDuStockDeSciages(3_900, 5)).toBe(19_500);
  });

  it('le comptant se vend 5 % sous le prix du scénario', () => {
    expect(Carnet.prixAuComptant(20_000, 0.05)).toBe(19_000);
  });

  it('accepte tant que le promis tient dans le bois du parc à grumes plus le stock de la sorte demandée [D-0354 P3]', () => {
    const stock = { vertM3: 300, secM3: 100 };
    expect(Carnet.accepterCeQueLaScieriePeutTenir(2_000, { volumeM3: 500, sorte: 'vert' }, 2_200, stock)).toBe(true);
    expect(Carnet.accepterCeQueLaScieriePeutTenir(2_000, { volumeM3: 600, sorte: 'vert' }, 2_200, stock)).toBe(false);
  });

  it('commande de sec : le stock vert ne compte pas ; le parc à grumes compte si le séchage finit avant la livraison [D-0354 P3, précision]', () => {
    const stock = { vertM3: 300, secM3: 100 };
    expect(Carnet.accepterCeQueLaScieriePeutTenir(2_000, { volumeM3: 300, sorte: 'sec', sechagePossibleAvantLaLivraison: true }, 2_200, stock)).toBe(true);
    expect(Carnet.accepterCeQueLaScieriePeutTenir(2_000, { volumeM3: 400, sorte: 'sec', sechagePossibleAvantLaLivraison: true }, 2_200, stock)).toBe(false);
  });

  it('commande de sec dont le séchage ne finirait pas à temps : seul le stock sec compte [précision]', () => {
    const stock = { vertM3: 300, secM3: 100 };
    expect(Carnet.accepterCeQueLaScieriePeutTenir(0, { volumeM3: 100, sorte: 'sec', sechagePossibleAvantLaLivraison: false }, 2_200, stock)).toBe(true);
    expect(Carnet.accepterCeQueLaScieriePeutTenir(0, { volumeM3: 150, sorte: 'sec', sechagePossibleAvantLaLivraison: false }, 2_200, stock)).toBe(false);
  });

  it('à l’échéance, le client paie ce qui est prêt, pénalité sur le manquant, commande close', () => {
    // 30 m³ commandés, 20 prêts, 200 €/m³, pénalité 10 % : payé 4 000 €, pénalité 10 % × 2 000 € = 200 €
    expect(Carnet.clotureALEcheance(30, 20, 20_000, 0.1)).toEqual({ livreM3: 20, payeCentimes: 400_000, penaliteCentimes: 20_000, close: true });
  });

  it('tout prêt : aucune pénalité', () => {
    expect(Carnet.clotureALEcheance(30, 30, 20_000, 0.1)).toEqual({ livreM3: 30, payeCentimes: 600_000, penaliteCentimes: 0, close: true });
  });
});
