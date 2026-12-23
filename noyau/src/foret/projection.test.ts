import { describe, expect, it } from 'vitest';
import type { Parametres } from '../parametres';
import { creerProjection, type VuePourProjection } from './projection';

// Valeurs d'essai, pas celles du jeu.
const PARAMETRES: Parametres = {
  version: 'essai',
  valeurs: {
    courbe_sur_pied: { '1 Chênes réguliers': { A: 270, k: 0.021, c: 1.7 }, '7 Peupleraie': { A: 284, k: 0.08, c: 2.9 } },
    courbe_production_totale: { '1 Chênes réguliers': { A: 1097, k: 0.004, c: 1.2 } },
    facteur_densite_max: { '1 Chênes réguliers': 1.37, '7 Peupleraie': 1.66 },
    seuil_sous_densite: 0.5,
    densite_optimale: 0.7,
    gain_densite_optimale: 1.16,
    taux_mortalite_fond: { '1 Chênes réguliers': 0, '3 Feuillus irréguliers': 0, '7 Peupleraie': 0 },
    exposant_fertilite: { '1 Chênes réguliers': 1, '3 Feuillus irréguliers': 1 },
    exposant_fertilite_peupleraie: 1,
    repartition_diametres: { '1 Chênes réguliers': { 'âge 0+': { '10': 1 } }, '3 Feuillus irréguliers': { 'capital 0+': { '10': 1 } } },
    taux_accroissement_annuel: { feuillus: { '0-49': 0.07, '50-99': 0.04, '100-plus': 0.03 } },
  },
};
const { projeter } = creerProjection(PARAMETRES);
const vue = (): VuePourProjection => ({
  parcelles: [
    { id: 'chenes', type: '1', age: 60, volumeM3ParHa: 150 },
    { id: 'irregulier', type: '3', volumeM3ParHa: 200 },
    { id: 'peupliers', type: '7', age: 10, volumeM3ParHa: 80 },
  ],
});

describe('projection du volume (D-0265)', () => {
  it('donne le volume de départ, puis un volume par année', () => {
    const serie = projeter(vue(), 'chenes', 30, { eclaircie: 'aucune' });
    expect(serie).toHaveLength(31);
    expect(serie[0]).toBeCloseTo(150, 6);
    expect(serie[30]).toBeGreaterThan(serie[10]);
  });

  it('une éclaircie baisse le volume de départ et change la suite', () => {
    const sans = projeter(vue(), 'chenes', 10, { eclaircie: 'aucune' });
    const avec = projeter(vue(), 'chenes', 10, { eclaircie: { preleveM3ParHa: 40 } });
    expect(avec[0]).toBeCloseTo(110, 6);
    expect(avec[10]).toBeLessThan(sans[10]);
  });

  it('en irrégulier, le capital croît de son taux', () => {
    const serie = projeter(vue(), 'irregulier', 1, { eclaircie: 'aucune' });
    // Douze mois composés à 3 % par an : un peu plus de 206.
    expect(serie[1]).toBeGreaterThan(206);
    expect(serie[1]).toBeLessThan(206.2);
  });

  it('ne modifie pas la vue', () => {
    const v = vue();
    projeter(v, 'chenes', 5, { eclaircie: { preleveM3ParHa: 40 } });
    expect(v).toEqual(vue());
  });

  it('refuse un type sans courbe de production, une unité absente, un prélèvement trop fort', () => {
    expect(() => projeter(vue(), 'peupliers', 5, { eclaircie: 'aucune' })).toThrow(/courbe_production_totale/);
    expect(() => projeter(vue(), 'inconnue', 5, { eclaircie: 'aucune' })).toThrow(/absente/);
    expect(() => projeter(vue(), 'chenes', 5, { eclaircie: { preleveM3ParHa: 151 } })).toThrow(/prélèvement/);
  });
});
