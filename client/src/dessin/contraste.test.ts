// D-0275 : contraste WCAG 2.2 AA vérifié automatiquement sur les couleurs de la charte.

import { describe, expect, it } from 'vitest';
import charte from '../../style/charte.css?raw';
import { contrasteSuffisant } from '../vues/charte';

function couleur(nom: string): string {
  const trouvee = new RegExp(`--${nom}: (#[0-9a-f]{6});`).exec(charte);
  if (trouvee === null) throw new Error(`couleur absente de la charte : ${nom}`);
  return trouvee[1];
}

describe('contrastes de la charte', () => {
  it.each([
    ['encre', 'fond'],
    ['encre', 'surface'],
    ['encre-douce', 'fond'],
    ['encre-douce', 'surface'],
    ['foret', 'fond'],
    ['refus', 'fond'],
    ['sur-foret', 'foret'],
    ['sur-foret', 'foret-sombre'],
  ])('texte %s sur %s', (texte, fond) => {
    expect(contrasteSuffisant(couleur(texte), couleur(fond), false)).toBe(true);
  });

  it.each([
    ['contour', 'fond'],
    ['contour', 'surface'],
    ['refus', 'surface'],
    ['foret', 'surface'],
  ])('composant %s sur %s', (trait, fond) => {
    expect(contrasteSuffisant(couleur(trait), couleur(fond), true)).toBe(true);
  });
});
