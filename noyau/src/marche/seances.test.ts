// Tests du développeur : ce que chacun peut dépenser et recevoir à une séance (D-0207 M5, D-0401 P1).

import { describe, expect, it } from 'vitest';
import { depouiller, type OffreSousPli } from './seances';

const LOTS = [1, 2].map((id) => ({ id, vendeur: 100, prixRetraitCentimes: 1000, volumeM3: 400 }));
const surLesDeux = (offre: Omit<OffreSousPli, 'lot'>): OffreSousPli[] => LOTS.map(({ id: lot }) => ({ lot, ...offre }));
const gagnants = (offres: OffreSousPli[], plafonds: Parameters<typeof depouiller>[2]) =>
  depouiller(LOTS, offres, plafonds, { uniforme: () => 0 }).attributions.map((a) => a.acheteur);

describe('le plafond d\'un acheteur', () => {
  it('compte ce que l\'achat coûtera en tout, pas seulement l\'offre', () => {
    const offres = surLesDeux({ acheteur: 1, montantCentimes: 5000, engageCentimes: 8000 });
    expect(gagnants(offres, [{ acheteur: 1, montantCentimes: 15_999 }])).toEqual([1]);
    expect(gagnants(offres, [{ acheteur: 1, montantCentimes: 16_000 }])).toEqual([1, 1]);
  });

  it('deux scieries d\'un même acheteur ont chacune leur parc, et une seule caisse', () => {
    const offres: OffreSousPli[] = [{ acheteur: 1, lot: 1, montantCentimes: 5000, pour: 7 }, { acheteur: 1, lot: 2, montantCentimes: 5000, pour: 8 }];
    const plafonds = (montantCentimes: number) => [7, 8].map((pour) => ({ acheteur: 1, pour, montantCentimes, placeLibreM3: 400 }));
    expect(gagnants(offres, plafonds(10_000))).toEqual([1, 1]);
    expect(gagnants(offres, plafonds(9_999))).toEqual([1]);
    expect(gagnants(offres.map((o) => ({ ...o, pour: 7 })), plafonds(10_000))).toEqual([1]);
  });

  it('une place comptée en conteneurs ne se mélange pas aux m³ du lot', () => {
    expect(gagnants(surLesDeux({ acheteur: 1, montantCentimes: 5000, place: 3 }), [{ acheteur: 1, montantCentimes: 1_000_000, placeLibreM3: 5 }])).toEqual([1]);
  });
});
