/**
 * Calage du générateur, banc B5 (D-0190, D-0197) : statistiques mesurées en proportion et à l'hectare
 * (D-0187), comparées aux cibles ; un bassin hors tolérance est rejeté et régénéré avec une autre graine.
 * Les fourchettes de tolérance sont des PARAMÈTRES : les tests passent les leurs.
 */
import { describe, expect, it } from 'vitest';
import type { Fourchette, Statistiques, Troncon, Zone } from './contrat';
import { Calage } from './branchement';
import { troncon, verifierRefus } from './fixtures';

/**
 * Territoire de 10 000 ha : 3 370 ha de forêt (33,7 %, C1), dont 2 000 ha en plaine et 1 370 ha en
 * montagne ; propriété 9 / 16 / 18 / 57 % (C3).
 */
const ZONES: Zone[] = [
  { sorte: 'foret', surfaceHa: 303.3, relief: 'plaine', statut: 'domaniale' },
  { sorte: 'foret', surfaceHa: 539.2, relief: 'plaine', statut: 'communale' },
  { sorte: 'foret', surfaceHa: 606.6, relief: 'plaine', statut: 'privee_psg' },
  { sorte: 'foret', surfaceHa: 550.9, relief: 'plaine', statut: 'privee_sans_psg' },
  { sorte: 'foret', surfaceHa: 1_370, relief: 'montagne', statut: 'privee_sans_psg' },
  { sorte: 'agricole', surfaceHa: 4_850, relief: 'plaine' },
  { sorte: 'urbain', surfaceHa: 1_000, relief: 'plaine' },
  { sorte: 'activite', surfaceHa: 300, relief: 'plaine' },
  { sorte: 'eau', surfaceHa: 480, relief: 'plaine' },
];

/** En plaine : 24 km de routes forestières (12 m/ha) et 20 km de pistes (10 m/ha) sur 2 000 ha. */
const DESSERTE: Troncon[] = [
  troncon('rf1', 'a', 'b', 14, 'route_forestiere'),
  troncon('rf2', 'b', 'c', 10, 'route_forestiere'),
  troncon('pi1', 'c', 'd', 20, 'piste'),
  troncon('rf3', 'm', 'n', 48, 'route_forestiere', { relief: 'montagne' }), // 35 m/ha sur 1 370 ha
  troncon('rp1', 'a', 'z', 30, 'route_publique'), // ne compte pas dans la desserte forestière
];

describe('mesurer un bassin [D-0197, D-0187]', () => {
  const s = () => Calage.mesurer(ZONES, DESSERTE, 84); // 3 370 / 84 ≈ 40 ha par place de dépôt

  it('part de la forêt dans le territoire (C1)', () => {
    expect(s().part_foret).toBeCloseTo(0.337, 9);
  });

  it('parts de propriété de la surface forestière (C3)', () => {
    expect(s().propriete_domaniale).toBeCloseTo(0.09, 9);
    expect(s().propriete_communale).toBeCloseTo(0.16, 9);
    expect(s().propriete_privee_psg).toBeCloseTo(0.18, 9);
    expect(s().propriete_privee_sans_psg).toBeCloseTo(0.57, 9);
  });

  it('desserte par hectare de forêt et par relief, routes publiques exclues (C5)', () => {
    expect(s().routes_forestieres_m_ha_plaine).toBeCloseTo(12, 9);
    expect(s().pistes_m_ha_plaine).toBeCloseTo(10, 9);
    expect(s().routes_forestieres_m_ha_montagne).toBeCloseTo(48_000 / 1_370, 9);
  });

  it('surface de forêt par place de dépôt (C5)', () => {
    expect(s().ha_de_foret_par_place_de_depot).toBeCloseTo(3_370 / 84, 9);
  });
});

const CIBLES: Record<string, Fourchette> = {
  part_foret: { min: 0.327, max: 0.347 },
  propriete_domaniale: { min: 0.08, max: 0.1 },
  routes_forestieres_m_ha_plaine: { min: 10, max: 15 },
  ha_de_foret_par_place_de_depot: { min: 30, max: 50 },
};

describe('cibles et tolérances [D-0197]', () => {
  it('dans les fourchettes, rien n\'est hors tolérance', () => {
    const s: Statistiques = { part_foret: 0.34, propriete_domaniale: 0.09, routes_forestieres_m_ha_plaine: 12, ha_de_foret_par_place_de_depot: 40 };
    expect(Calage.horsTolerance(s, CIBLES)).toEqual([]);
  });

  it('une statistique hors de sa fourchette est signalée par son nom', () => {
    const s: Statistiques = { part_foret: 0.25, propriete_domaniale: 0.09, routes_forestieres_m_ha_plaine: 18, ha_de_foret_par_place_de_depot: 40 };
    expect(Calage.horsTolerance(s, CIBLES).sort()).toEqual(['part_foret', 'routes_forestieres_m_ha_plaine']);
  });

  it('une statistique qui manque compte comme hors tolérance', () => {
    const s: Statistiques = { part_foret: 0.34, propriete_domaniale: 0.09, routes_forestieres_m_ha_plaine: 12 };
    expect(Calage.horsTolerance(s, CIBLES)).toEqual(['ha_de_foret_par_place_de_depot']);
  });
});

describe('banc B5 : rejet et nouvelle graine [D-0197 C9]', () => {
  /** Faux générateur : la part de forêt dépend de la graine ; seules les graines multiples de 5 tombent juste. */
  const generer = (graine: number) => ({ graine, part: graine % 5 === 0 ? 0.337 : 0.2 });
  const mesurer = (b: { part: number }): Statistiques => ({ part_foret: b.part });
  const cibles = { part_foret: { min: 0.327, max: 0.347 } };

  it('un bassin hors tolérance est rejeté, et on régénère jusqu\'à en obtenir un bon', () => {
    const r = Calage.genererCale(generer, mesurer, cibles, 1, 100);
    expect(r.bassin.part).toBe(0.337);
    expect(r.graine % 5).toBe(0);
  });

  it('chaque nouvel essai prend une autre graine', () => {
    const r = Calage.genererCale(generer, mesurer, cibles, 1, 100);
    expect(new Set(r.graines).size).toBe(r.graines.length);
    expect(r.graines.at(-1)).toBe(r.graine);
  });

  it('un bon bassin du premier coup est gardé tel quel', () => {
    const r = Calage.genererCale(generer, mesurer, cibles, 10, 100);
    expect(r.graines).toEqual([10]);
  });

  it('même graine de départ, même bassin retenu [D-0136, D-0137]', () => {
    const a = Calage.genererCale(generer, mesurer, cibles, 3, 100);
    const b = Calage.genererCale(generer, mesurer, cibles, 3, 100);
    expect(a.graine).toBe(b.graine);
  });

  it('sans bon bassin au bout du nombre d\'essais permis, le banc échoue au lieu de garder un mauvais bassin', () => {
    verifierRefus(() => Calage.genererCale(() => ({ part: 0.2 }), mesurer, cibles, 1, 20));
  });
});
