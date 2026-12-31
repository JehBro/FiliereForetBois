/** Classes de qualité reprises de l'IGN (D-0373, R-88). */
import { describe, expect, it } from 'vitest';
import { QualiteIGN } from './branchement';

describe('Classes QUALITE de l’IGN [D-0373 P1, P3]', () => {
  it('S+ → Q1, S1 → Q2, S2 → Q3', () => {
    expect(QualiteIGN.classeDuJeu('S+')).toBe('Q1');
    expect(QualiteIGN.classeDuJeu('S1')).toBe('Q2');
    expect(QualiteIGN.classeDuJeu('S2')).toBe('Q3');
  });

  it('BI va au bois d’industrie, plus au bois d’œuvre', () => {
    expect(QualiteIGN.classeDuJeu('BI')).toBe('bois_industrie');
  });

  it('seuls les arbres de 0,705 m de tour et plus sont jugés', () => {
    expect(QualiteIGN.qualiteJugee(0.705)).toBe(true);
    expect(QualiteIGN.qualiteJugee(0.7)).toBe(false);
  });
});
