/** Pannes de ligne (D-0392, R-107). */
import { describe, expect, it } from 'vitest';
import { Transformation } from './branchement';

// Nombres inventés : les vraies fréquences ne sont pas publiques.
const pannes = { grosse_nombre: 4, grosse_duree_jours: 0.5, tres_grosse_nombre: 2, tres_grosse_duree_jours: 1 };

describe('Pannes de ligne [D-0392 P2]', () => {
  it('4 pannes d\'une demi-journée et 2 pannes d\'un jour → 4 jours perdus par an', () => {
    expect(Transformation.joursPerdusParLesPannes(pannes)).toBeCloseTo(4, 9);
  });

  it('les jours sans panne sont relevés : la moyenne annuelle reste le débit de la ligne', () => {
    const relevé = Transformation.debitDesJoursSansPanne(1_000, 200, 4);
    expect(relevé).toBeGreaterThan(1_000);
    expect(relevé * (200 - 4)).toBeCloseTo(1_000 * 200, 6);
  });

  it('sans panne, le débit ne change pas', () => {
    expect(Transformation.debitDesJoursSansPanne(1_000, 200, 0)).toBeCloseTo(1_000, 9);
  });
});

describe('Prévision : part du bois en attente qui part en un mois [D-0392 P3, précision]', () => {
  it('rapport des sommes, pas moyenne des parts : (100 + 300) ÷ (1 000 + 1 000) = 0,2', () => {
    const mois = [
      { enAttenteAuDebutM3: 1_000, partiDansLeMoisM3: 100 },
      { enAttenteAuDebutM3: 1_000, partiDansLeMoisM3: 300 },
    ];
    expect(Transformation.partQuiPartEnUnMois(mois)).toBeCloseTo(0.2, 9);
    const inegaux = [
      { enAttenteAuDebutM3: 100, partiDansLeMoisM3: 100 },
      { enAttenteAuDebutM3: 900, partiDansLeMoisM3: 0 },
    ];
    expect(Transformation.partQuiPartEnUnMois(inegaux)).toBeCloseTo(0.1, 9);
  });

  it('seuls les 6 derniers mois comptent', () => {
    const ancien = { enAttenteAuDebutM3: 1_000, partiDansLeMoisM3: 1_000 };
    const recent = { enAttenteAuDebutM3: 1_000, partiDansLeMoisM3: 250 };
    expect(Transformation.partQuiPartEnUnMois([ancien, ancien, ...Array(6).fill(recent)])).toBeCloseTo(0.25, 9);
  });

  it('partie de moins de 6 mois : les mois disponibles', () => {
    expect(Transformation.partQuiPartEnUnMois([{ enAttenteAuDebutM3: 800, partiDansLeMoisM3: 200 }])).toBeCloseTo(0.25, 9);
  });

  it('premier mois, sans historique : tout le bois en attente compte', () => {
    expect(Transformation.partQuiPartEnUnMois([])).toBe(1);
  });
});
