// Tests du développeur : la liste des forêts à vendre (V3, D-0273 point 1).

import { describe, expect, it } from 'vitest';
import { filtrerEtTrier, lignesDesForets, SANS_FILTRE, type ForetAVendre } from './forets-a-vendre';

const foret = (unite: number, type: string, surfaceHa: number, prixDemandeCentimes: number): ForetAVendre => ({
  unite, type, surfaceHa, prixDemandeCentimes, essencePrincipale: 'douglas', classe: { sorte: 'age', min: 0, max: 20 }, exploitabilite: 'facile',
  depuis: { annee: 1, mois: 1, jourDuMois: 1 },
});
const LIGNES = lignesDesForets([foret(1, '4', 2, 1_000_000), foret(2, '1', 10, 3_000_000), foret(3, '4', 5, 5_000_000)], (unite) => unite * 10);
const unites = (filtre: Partial<typeof SANS_FILTRE>, tri: Parameters<typeof filtrerEtTrier>[2] = 'prix') => filtrerEtTrier(LIGNES, { ...SANS_FILTRE, ...filtre }, tri).map((f) => f.unite);

describe('les forêts à vendre', () => {
  it('se trient par prix, prix à l\'hectare, surface ou distance', () => {
    expect([unites({}), unites({}, 'prixHa'), unites({}, 'surface'), unites({}, 'distance')]).toEqual([[1, 2, 3], [2, 1, 3], [2, 3, 1], [1, 2, 3]]);
  });

  it('se filtrent par type, surface, prix, prix à l\'hectare et distance', () => {
    expect([unites({ type: '4' }), unites({ surfaceMinHa: 5 }), unites({ prixMaxCentimes: 3_000_000 }), unites({ prixHaMaxCentimes: 400_000 }), unites({ distanceMaxKm: 15 })])
      .toEqual([[1, 3], [2, 3], [1, 2], [2], [1]]);
  });
});
