/**
 * Décider de couper (D-0184, I-0061 §8) et produire, importer (I-0061 §9).
 * Taux de récolte sur 5 ans : FAIT (S-0081, S-0083) ; forces des facteurs : PARAMÈTRES calés au banc B3.
 */
import { describe, expect, it } from 'vitest';
import { Coupes, Production } from './branchement';
import { euros } from './fixtures';

describe('probabilité de lancer une coupe [D-0184, I-0061 §8]', () => {
  it('1 − (1 − taux sur 5 ans)^(1/60) : 41 % sur 5 ans donne environ 0,88 % par mois (A1, S-0081)', () => {
    expect(Coupes.probabiliteMensuelleDeBase(0.41)).toBeCloseTo(0.00876, 5);
  });

  it('sur 60 mois, la probabilité de base retrouve le taux sur 5 ans', () => {
    for (const taux of [0.41, 0.7, 0.8]) {
      const p = Coupes.probabiliteMensuelleDeBase(taux);
      expect(1 - (1 - p) ** 60).toBeCloseTo(taux, 10);
    }
  });

  it('le facteur prix vaut 1 quand l\'indice est à sa moyenne longue', () => {
    expect(Coupes.facteurPrix(euros(200), euros(200), 1.5)).toBe(1);
  });

  it('un prix au-dessus de la moyenne pousse à couper, en dessous retient (sens S-0083)', () => {
    expect(Coupes.facteurPrix(euros(220), euros(200), 1)).toBeCloseTo(1.1, 10);
    expect(Coupes.facteurPrix(euros(180), euros(200), 1)).toBeLessThan(1);
  });

  it('la probabilité du mois est la base multipliée par les facteurs', () => {
    expect(Coupes.probabiliteDuMois(0.02, [3, 1.1, 0.5])).toBeCloseTo(0.033, 10);
  });
});

describe('A3, A4 et forêt publique suivent leur plan, décalé selon le prix [D-0184]', () => {
  it('ils reportent d\'un an si l\'indice est sous la moyenne de plus de la tolérance', () => {
    expect(Coupes.decalageDuPlan(0, euros(160), euros(200), 0.15, 3)).toBe(1);
  });

  it('ils avancent d\'un an s\'il est au-dessus de plus de la tolérance', () => {
    expect(Coupes.decalageDuPlan(0, euros(240), euros(200), 0.15, 3)).toBe(-1);
  });

  it('dans la tolérance, le plan ne bouge pas', () => {
    expect(Coupes.decalageDuPlan(1, euros(190), euros(200), 0.15, 3)).toBe(1);
  });

  it('le décalage ne dépasse jamais le maximum', () => {
    expect(Coupes.decalageDuPlan(3, euros(100), euros(200), 0.15, 3)).toBe(3);
    expect(Coupes.decalageDuPlan(-3, euros(300), euros(200), 0.15, 3)).toBe(-3);
  });
});

describe('A1 vend à un professionnel seulement sur sollicitation bien payée [D-0184]', () => {
  it('l\'offre doit dépasser son estimation × (1 + prime)', () => {
    expect(Coupes.a1AccepteLaSollicitation(euros(1_300), euros(1_000), 0.2)).toBe(true);
    expect(Coupes.a1AccepteLaSollicitation(euros(1_100), euros(1_000), 0.2)).toBe(false);
  });
});

describe('scieries : produire, importer [D-0184, I-0061 §9]', () => {
  it('le taux de marche baisse d\'un poste après N semaines de marge négative', () => {
    expect(Production.postesDeLaSemaine(2, 3, 8, euros(-5), 8)).toBe(1);
    expect(Production.postesDeLaSemaine(2, 3, 5, euros(-5), 8)).toBe(2);
  });

  it('il remonte d\'un poste quand la marge redevient positive, sans dépasser le maximum', () => {
    expect(Production.postesDeLaSemaine(1, 3, 0, euros(5), 8)).toBe(2);
    expect(Production.postesDeLaSemaine(3, 3, 0, euros(5), 8)).toBe(3);
  });

  it('la scierie importe quand le bassin coûte plus cher que l\'extérieur rendu (R07-07)', () => {
    expect(Production.importer(euros(130), euros(100), euros(20))).toBe(true);
    expect(Production.importer(euros(110), euros(100), euros(20))).toBe(false);
  });
});
