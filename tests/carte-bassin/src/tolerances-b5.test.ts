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
    expect(f().propriete_communale.min).toBeCloseTo(0.13, 9);
    expect(f().propriete_domaniale.max).toBeCloseTo(0.12, 9);
  });

  it('la forêt soumise à PSG est mesurée, pas imposée : aucune fourchette sur le partage avec ou sans PSG (D-0279 point 5)', () => {
    expect(f()).not.toHaveProperty('propriete_privee_psg');
    expect(f()).not.toHaveProperty('propriete_privee_sans_psg');
  });

  it('routes forestières, fourchette élargie de 10 % : plaine 9 à 16,5 m/ha, colline 13,5 à 22, montagne 18 à 27,5 (G2, D-0283 corrige C5)', () => {
    expect(f().routes_forestieres_m_ha_plaine.min).toBeCloseTo(9, 9);
    expect(f().routes_forestieres_m_ha_plaine.max).toBeCloseTo(16.5, 9);
    expect(f().routes_forestieres_m_ha_colline.min).toBeCloseTo(13.5, 9);
    expect(f().routes_forestieres_m_ha_colline.max).toBeCloseTo(22, 9);
    expect(f().routes_forestieres_m_ha_montagne.min).toBeCloseTo(18, 9);
    expect(f().routes_forestieres_m_ha_montagne.max).toBeCloseTo(27.5, 9);
  });

  it('une place de dépôt pour 27 à 55 ha de forêt (G2)', () => {
    expect(f().ha_de_foret_par_place_de_depot).toEqual({ min: 27, max: 55 });
  });

  it('types de peuplement à ±5 points de leur part dans les placettes (G3)', () => {
    expect(f().type_chenes_reguliers.min).toBeCloseTo(0.2, 9);
    expect(f().type_chenes_reguliers.max).toBeCloseTo(0.3, 9);
    expect(f().type_peupleraie.max).toBeCloseTo(0.08, 9);
  });

  it('plus de cible de 91 % de propriétaires sous 4 ha : la valeur vient des archétypes (D-0279 point 5, amende D-0240 B8)', () => {
    expect(f()).not.toHaveProperty('proprietaires_prives_sous_4ha');
  });
});

/** 100 parcelles générées, de 0,2 à 20 ha. */
const CADASTRE_GENERE = Array.from({ length: 100 }, (_, i) => 0.2 * 1.047 ** i);
/** Le cadastre réel a les mêmes déciles que le cadastre généré, sauf mention contraire (D-0240 B8). */
const reel = (modifier: (deciles: number[]) => number[] = (d) => d) => ({ decilesHa: modifier(Calage.deciles(CADASTRE_GENERE)) });

/** Un bassin dont toutes les surfaces sont dans les tolérances. */
function bonnesSurfaces(): SurfacesDuBassin {
  return {
    parcellesCadastralesHa: CADASTRE_GENERE,
    unitesHa: [0.5, 2, 3, 5, 60], // médiane 3 < moyenne 14,1
    proprietesParArchetype: { A1: [0.5, 2, 4], A2: [4, 10, 25], A3: [80, 90], A4: [86] },
    parcellesAmenagementPubliquesHa: [20, 23, 26],
  };
}

