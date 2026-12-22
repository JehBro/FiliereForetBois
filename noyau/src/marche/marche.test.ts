// Tests du développeur pour le marché, en plus des tests du registre (tests/marche-argent).
import { describe, expect, it } from 'vitest';
import { depouiller } from './seances';
import { deposerPropositions } from './reservation';
import { ouvrirGreAGre, repondre } from './gre-a-gre';

const tirageNul = { uniforme: () => 0 };

describe('séances', () => {
  it('refuse deux offres du même acheteur sur un lot', () => {
    const offres = [
      { acheteur: 1, lot: 1, montantCentimes: 500 },
      { acheteur: 1, lot: 1, montantCentimes: 600 },
    ];
    expect(() => depouiller([{ id: 1, vendeur: 9, prixRetraitCentimes: 100 }], offres, [], tirageNul)).toThrow();
  });

  it('une offre égale au prix de retrait attend la remontée R-9', () => {
    const offres = [{ acheteur: 1, lot: 1, montantCentimes: 100 }];
    expect(() => depouiller([{ id: 1, vendeur: 9, prixRetraitCentimes: 100 }], offres, [], tirageNul)).toThrow(/R-9/);
  });
});

describe('réservation', () => {
  it('une proposition trop chère est sautée, la suivante peut être retenue', () => {
    const r = deposerPropositions(500, [
      { id: 1, montantCentimes: 300 },
      { id: 2, montantCentimes: 400 },
      { id: 3, montantCentimes: 200 },
    ]);
    expect(r).toEqual({ retenues: [1, 3], reserve: 500 });
  });
});

describe('gré à gré', () => {
  it('refuse un prix nul', () => {
    expect(() => repondre(ouvrirGreAGre(1, 2, 3, 100), { type: 'contre_proposer', prixCentimes: 0 }, 2)).toThrow();
  });
});
