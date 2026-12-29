import { describe, expect, it } from 'vitest';
import { contenuDeLaFiche, ficheDuMoment, SCENARIOS, type Scenario } from './scenario';

const DEPART: Scenario = { id: 'klaus', surfaceDuJoueurHa: 150, ouverture: { valeurNetteCentimes: 60_000_000, prixDuPinM3: 2_500 }, tempete: null, bilan: null };
const TOUCHE: Scenario = {
  ...DEPART,
  tempete: { le: { annee: 2009, mois: 1, jourDuMois: 24 }, aidesLe: { annee: 2009, mois: 3, jourDuMois: 1 }, finLe: { annee: 2014, mois: 1, jourDuMois: 24 }, abattusDuJoueurM3: 10_000, abattusDuBassinM3: 1_000_000, anneesDeRecolte: 2.9, valorisesM3: 2_500 },
};
const FINI: Scenario = { ...TOUCHE, bilan: { partValorisee: 0.4, valeurNetteCentimes: 45_000_000, baisseDuPrixDuPin: 0.3, anneesJusquAuCreux: 1.2 } };
const texte = (s: Scenario) => JSON.stringify(contenuDeLaFiche(s)).replace(/\s/g, ' ');

describe('les fiches d\'un scénario (D-0214 K6 et K7)', () => {
  it('à l\'ouverture : la situation de 2008 et un hiver à risque, jamais la date ni l\'ampleur', () => {
    expect(ficheDuMoment(DEPART)).toBe('ouverture');
    expect(texte(DEPART)).toContain('L’hiver est à risque');
    expect(texte(DEPART) + JSON.stringify(SCENARIOS)).not.toMatch(/janvier|2009/);
  });

  it('après la tempête : ce qui est couché, ce qui est sauvé, et jusqu\'à quand', () => {
    expect(ficheDuMoment(TOUCHE)).toBe('apres');
    expect(texte(TOUCHE)).toContain('le 24 janvier 2009');
    expect(texte(TOUCHE)).toMatch(/1(er)? mars 2009/);
    expect(texte(TOUCHE)).toContain('2 500 m³, soit 25 %');
  });

  it('à l\'ouverture, dit que la carte est celle d\'aujourd\'hui (écart E17)', () => {
    const { phrases, sources } = contenuDeLaFiche(DEPART);
    expect(phrases.join(' ')).toContain('Elle date d’aujourd’hui');
    expect(sources.join(' ')).toContain('IGN');
  });

  it('à la fin : le résultat à côté du réel, avec ses sources', () => {
    expect(ficheDuMoment(FINI)).toBe('bilan');
    const { chiffres, sources } = contenuDeLaFiche(FINI);
    expect(chiffres.filter(({ reel }) => reel !== undefined)).toHaveLength(3);
    expect(sources).toHaveLength(2);
  });
});
