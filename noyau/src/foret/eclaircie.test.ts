// Tests du développeur pour l'éclaircie, en plus des tests du registre (tests/foret).
import { describe, expect, it } from 'vitest';
import type { EtatParcelleReguliere } from './croissance';
import { eclaircir } from './eclaircie';

const VOLUME_MOYEN_ARBRE = [0.05, 0.2, 0.5, 1, 2, 3, 4];

function parcelle(volumeParClasse: number[]): EtatParcelleReguliere {
  return { traitement: 'regulier', ageJours: 3650, productionTotale: 5_000_000, volumeParClasse, fertilite: 1 };
}

const options = (rapportCible: number) => ({ rapportCible, volumeMoyenArbreM3: VOLUME_MOYEN_ARBRE });

describe('éclaircie [D-0203]', () => {
  it('la somme retirée est exacte même quand les parts tombent mal', () => {
    const etat = parcelle([7, 13, 29, 3, 1, 0, 0]);
    const { preleveParClasse } = eclaircir(etat, 17, 'par_le_bas', options(0.6));
    expect(preleveParClasse.reduce((a, b) => a + b, 0)).toBe(17);
    preleveParClasse.forEach((retire, classe) => expect(retire).toBeLessThanOrEqual(etat.volumeParClasse[classe]));
  });

  it('une cible hors d\'atteinte ne fait pas enlever plus que le volume demandé', () => {
    const etat = parcelle([50_000, 880_000, 200_000, 30_000, 10_000, 10_000, 1_000]);
    for (const [mode, rapport] of [['par_le_bas', 0.01], ['par_le_haut', 50]] as const) {
      const { preleveParClasse, avertissement } = eclaircir(etat, 177_150, mode, options(rapport));
      expect(preleveParClasse.reduce((a, b) => a + b, 0)).toBe(177_150);
      expect(avertissement).toBeTruthy();
    }
  });

  it('retirer tout le sur-pied est possible, au rapport 1', () => {
    const etat = parcelle([100_000, 200_000, 0, 0, 0, 0, 0]);
    const resultat = eclaircir(etat, 300_000, 'par_le_haut', options(1.1));
    expect(resultat.etat.volumeParClasse).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(resultat.rapportObtenu).toBeCloseTo(1, 9);
    expect(resultat.avertissement).toBeTruthy();
  });

  it('une cible plus haute enlève des tiges plus grosses', () => {
    const etat = parcelle([300_000, 400_000, 500_000, 300_000, 100_000, 0, 0]);
    const bas = eclaircir(etat, 400_000, 'par_le_bas', options(0.6)).rapportObtenu;
    const haut = eclaircir(etat, 400_000, 'par_le_haut', options(1.1)).rapportObtenu;
    expect(haut).toBeGreaterThan(bas);
  });

  it('refuse un volume nul, un volume trop grand ou une cible nulle', () => {
    const etat = parcelle([10, 10, 0, 0, 0, 0, 0]);
    expect(() => eclaircir(etat, 0, 'par_le_bas', options(0.6))).toThrow(RangeError);
    expect(() => eclaircir(etat, 21, 'par_le_bas', options(0.6))).toThrow(RangeError);
    expect(() => eclaircir(etat, 5, 'par_le_bas', options(0))).toThrow(RangeError);
  });

  it('refuse une table de volumes moyens incomplète', () => {
    expect(() => eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 5, 'mixte', { rapportCible: 0.8, volumeMoyenArbreM3: [0.05] })).toThrow(RangeError);
  });

  it('ne modifie pas l\'état reçu', () => {
    const etat = parcelle([10, 10, 0, 0, 0, 0, 0]);
    eclaircir(etat, 5, 'par_le_bas', options(0.6));
    expect(etat.volumeParClasse).toEqual([10, 10, 0, 0, 0, 0, 0]);
  });
});
