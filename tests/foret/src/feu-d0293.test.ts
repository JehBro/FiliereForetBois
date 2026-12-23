/** Feu de forêt : saison, combustibilité, chance de base (D-0293 P5). Paramètres 2026-12-23.24. */
import { describe, expect, it } from 'vitest';
import { Aleas } from './branchement';

describe('Feu de forêt [D-0293 P5]', () => {
  it('poids mensuels de janvier à décembre', () => {
    const attendus = [0.2, 0.3, 0.6, 0.6, 0.5, 0.8, 1.5, 1.5, 0.9, 0.4, 0.2, 0.2];
    attendus.forEach((poids, i) => expect(Aleas.poidsMensuelDuFeu(i + 1)).toBe(poids));
  });

  it('combustibilité par type de peuplement', () => {
    expect(Aleas.combustibilite('resineux_plantation')).toBe(1.5);
    expect(Aleas.combustibilite('resineux_montagne')).toBe(0.8);
    expect(Aleas.combustibilite('chenes')).toBe(0.6);
    expect(Aleas.combustibilite('autres_feuillus')).toBe(0.5);
    expect(Aleas.combustibilite('taillis')).toBe(1);
    expect(Aleas.combustibilite('peupleraie')).toBe(0.3);
  });

  it('0,1 % de forêt brûlée par an en Nouvelle-Aquitaine et en Occitanie, 0,02 % ailleurs', () => {
    expect(Aleas.partDeForetBruleeParAn('nouvelle_aquitaine')).toBe(0.001);
    expect(Aleas.partDeForetBruleeParAn('occitanie')).toBe(0.001);
    expect(Aleas.partDeForetBruleeParAn('grand_est')).toBe(0.0002);
  });
});
