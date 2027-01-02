// Tests du développeur : la qualité que gagne le bois après une éclaircie (D-0202 E6, D-0249).

import { describe, expect, it } from 'vitest';
import { apresUneEclaircie, avecLeGain, gainsReunis } from './gain-de-qualite';

const QUALITES = { Q1: 0.1, Q2: 0.4, Q3: 0.5, rebut: 0 };
const somme = (parts: number[]) => parts.reduce((s, x) => s + x, 0);

describe('ce que gagne le bois qui reste', () => {
  it('une part du volume monte d\'une classe', () => {
    const gagnees = apresUneEclaircie(undefined, 0.1);
    expect(gagnees).toEqual([0.9, 0.1]);
    const apres = avecLeGain(QUALITES, gagnees);
    expect(apres.Q1).toBeCloseTo(0.14, 10);
    expect(apres.Q2).toBeCloseTo(0.41, 10);
    expect(apres.Q3).toBeCloseTo(0.45, 10);
  });

  it('les éclaircies se cumulent sans dépasser la meilleure classe ni créer de bois', () => {
    let gagnees = [1];
    for (let i = 0; i < 200; i++) gagnees = apresUneEclaircie(gagnees, 0.15);
    expect(gagnees).toHaveLength(4);
    expect(somme(gagnees)).toBeCloseTo(1, 10);
    const apres = avecLeGain(QUALITES, gagnees);
    expect(apres.Q1).toBeCloseTo(1, 6);
    expect(somme(Object.values(apres))).toBeCloseTo(1, 10);
  });

  it('sans éclaircie, rien ne change ; deux forêts réunies font la moyenne', () => {
    expect(avecLeGain(QUALITES, undefined)).toBe(QUALITES);
    const moitie = (a: number, b: number) => (a + b) / 2;
    expect(gainsReunis(undefined, undefined, moitie)).toBeUndefined();
    expect(gainsReunis([0.8, 0.2], undefined, moitie)).toEqual([0.9, 0.1]);
  });
});
