import { describe, expect, it } from 'vitest';
import { memeForme, parametresDuMonde } from './essai';

const entree = (nom: string, valeur: unknown) => ({ nom, valeur, unite: 'u', source: 'sans source', version: 'v' });

describe('monde d\'essai (D-0139)', () => {
  it('un réglage garde la forme de la valeur du fichier', () => {
    expect(memeForme(3, 4.5)).toBe(true);
    expect(memeForme({ a: 1, b: [2, 3] }, { b: [0, 0], a: 9 })).toBe(true);
    for (const [modele, valeur] of [[3, '4'], [3, null], [3, NaN], [[1, 2], [1]], [[1], { 0: 1 }], [{ a: 1 }, { b: 1 }], [{ a: 1 }, { a: 1, b: 2 }], ['x', 1]]) {
      expect(memeForme(modele, valeur)).toBe(false);
    }
  });

  it('le dernier réglage l\'emporte, la valeur du fichier reste visible', () => {
    const reglage = (valeur: number) => ({ nom: 'b', ancienneValeur: 0, valeur, auteur: 'x', instantReelMs: 0, jourDeJeu: 1 });
    expect(parametresDuMonde({ version: 'v', entrees: [entree('b', 1), entree('a', 5)] }, [reglage(2), reglage(3)])).toEqual([
      { nom: 'a', unite: 'u', valeurDuFichier: 5, valeur: 5 },
      { nom: 'b', unite: 'u', valeurDuFichier: 1, valeur: 3 },
    ]);
  });
});
