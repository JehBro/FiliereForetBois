/** Expertise d'une parcelle (D-0302). Paramètres 2026-12-23.32. */
import { describe, expect, it } from 'vitest';
import { Gestion } from './branchement';

describe('Expertise [D-0302]', () => {
  it('coûte 400 € + 40 €/ha : 10 ha → 800 €', () => {
    expect(Gestion.coutDExpertise(10)).toBe(80_000);
  });

  it('la mise à jour coûte 400 € + 15 €/ha : 10 ha → 550 €', () => {
    expect(Gestion.coutDeMiseAJourDExpertise(10)).toBe(55_000);
  });

  it('elle est rendue 15 jours après la commande', () => {
    expect(Gestion.jourDeRemiseDeLExpertise(100)).toBe(115);
  });

  it('elle donne une projection sans intervention à 5, 10, 15, 20 et 25 ans', () => {
    expect(Gestion.horizonsDeProjection()).toEqual([5, 10, 15, 20, 25]);
  });
});
