/** Feu de forêt : saison, combustibilité, chance de base (D-0293 P5, D-0295 P4). Paramètres 2026-12-23.26. */
import { describe, expect, it } from 'vitest';
import { Aleas } from './branchement';

describe('Feu de forêt [D-0293 P5]', () => {
  const nu = { sousBoisDeLande: false, debroussaillee: false, anneesDepuisEclaircie: null };

  it('poids mensuels de janvier à décembre', () => {
    const attendus = [0.2, 0.3, 0.6, 0.6, 0.5, 0.8, 1.5, 1.5, 0.9, 0.4, 0.2, 0.2];
    attendus.forEach((poids, i) => expect(Aleas.poidsMensuelDuFeu(i + 1)).toBe(poids));
  });

  it('combustibilité par type de peuplement', () => {
    expect(Aleas.combustibilite('resineux_plantation', nu)).toBe(1.5);
    expect(Aleas.combustibilite('resineux_montagne', nu)).toBe(0.8);
    expect(Aleas.combustibilite('chenes', nu)).toBe(0.6);
    expect(Aleas.combustibilite('autres_feuillus', nu)).toBe(0.5);
    expect(Aleas.combustibilite('taillis', nu)).toBe(1);
    expect(Aleas.combustibilite('peupleraie', nu)).toBe(0.3);
  });

  it('une seule échelle : celle du type, × facteurs de sous-bois (D-0295 P4)', () => {
    expect(Aleas.combustibilite('resineux_plantation', { ...nu, sousBoisDeLande: true })).toBeCloseTo(2.25, 12);
    expect(Aleas.combustibilite('chenes', { ...nu, debroussaillee: true })).toBeCloseTo(0.36, 12);
    expect(Aleas.combustibilite('taillis', { ...nu, anneesDepuisEclaircie: 3 })).toBeCloseTo(0.8, 12);
    expect(Aleas.combustibilite('taillis', { ...nu, anneesDepuisEclaircie: 5 })).toBeCloseTo(1, 12);
    expect(Aleas.combustibilite('resineux_plantation', { sousBoisDeLande: true, debroussaillee: true, anneesDepuisEclaircie: 2 })).toBeCloseTo(1.08, 12);
  });

  it('0,1 % de forêt brûlée par an en Nouvelle-Aquitaine et en Occitanie, 0,02 % ailleurs', () => {
    expect(Aleas.partDeForetBruleeParAn('nouvelle_aquitaine')).toBe(0.001);
    expect(Aleas.partDeForetBruleeParAn('occitanie')).toBe(0.001);
    expect(Aleas.partDeForetBruleeParAn('grand_est')).toBe(0.0002);
  });
});

describe('Tempête : bords du couloir [D-0331 P4]', () => {
  it('part abattue sur les bords = 0,3 × celle du cœur', () => {
    expect(Aleas.partAbattueSurLesBords(0.6, 0.3)).toBeCloseTo(0.18, 9);
  });
});
