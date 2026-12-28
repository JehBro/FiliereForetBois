/** Plusieurs scieries du joueur : bois sans destination (D-0341 P1). */
import { describe, expect, it } from 'vitest';
import { Consignes } from './branchement';

const scieries = [
  { id: 1, distanceKm: 20, essences: ['douglas'], diametreMinCm: 15, diametreMaxCm: 45 },
  { id: 2, distanceKm: 50, essences: ['douglas', 'epicea'], diametreMinCm: 30, diametreMaxCm: 80 },
  { id: 3, distanceKm: 35, essences: ['chene'], diametreMinCm: 25, diametreMaxCm: 70 },
];

describe('Bois sans destination [D-0341 P1]', () => {
  it('va à la plus proche qui a l’essence et dont les diamètres le couvrent', () => {
    expect(Consignes.scierieDuBoisSansDestination({ essence: 'douglas', diametreCm: 30 }, scieries)).toBe(1);
  });

  it('un gros bois trop gros pour la plus proche va à celle qui scie jusqu’à 80 cm', () => {
    expect(Consignes.scierieDuBoisSansDestination({ essence: 'douglas', diametreCm: 60 }, scieries)).toBe(2);
  });

  it('une essence non sciée par la plus proche va à celle qui la scie', () => {
    expect(Consignes.scierieDuBoisSansDestination({ essence: 'chene', diametreCm: 40 }, scieries)).toBe(3);
  });

  it('si aucune ne peut le scier, il va à la plus proche', () => {
    expect(Consignes.scierieDuBoisSansDestination({ essence: 'hetre', diametreCm: 40 }, scieries)).toBe(1);
  });
});