describe('Contrôles des surfaces (G4, G5)', () => {
  it('un bassin dans les tolérances ne manque aucun contrôle', () => {
    expect(Calage.surfacesHorsTolerance(bonnesSurfaces(), reel())).toEqual([]);
  });

  it('neuf déciles par liste de surfaces, croissants', () => {
    const d = Calage.deciles(CADASTRE_GENERE);
    expect(d.length).toBe(9);
    for (let i = 1; i < 9; i++) expect(d[i]).toBeGreaterThan(d[i - 1]);
  });

  it('pas de borne fixe : une parcelle de 25 ha passe si les déciles restent calés (D-0229 C2, D-0240 B8)', () => {
    const s = { ...bonnesSurfaces(), parcellesCadastralesHa: CADASTRE_GENERE };
    expect(Calage.surfacesHorsTolerance(s, reel())).toEqual([]);
  });

  it('un décile réel 15 % au-dessus du généré reste dans la tolérance de 20 %', () => {
    expect(Calage.surfacesHorsTolerance(bonnesSurfaces(), reel((d) => d.map((x, i) => (i === 8 ? x * 1.15 : x))))).toEqual([]);
  });

  it('un seul décile hors de ±20 % suffit à signaler le cadastre, même si la médiane est bonne (D-0240 B8)', () => {
    expect(Calage.surfacesHorsTolerance(bonnesSurfaces(), reel((d) => d.map((x, i) => (i === 8 ? x * 1.5 : x))))).toContain('parcelles_cadastrales_deciles');
    expect(Calage.surfacesHorsTolerance(bonnesSurfaces(), reel((d) => d.map((x, i) => (i === 0 ? x * 0.7 : x))))).toContain('parcelles_cadastrales_deciles');
  });

  it('il n’y a plus de contrôle de médiane fixe (D-0240 B8 remplace D-0219 G4)', () => {
    const s = { ...bonnesSurfaces(), parcellesCadastralesHa: CADASTRE_GENERE.map((x) => x * 3) };
    const manques = Calage.surfacesHorsTolerance(s, reel());
    expect(manques).toContain('parcelles_cadastrales_deciles');
    expect(manques).not.toContain('parcelles_cadastrales_mediane');
  });

  it('une unité hors de 0,5 à 60 ha à la préparation est signalée (G5)', () => {
    const s = { ...bonnesSurfaces(), unitesHa: [0.3, 2, 3, 5, 60] };
    expect(Calage.surfacesHorsTolerance(s, reel())).toContain('unites_bornes');
  });

  it('des unités dont la médiane n’est pas sous la moyenne sont signalées : il faut beaucoup de petites et peu de grandes', () => {
    const s = { ...bonnesSurfaces(), unitesHa: [10, 50, 51, 52] }; // médiane 50,5 > moyenne 40,75
    expect(Calage.surfacesHorsTolerance(s, reel())).toContain('unites_mediane_sous_moyenne');
  });

  it('A1 hors de 0,5 à 4 ha, A2 hors de 4 à 25 ha sont signalés', () => {
    const s = { ...bonnesSurfaces(), proprietesParArchetype: { ...bonnesSurfaces().proprietesParArchetype, A1: [5], A2: [30] } };
    expect(Calage.surfacesHorsTolerance(s, reel())).toEqual(expect.arrayContaining(['A1_bornes', 'A2_bornes']));
  });

  it('la moyenne d’A3 et A4 doit rester à ±30 % de 86 ha (60,2 à 111,8)', () => {
    const trop = { ...bonnesSurfaces(), proprietesParArchetype: { ...bonnesSurfaces().proprietesParArchetype, A3: [120, 130], A4: [115] } };
    expect(Calage.surfacesHorsTolerance(trop, reel())).toContain('A3_A4_moyenne');
  });

  it('la médiane des parcelles d’aménagement publiques doit rester à ±30 % de 23 ha (16,1 à 29,9)', () => {
    const s = { ...bonnesSurfaces(), parcellesAmenagementPubliquesHa: [10, 12, 14] };
    expect(Calage.surfacesHorsTolerance(s, reel())).toContain('amenagement_public_mediane');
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

describe('Bassins par région [D-0278, D-0279, D-0280]', () => {
  it('six régions jouables', () => {
    expect([...Calage.regionsJouables()].sort()).toEqual(
      ['auvergne_rhone_alpes', 'bourgogne_franche_comte', 'centre_val_de_loire', 'grand_est', 'nouvelle_aquitaine', 'occitanie'],
    );
  });

  it('scieries bots : 160 entreprises en Bourgogne-Franche-Comté × 100 000 / 1 746 000 ha ≈ 9', () => {
    expect(Calage.scieriesBotsDuBassin(160, 1_746_000, 100_000)).toBe(9);
  });

  it('surfaces de propriété tirées dans la fourchette, selon une loi décroissante', () => {
    const tirages = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999].map((u) => Calage.tirerSurfaceDePropriete(4, 25, u));
    for (const x of tirages) {
      expect(x).toBeGreaterThanOrEqual(4);
      expect(x).toBeLessThanOrEqual(25);
    }
    for (let i = 1; i < tirages.length; i++) expect(tirages[i]).toBeGreaterThanOrEqual(tirages[i - 1]!);
    // beaucoup de très petites : la médiane est sous le milieu de la fourchette
    expect(Calage.tirerSurfaceDePropriete(4, 25, 0.5)).toBeLessThan(14.5);
  });
});
