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

describe('Danger de feu extrême [D-0332 P4]', () => {
  it('mois de poids 1,5 dans une année sèche (effet année sous −1 écart-type)', () => {
    expect(Aleas.dangerDeFeuExtreme(1.5, -1.2, 1)).toBe(true);
  });

  it('pas en année normale, ni dans un mois de poids plus faible', () => {
    expect(Aleas.dangerDeFeuExtreme(1.5, -0.5, 1)).toBe(false);
    expect(Aleas.dangerDeFeuExtreme(0.9, -1.5, 1)).toBe(false);
  });
});

describe('Passage du feu et secours [D-0333 P4]', () => {
  const p = { chanceArretSecours: 0.1, facteurMassifEquipe: 1.5 };

  it('le feu passe à toutes les voisines sous le vent', () => {
    expect([...Aleas.voisinesAtteintesParLeFeu([
      { id: 1, sousLeVent: true },
      { id: 2, sousLeVent: false },
      { id: 3, sousLeVent: true },
    ])].sort()).toEqual([1, 3]);
  });

  it('route : les secours ajoutent 0,1 à la chance d’arrêt', () => {
    expect(Aleas.chanceDArretAvecSecours('route', false, p)).toBeCloseTo(0.6, 12);
  });

  it('massif équipé DFCI : (0,5 + 0,1) × 1,5 = 0,9', () => {
    expect(Aleas.chanceDArretAvecSecours('route', true, p)).toBeCloseTo(0.9, 12);
  });

  it('piste DFCI aussi, au gabarit des engins de secours : 0,6 + 0,1 ; au plus 1 en massif équipé [précision]', () => {
    expect(Aleas.chanceDArretAvecSecours('piste_dfci', false, p)).toBeCloseTo(0.7, 12);
    expect(Aleas.chanceDArretAvecSecours('piste_dfci', true, p)).toBe(1);
  });

  it('pare-feu, autre piste, aucune coupure : pas d’effet des secours', () => {
    expect(Aleas.chanceDArretAvecSecours('pare_feu', false, p)).toBeCloseTo(0.8, 12);
    expect(Aleas.chanceDArretAvecSecours('autre_piste', false, p)).toBeCloseTo(0.3, 12);
    expect(Aleas.chanceDArretAvecSecours(null, false, p)).toBe(0);
  });
});
