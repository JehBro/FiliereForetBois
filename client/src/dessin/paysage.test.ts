import { describe, expect, it } from 'vitest';
import { paysage } from './paysage';

const relief = { plaine: 0.5, colline: 0.3, montagne: 0.2 };
const nombreDArbres = (svg: string) => svg.split('paysage-arbres')[1].match(/<(path|ellipse)/g)?.length ?? 0;

describe('paysage d\'une région', () => {
  it('la part d\'arbres suit la part boisée', () => {
    // 320 unités de large, un emplacement toutes les 4 : 80 emplacements.
    expect(nombreDArbres(paysage(relief, 0.25, 320))).toBe(20);
    expect(nombreDArbres(paysage(relief, 0.5, 320))).toBe(40);
  });

  it('le même paysage à chaque affichage, sans valeur invalide', () => {
    expect(paysage(relief, 0.4, 320)).toBe(paysage(relief, 0.4, 320));
    expect(paysage({ plaine: 1, colline: 0, montagne: 0 }, 0.4, 320)).not.toContain('NaN');
  });
});
