// Tests du développeur pour la croissance, en plus des tests du registre (tests/foret).
import { describe, expect, it } from 'vitest';
import { couperTaillisARas, eclaircir, mortaliteDeFond, repartitionA, volumeCourbe, volumeSurPied, type EtatParcelleReguliere } from './croissance';
import { depuisM3ParHa, versM3ParHa } from './grandeurs';

function parcelle(volumeParClasse: number[], traitement: 'regulier' | 'taillis' = 'regulier'): EtatParcelleReguliere {
  return { traitement, ageJours: 3650, productionTotale: 5000, volumeParClasse, fertilite: 1 };
}

describe('grandeurs', () => {
  it('aller-retour exact au dix-millième de m³/ha', () => {
    expect(versM3ParHa(depuisM3ParHa(12.3456))).toBe(12.3456);
  });

  it('refuse un volume non fini', () => {
    expect(() => depuisM3ParHa(Number.NaN)).toThrow(RangeError);
  });
});

describe('éclaircie', () => {
  it('sélective : la somme retirée est exacte même quand les parts tombent mal', () => {
    const etat = parcelle([7, 13, 29, 3, 1, 0, 0]);
    const { preleveParClasse } = eclaircir(etat, 17, 'selective');
    expect(preleveParClasse.reduce((a, b) => a + b, 0)).toBe(17);
    preleveParClasse.forEach((retire, classe) => expect(retire).toBeLessThanOrEqual(etat.volumeParClasse[classe]));
  });

  it('refuse de retirer plus que le sur-pied', () => {
    expect(() => eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 21, 'par_le_bas')).toThrow(RangeError);
  });

  it('par le haut est refusé tant que sa règle n\'est pas tranchée', () => {
    expect(() => eclaircir(parcelle([10, 10, 0, 0, 0, 0, 0]), 5, 'par_le_haut')).toThrow(/R-5/);
  });

  it('ne modifie pas l\'état reçu', () => {
    const etat = parcelle([10, 10, 0, 0, 0, 0, 0]);
    eclaircir(etat, 5, 'par_le_bas');
    expect(etat.volumeParClasse).toEqual([10, 10, 0, 0, 0, 0, 0]);
  });
});

describe('mortalité de fond', () => {
  it('refuse un taux hors de 0 à 1', () => {
    expect(() => mortaliteDeFond(parcelle([10, 0, 0, 0, 0, 0, 0]), 1.5)).toThrow(RangeError);
  });

  it('un taux nul ne tue rien', () => {
    expect(mortaliteDeFond(parcelle([10, 5, 0, 0, 0, 0, 0]), 0).mortalite).toBe(0);
  });
});

describe('taillis', () => {
  it('refuse la coupe rase de taillis sur une futaie régulière', () => {
    expect(() => couperTaillisARas(parcelle([10, 0, 0, 0, 0, 0, 0]))).toThrow(/taillis/);
  });

  it('la récolte est tout le sur-pied', () => {
    const etat = parcelle([10, 20, 0, 0, 0, 0, 0], 'taillis');
    expect(couperTaillisARas(etat).recolte).toBe(volumeSurPied(etat));
  });
});

describe('courbes et répartition', () => {
  it('refuse un âge négatif', () => {
    expect(() => volumeCourbe({ A: 100, k: 0.02, c: 1.5 }, -1)).toThrow(RangeError);
  });

  it('une seule tranche s\'applique à tous les âges', () => {
    expect(repartitionA(99, [{ reference: 10, parts: [1, 0] }])).toEqual([1, 0]);
  });

  it('refuse une liste de tranches vide', () => {
    expect(() => repartitionA(10, [])).toThrow();
  });
});
