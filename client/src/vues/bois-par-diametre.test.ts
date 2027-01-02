import { describe, expect, it } from 'vitest';
import { barresDeDiametre, phrasesDesTropGros, type BoisParDiametre } from './bois-par-diametre';

const BOIS: BoisParDiametre = { classes: ['20', '30', '40'], volumesM3: [10, 60, 30], tropGros: [{ scierie: 4, limiteCm: 30, classes: ['40'], volumeM3: 24 }] };

describe('le bois d’une coupe par diamètre (U-0022)', () => {
  it('une barre par classe ; celles au-delà de la limite sont signalées', () => {
    expect(barresDeDiametre(BOIS).map(({ repere, valeur, signalee }) => [repere, valeur, signalee])).toEqual([['20', 10, false], ['30', 60, false], ['40 et +', 30, true]]);
  });

  it('une phrase par scierie dit la limite et le volume', () => {
    expect(phrasesDesTropGros(BOIS).map((t) => t.replace(/\s/g, ' '))).toEqual(['Au-delà de la limite de votre scierie 5, 30 cm au petit bout : 24 m³, dans les arbres de 40 cm et plus.']);
    expect(phrasesDesTropGros({ ...BOIS, tropGros: [] })).toEqual([]);
    expect(phrasesDesTropGros({ ...BOIS, tropGros: [{ ...BOIS.tropGros[0], volumeM3: 0.4 }] })).toEqual([]);
  });
});
