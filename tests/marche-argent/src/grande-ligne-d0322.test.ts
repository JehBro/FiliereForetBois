/** Valeur de rendement après trois ans, grande ligne du joueur (D-0322). Paramètres 2026-12-24.51. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie } from './branchement';
import { euros } from './fixtures';

describe('Valeur de rendement après trois années réelles [D-0322 P4]', () => {
  it('avec deux années réelles seulement, la valeur comptable', () => {
    expect(Actifs.prixDemandePourUneScierie(euros(300_000), [euros(100_000), euros(120_000)], 2, 5, 3, 0.5)).toBe(euros(300_000));
  });
});

describe('Grande ligne du joueur [D-0322 P7]', () => {
  it('terrain acheté à part : 10 % du prix neuf', () => {
    expect(Economie.prixDuTerrainDUneGrandeLigne(euros(10_000_000), 0.1)).toBe(euros(1_000_000));
  });

  it('travaux payés 30 % à la commande, 40 % à mi-parcours, 30 % à la mise en service, sur 18 mois', () => {
    expect(Economie.paiementsDesTravauxDUneGrandeLigne(euros(10_000_000), [0.3, 0.4, 0.3], 18)).toEqual([
      { mois: 0, montant: euros(3_000_000) },
      { mois: 9, montant: euros(4_000_000) },
      { mois: 18, montant: euros(3_000_000) },
    ]);
  });

  it('le joueur peut posséder plusieurs scieries', () => {
    expect(Economie.joueurPeutAcheterUneAutreScierie(1)).toBe(true);
    expect(Economie.joueurPeutAcheterUneAutreScierie(3)).toBe(true);
  });
});
