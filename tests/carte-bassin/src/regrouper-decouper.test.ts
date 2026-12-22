/**
 * Regrouper et découper des unités de gestion (D-0198 K4).
 *
 * Bassin de départ : celui de `fixtures.ts`, plus une parcelle 5 de 3 ha
 * portant une unité 4 de chêne, au même état que l'unité 1, voisine d'elle.
 */
import { describe, expect, it } from 'vitest';
import type { Bassin, UniteDeGestion } from './contrat';
import { Cadastre } from './branchement';
import { HA, petitBassin, verifierRefus, volumeTotal, type EtatDeTest } from './fixtures';

function avecUnite4(): Bassin<EtatDeTest> {
  const b = petitBassin();
  b.parcelles.push({ id: 5, propriete: 1, surface: 3 * HA });
  b.unites.push({
    id: 4,
    propriete: 1,
    typeDePeuplement: 'futaie_reguliere_chene',
    etatParHectare: { volumeM3Ha: 200, tigesHa: 300 },
    couvertures: [{ parcelle: 5, surface: 3 * HA }],
  });
  b.prochaineUnite = 5;
  return b;
}

const uniteQuiCouvre = (b: Bassin<EtatDeTest>, parcelle: number): UniteDeGestion<EtatDeTest>[] =>
  b.unites.filter((u) => u.couvertures.some((c) => c.parcelle === parcelle));

describe('Regrouper (D-0198 K4)', () => {
  it('deux unités voisines de même type et de même état se fondent en une seule', () => {
    const { bassin } = Cadastre.regrouper(avecUnite4(), [1, 4], [[1, 4]], false);
    expect(bassin.unites).toHaveLength(3);
    const [fondue] = uniteQuiCouvre(bassin, 5);
    expect(uniteQuiCouvre(bassin, 1)).toEqual([fondue]);
    expect(Cadastre.surfaceDeLUnite(fondue)).toBe(9 * HA);
    expect(fondue).toMatchObject({ propriete: 1, typeDePeuplement: 'futaie_reguliere_chene', etatParHectare: { volumeM3Ha: 200, tigesHa: 300 } });
  });

  it('regrouper ne change ni les surfaces ni le volume du bassin', () => {
    const avant = avecUnite4();
    const { bassin } = Cadastre.regrouper(avant, [1, 4], [[1, 4]], false);
    expect(Cadastre.surfaceDeLaPropriete(bassin, 1)).toBe(Cadastre.surfaceDeLaPropriete(avant, 1));
    expect(volumeTotal(bassin)).toBeCloseTo(volumeTotal(avant), 9);
    expect(Cadastre.ecartsDuBassin(bassin)).toEqual([]);
  });

  it('des unités non voisines forment une série, sans être fondues', () => {
    const avant = avecUnite4();
    const { bassin, serie } = Cadastre.regrouper(avant, [2, 4], [[1, 4]], false);
    expect(serie).toEqual({ propriete: 1, unites: [2, 4] });
    expect(bassin.unites).toEqual(avant.unites);
  });

  it('avec un PSG, il faut un avenant ; sans PSG, non', () => {
    expect(Cadastre.regrouper(avecUnite4(), [1, 4], [[1, 4]], true).avenantPsg).toBe(true);
    expect(Cadastre.regrouper(avecUnite4(), [1, 4], [[1, 4]], false).avenantPsg).toBe(false);
  });

  it('refuse de regrouper des unités de deux propriétés', () => {
    verifierRefus(() => Cadastre.regrouper(avecUnite4(), [3, 4], [[3, 4]], false));
  });
});

describe('Découper (D-0198 K4)', () => {
  it('les couvertures détachées forment une nouvelle unité de même type et de même état à l’hectare', () => {
    const { bassin, nouvelleUnite } = Cadastre.decouper(petitBassin(), 1, [{ parcelle: 2, surface: 3 * HA }], false);
    expect(nouvelleUnite).toBe(4);
    const nouvelle = bassin.unites.find((u) => u.id === 4)!;
    expect(nouvelle).toMatchObject({ propriete: 1, typeDePeuplement: 'futaie_reguliere_chene', etatParHectare: { volumeM3Ha: 200, tigesHa: 300 } });
    expect(Cadastre.surfaceDeLUnite(nouvelle)).toBe(3 * HA);
    expect(Cadastre.surfaceDeLUnite(bassin.unites.find((u) => u.id === 1)!)).toBe(3 * HA);
  });

  it('on peut détacher une partie seulement d’une couverture', () => {
    const avant = petitBassin();
    const { bassin } = Cadastre.decouper(avant, 1, [{ parcelle: 2, surface: 1 * HA }], false);
    expect(uniteQuiCouvre(bassin, 2).map((u) => Cadastre.surfaceDeLUnite(u)).sort()).toEqual([1 * HA, 5 * HA]);
    expect(volumeTotal(bassin)).toBeCloseTo(volumeTotal(avant), 9);
    expect(Cadastre.ecartsDuBassin(bassin)).toEqual([]);
  });

  it('avec un PSG, il faut un avenant', () => {
    expect(Cadastre.decouper(petitBassin(), 1, [{ parcelle: 2, surface: 3 * HA }], true).avenantPsg).toBe(true);
  });

  it('refuse de détacher plus que ce que l’unité couvre sur la parcelle', () => {
    verifierRefus(() => Cadastre.decouper(petitBassin(), 1, [{ parcelle: 2, surface: 4 * HA }], false));
  });

  it('refuse de détacher une parcelle que l’unité ne couvre pas', () => {
    verifierRefus(() => Cadastre.decouper(petitBassin(), 1, [{ parcelle: 4, surface: 1 * HA }], false));
  });
});
