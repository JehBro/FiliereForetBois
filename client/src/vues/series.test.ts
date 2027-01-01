import { describe, expect, it } from 'vitest';
import { boutonDuDebroussaillement, choixDeCoupe, compositionDeLaSerie, nomDeLaForetLibre, type SerieDuJoueur } from './series';

const espaces = (texte: string) => texte.replace(/\s/g, ' ');

describe('les séries de forêts (D-0384 P2)', () => {
  it('une forêt libre se reconnaît à son numéro, son essence et sa surface', () => {
    expect(espaces(nomDeLaForetLibre({ unite: 7, surfaceHa: 2.34, essencePrincipale: 'epicea' } as never))).toMatch(/^Parcelle 8, épicéa.*, 2,3 ha$/);
  });

  it('dit ses forêts et ce que coûte ou rapporte un ordre', () => {
    expect(compositionDeLaSerie({ unites: [3, 7] } as SerieDuJoueur)).toBe('2 forêts : Parcelle 4, Parcelle 8.');
    expect(espaces(choixDeCoupe({ sorte: 'finale', forets: 1, prixMinimumCentimes: 1_250_000 }))).toMatch(/ : 1 forêt, 12 500 € au minimum$/);
    expect(espaces(boutonDuDebroussaillement({ forets: 2, premierPassageCentimes: 900_000 } as never))).toBe('Débroussailler 2 forêts pour 9 000 €');
  });
});
