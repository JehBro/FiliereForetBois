/** Dépôt = foncier + équipement (D-0333 P1, P2). Paramètres 2026-12-28.3. */
import { describe, expect, it } from 'vitest';
import { Actifs } from './branchement';
import { euros } from './fixtures';

const p = { prixFoncierAgricoleHa: euros(6_400), prixFoncierZoneActiviteM2: euros(15), coutEmpierrementM2: euros(10) };

describe('Coût d’un dépôt [D-0333 P1]', () => {
  it('hors forêt, en zone agricole : 1 ha à 6 400 € + empierrement 10 €/m²', () => {
    expect(Actifs.coutDUnDepot(10_000, 'agricole', p)).toEqual({ foncier: euros(6_400), equipement: euros(100_000) });
  });

  it('en zone d’activité : 15 €/m²', () => {
    expect(Actifs.coutDUnDepot(2_000, 'zone_activite', p)).toEqual({ foncier: euros(30_000), equipement: euros(20_000) });
  });

  it('dans une parcelle du joueur : pas de foncier à acheter', () => {
    expect(Actifs.coutDUnDepot(500, 'parcelle_du_joueur', p)).toEqual({ foncier: 0, equipement: euros(5_000) });
  });
});

describe('Valeur comptable d’un dépôt [D-0333 P1]', () => {
  it('le foncier ne s’amortit pas, l’équipement sur 15 ans', () => {
    expect(Actifs.valeurComptableDUnDepot(euros(30_000), euros(20_000), 0, 15)).toBe(euros(50_000));
    expect(Actifs.valeurComptableDUnDepot(euros(30_000), euros(30_000), 5, 15)).toBe(euros(50_000));
    expect(Actifs.valeurComptableDUnDepot(euros(30_000), euros(20_000), 20, 15)).toBe(euros(30_000));
  });
});

describe('Place de dépôt dans une parcelle [D-0333 P1, P2]', () => {
  it('sa surface sort de la production : 500 m² sur 10 ha → 9,95 ha', () => {
    expect(Actifs.surfaceProductiveApresUnePlace(10, 500)).toBeCloseTo(9.95, 9);
  });

  it('capacité selon le relief : plaine 1 000, colline 700, montagne 400 m³', () => {
    const table = { plaine: 1_000, colline: 700, montagne: 400 };
    expect(Actifs.capaciteDUnePlaceDeDepot('plaine', table)).toBe(1_000);
    expect(Actifs.capaciteDUnePlaceDeDepot('colline', table)).toBe(700);
    expect(Actifs.capaciteDUnePlaceDeDepot('montagne', table)).toBe(400);
  });

  it('capacité = surface × 2 m³/m² : 350 m² → 700 m³ [D-0334 P6]', () => {
    expect(Actifs.capaciteDUnePlaceSelonSaSurface(350, 2)).toBe(700);
  });

  it('on n’agrandit qu’avec une réserve foncière ; en janvier, pas sur un terrain voisin en vente [D-0334 P4]', () => {
    expect(Actifs.agrandissementPossible('propre_parcelle')).toBe(true);
    expect(Actifs.agrandissementPossible('reserve_achetee_au_depart')).toBe(true);
    expect(Actifs.agrandissementPossible('terrain_voisin_en_vente')).toBe(false);
    expect(Actifs.agrandissementPossible(null)).toBe(false);
  });
});
