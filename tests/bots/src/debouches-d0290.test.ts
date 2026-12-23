/** Acheteurs d'industrie et d'énergie, prix extérieur (D-0290 P1, P2). Paramètres 2026-12-23.20. */
import { describe, expect, it } from 'vitest';
import { DebouchesExterieurs } from './branchement';

describe('Acheteurs d’industrie et d’énergie [D-0290 P1]', () => {
  it('capacité : un tiers de la part non sciable de la récolte de référence, plus 10 %', () => {
    expect(DebouchesExterieurs.capaciteAcheteurIndustrie(300_000, 0.1)).toBeCloseTo(110_000, 6);
  });

  it('énergie : × 1,3 d’octobre à mars, × 0,7 d’avril à septembre', () => {
    for (const m of [10, 11, 12, 1, 2, 3]) expect(DebouchesExterieurs.facteurSaisonEnergie(m)).toBe(1.3);
    for (const m of [4, 5, 6, 7, 8, 9]) expect(DebouchesExterieurs.facteurSaisonEnergie(m)).toBe(0.7);
  });
});

describe('Prix extérieur et négociant [D-0290 P2]', () => {
  it('prix extérieur = prix de référence, chêne × 1,25', () => {
    expect(DebouchesExterieurs.prixExterieur(10_000, 'epicea')).toBe(10_000);
    expect(DebouchesExterieurs.prixExterieur(10_000, 'chene')).toBe(12_500);
  });

  it('le négociant achète quand le prix local tombe sous le prix extérieur moins le transport', () => {
    expect(DebouchesExterieurs.negociantAchete(9_000, 12_500, 3_000)).toBe(true);
    expect(DebouchesExterieurs.negociantAchete(10_000, 12_500, 3_000)).toBe(false);
  });
});
