/**
 * Tolérances du banc B5 (D-0219, CADRAGE §7.5).
 * Le banc ne s'applique qu'au bassin commun généré (G7). Toutes les fourchettes
 * sont des PARAMÈTRES (G8) : on vérifie ici leurs valeurs de départ.
 */
import { describe, expect, it } from 'vitest';
import { Calage } from './branchement';
import type { SurfacesDuBassin } from './contrat';
import { verifierRefus } from './fixtures';

const REPERES = {
  partForet: 0.337,
  proprietes: { domaniale: 0.09, communale: 0.16, privee_psg: 0.18, privee_sans_psg: 0.57 },
  partsDesTypes: { chenes_reguliers: 0.25, peupleraie: 0.03 },
};

describe('Fourchettes des statistiques (G1 à G3)', () => {
  const f = () => Calage.fourchettesB5(REPERES);

  it('part de forêt et parts de propriété à ±3 points (G1)', () => {
    expect(f().part_foret.min).toBeCloseTo(0.307, 9);
    expect(f().part_foret.max).toBeCloseTo(0.367, 9);
    expect(f().propriete_privee_sans_psg.min).toBeCloseTo(0.54, 9);
    expect(f().propriete_domaniale.max).toBeCloseTo(0.12, 9);
  });

  it('desserte : 9 à 16,5 m/ha en plaine, 27 à 44 m/ha en montagne (G2)', () => {
    expect(f().routes_forestieres_m_ha_plaine).toEqual({ min: 9, max: 16.5 });
    expect(f().routes_forestieres_m_ha_montagne).toEqual({ min: 27, max: 44 });
  });

  it('une place de dépôt pour 27 à 55 ha de forêt (G2)', () => {
    expect(f().ha_de_foret_par_place_de_depot).toEqual({ min: 27, max: 55 });
  });

  it('types de peuplement à ±5 points de leur part dans les placettes (G3)', () => {
    expect(f().type_chenes_reguliers.min).toBeCloseTo(0.2, 9);
    expect(f().type_chenes_reguliers.max).toBeCloseTo(0.3, 9);
    expect(f().type_peupleraie.max).toBeCloseTo(0.08, 9);
  });
});

/** Un bassin dont toutes les surfaces sont dans les tolérances. */
function bonnesSurfaces(): SurfacesDuBassin {
  return {
    parcellesCadastralesHa: [0.05, 0.4, 0.8, 1, 1.2, 3, 20],
    unitesHa: [0.5, 2, 3, 5, 60], // médiane 3 < moyenne 14,1
    proprietesParArchetype: { A1: [0.5, 2, 4], A2: [4, 10, 25], A3: [80, 90], A4: [86] },
    parcellesAmenagementPubliquesHa: [20, 23, 26],
  };
}

describe('Contrôles des surfaces (G4, G5)', () => {
  it('un bassin dans les tolérances ne manque aucun contrôle', () => {
    expect(Calage.surfacesHorsTolerance(bonnesSurfaces())).toEqual([]);
  });

  it('une parcelle cadastrale hors de 0,05 à 20 ha est signalée (G4)', () => {
    const s = { ...bonnesSurfaces(), parcellesCadastralesHa: [...bonnesSurfaces().parcellesCadastralesHa, 21] };
    expect(Calage.surfacesHorsTolerance(s)).toContain('parcelles_cadastrales_bornes');
  });

  it('une médiane cadastrale hors de 0,7 à 1,5 ha est signalée (G4)', () => {
    const s = { ...bonnesSurfaces(), parcellesCadastralesHa: [2, 3, 4] };
    expect(Calage.surfacesHorsTolerance(s)).toContain('parcelles_cadastrales_mediane');
  });

  it('une unité hors de 0,5 à 60 ha à la préparation est signalée (G5)', () => {
    const s = { ...bonnesSurfaces(), unitesHa: [0.3, 2, 3, 5, 60] };
    expect(Calage.surfacesHorsTolerance(s)).toContain('unites_bornes');
  });

  it('des unités dont la médiane n’est pas sous la moyenne sont signalées : il faut beaucoup de petites et peu de grandes', () => {
    const s = { ...bonnesSurfaces(), unitesHa: [10, 50, 51, 52] }; // médiane 50,5 > moyenne 40,75
    expect(Calage.surfacesHorsTolerance(s)).toContain('unites_mediane_sous_moyenne');
  });

  it('A1 hors de 0,5 à 4 ha, A2 hors de 4 à 25 ha sont signalés', () => {
    const s = { ...bonnesSurfaces(), proprietesParArchetype: { ...bonnesSurfaces().proprietesParArchetype, A1: [5], A2: [30] } };
    expect(Calage.surfacesHorsTolerance(s)).toEqual(expect.arrayContaining(['A1_bornes', 'A2_bornes']));
  });

  it('la moyenne d’A3 et A4 doit rester à ±30 % de 86 ha (60,2 à 111,8)', () => {
    const trop = { ...bonnesSurfaces(), proprietesParArchetype: { ...bonnesSurfaces().proprietesParArchetype, A3: [120, 130], A4: [115] } };
    expect(Calage.surfacesHorsTolerance(trop)).toContain('A3_A4_moyenne');
  });

  it('la médiane des parcelles d’aménagement publiques doit rester à ±30 % de 23 ha (16,1 à 29,9)', () => {
    const s = { ...bonnesSurfaces(), parcellesAmenagementPubliquesHa: [10, 12, 14] };
    expect(Calage.surfacesHorsTolerance(s)).toContain('amenagement_public_mediane');
  });
});

describe('Échec du banc (G6)', () => {
  it('au bout de `essais_max_b5` graines sans bon bassin, l’échec nomme les statistiques manquées', () => {
    const mesurer = (b: { part: number }) => ({ part_foret: b.part });
    let message = '';
    try {
      Calage.genererCale(() => ({ part: 0.2 }), mesurer, { part_foret: { min: 0.307, max: 0.367 } }, 1, 20);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).not.toMatch(/pas encore construit/);
    expect(message).toMatch(/part_foret/);
  });

  it('l’échec arrive au plus tard après 20 graines', () => {
    let essais = 0;
    verifierRefus(() =>
      Calage.genererCale(
        () => {
          essais++;
          return { part: 0.2 };
        },
        (b) => ({ part_foret: b.part }),
        { part_foret: { min: 0.307, max: 0.367 } },
        1,
        20,
      ),
    );
    expect(essais).toBeLessThanOrEqual(20);
  });
});
