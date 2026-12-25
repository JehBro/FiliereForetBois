/** Cartes à collectionner : rareté, collection, gain (D-0329 P3). */
import { describe, expect, it } from 'vitest';
import { Cartes } from './branchement';

describe('Rareté d’une carte [D-0329 P3]', () => {
  it('commune pour une notion du lexique', () => {
    expect(Cartes.rareteDUneCarte({ notionDuLexique: true, niveaux: ['sensibilisation', 'college'] })).toBe('commune');
  });

  it('rare pour une fiche avec un niveau BTS', () => {
    expect(Cartes.rareteDUneCarte({ notionDuLexique: true, niveaux: ['sensibilisation', 'college', 'bts'] })).toBe('rare');
  });

  it('commune aussi pour toute autre fiche, par exemple de niveau collège seul [précision]', () => {
    expect(Cartes.rareteDUneCarte({ notionDuLexique: false, niveaux: ['college'] })).toBe('commune');
  });

  it('très rare pour une fiche avec un niveau master', () => {
    expect(Cartes.rareteDUneCarte({ notionDuLexique: true, niveaux: ['sensibilisation', 'college', 'bts', 'master'] })).toBe('tres_rare');
  });
});

describe('Une collection par thème [D-0329 P3]', () => {
  it('la carte rejoint la collection du thème de sa fiche', () => {
    expect(Cartes.collectionDUneCarte({ theme: 'sylviculture' })).toBe('sylviculture');
  });
});

describe('Gagner une carte [D-0329 P3]', () => {
  it('en lisant la fiche jusqu’au bout, ou en faisant l’action dont elle parle', () => {
    expect(Cartes.carteGagnee('lecture_jusqu_au_bout', false)).toBe(true);
    expect(Cartes.carteGagnee('action_de_la_fiche', false)).toBe(true);
  });

  it('une seule fois au total par fiche : après la lecture, l’action ne donne rien, et inversement [précision]', () => {
    expect(Cartes.carteGagnee('action_de_la_fiche', true)).toBe(false);
    expect(Cartes.carteGagnee('lecture_jusqu_au_bout', true)).toBe(false);
  });
});
