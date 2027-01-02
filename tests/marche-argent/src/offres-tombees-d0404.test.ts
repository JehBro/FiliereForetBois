/** Offres tombées faute de place ou d'argent (D-0404 P1). */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';

describe('Le vendeur ne baisse pas son prix après une offre tombée [D-0404 P1]', () => {
  it('une offre suffisante tombée faute de place ou d\'argent : la séance ne compte pas sans acheteur', () => {
    expect(Marche.seanceSansAcheteur([{ atteintLePrix: true, tombeeFauteDePlaceOuDArgent: true }])).toBe(false);
  });

  it('seulement des offres sous le prix : séance sans acheteur, le prix baisse', () => {
    expect(Marche.seanceSansAcheteur([{ atteintLePrix: false, tombeeFauteDePlaceOuDArgent: false }])).toBe(true);
    expect(Marche.seanceSansAcheteur([])).toBe(true);
  });
});
