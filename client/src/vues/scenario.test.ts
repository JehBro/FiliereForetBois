import { describe, expect, it } from 'vitest';
import type { VueApresKlaus } from '../../../noyau/src/partie-assemblee/suivi-apres-klaus';
import type { VueDesCorbieres } from '../../../noyau/src/partie-assemblee/suivi-des-corbieres';
import type { VueDesScolytes } from '../../../noyau/src/partie-assemblee/suivi-des-scolytes';
import type { DateDeJeu } from './bassin';
import { contenuDeLaFiche, ficheDuMoment, SCENARIOS, type Scenario } from './scenario';

const DEPART: VueApresKlaus<DateDeJeu> = { id: 'klaus', surfaceDuJoueurHa: 150, ouverture: { valeurNetteCentimes: 60_000_000, prixDuPinM3: 2_500 }, tempete: null, bilan: null };
const TOUCHE: VueApresKlaus<DateDeJeu> = {
  ...DEPART,
  tempete: { le: { annee: 2009, mois: 1, jourDuMois: 24 }, aidesLe: { annee: 2009, mois: 3, jourDuMois: 1 }, finLe: { annee: 2014, mois: 1, jourDuMois: 24 }, abattusDuJoueurM3: 10_000, abattusDuBassinM3: 1_000_000, anneesDeRecolte: 2.9, valorisesM3: 2_500 },
};
const FINI: VueApresKlaus<DateDeJeu> = { ...TOUCHE, bilan: { partValorisee: 0.4, valeurNetteCentimes: 45_000_000, baisseDuPrixDuPin: 0.3, anneesJusquAuCreux: 1.2 } };
const texte = (s: Scenario) => JSON.stringify(contenuDeLaFiche(s)).replace(/\s/g, ' ');

describe('les fiches d\'« Après Klaus » (D-0214 K6 et K7)', () => {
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

describe('les fiches de « Scolytes dans l\'Est » (D-0216 P6 et P7)', () => {
  const debut: VueDesScolytes<DateDeJeu> = {
    id: 'scolytes', ouverture: { valeurNetteCentimes: 100_000_000, prixDeLEpiceaM3: 4_600, consommationAnnuelleM3: 60_000 },
    finLe: { annee: 2021, mois: 3, jourDuMois: 31 }, scierie: { tauxDeMarche: 0, joursSansBois: 0, margeCentimes: 0 }, epidemie: null, bilan: null,
  };
  const malade: VueDesScolytes<DateDeJeu> = {
    ...debut, scierie: { tauxDeMarche: 0.82, joursSansBois: 12, margeCentimes: -5_000_000 },
    epidemie: { depuisLe: { annee: 2018, mois: 7, jourDuMois: 1 }, aidesLe: { annee: 2019, mois: 4, jourDuMois: 1 }, mortsM3: 40_000, partDeLEpicea: 0.02 },
  };
  const fini: VueDesScolytes<DateDeJeu> = {
    ...malade, bilan: { valeurNetteCentimes: 90_000_000, prixDeLEpiceaM3: 3_600, scierieTenue: true, mortsParAnM3: [40_000, 140_000, 170_000], decoteDuBoisMort: null, partSortieDuBassin: null, baisseDuPrixDeLEpicea: 0.2, anneesJusquAuCreux: 1.5 },
  };

  it('à l\'ouverture : la scierie reprise, sans rien annoncer de l\'épidémie', () => {
    expect(ficheDuMoment(debut)).toBe('ouverture');
    expect(texte(debut)).toContain('46 € le m³');
    expect(texte(debut)).not.toMatch(/scolyte|juillet/i);
    expect(SCENARIOS.scolytes.phrase).not.toMatch(/juillet/);
  });

  it('aux premiers foyers : les arbres morts, la marche de la scierie et la date de l\'aide', () => {
    expect(ficheDuMoment(malade)).toBe('apres');
    expect(texte(malade)).toContain('40 000 m³, soit 2 %');
    expect(texte(malade)).toMatch(/1(er)? avril 2019/);
  });

  it('à la fin : les trois étés, et le réel quand une source le donne', () => {
    expect(ficheDuMoment(fini)).toBe('bilan');
    expect(texte(fini)).toContain('40 000 m³, puis 140 000 m³, puis 170 000 m³');
    expect(texte(fini)).toContain('aucune vente');
    expect(contenuDeLaFiche(fini).chapeau).toContain('Vous avez tenu votre scierie');
    expect(contenuDeLaFiche({ ...fini, bilan: { ...fini.bilan!, scierieTenue: false } }).chapeau).toContain('perdu');
  });
});

describe('les fiches de « Feu des Corbières » (D-0217 C1 et C7)', () => {
  const debut: VueDesCorbieres<DateDeJeu> = { id: 'corbieres', surfaceDuJoueurHa: 100, ouverture: { valeurNetteCentimes: 50_000_000 }, feu: null, bilan: null };
  const brule: VueDesCorbieres<DateDeJeu> = {
    ...debut, feu: { le: { annee: 2025, mois: 8, jourDuMois: 5 }, finLe: { annee: 2029, mois: 8, jourDuMois: 31 }, traverseesHa: 16_000, detruitesHa: 11_200, detruitesDuJoueurHa: 70, debroussailleesHa: 0, perteNetteCentimes: 12_000_000, indemnitesCentimes: 0 },
  };
  const fini: VueDesCorbieres<DateDeJeu> = { ...brule, bilan: { valeurNetteCentimes: 40_000_000, gardeesHa: 70, reconstitueesHa: 35 } };

  it('à l\'ouverture : le risque, sans la date ni l\'annonce du feu', () => {
    expect(ficheDuMoment(debut)).toBe('ouverture');
    expect(texte(debut)).not.toMatch(/2025|août/);
    expect(SCENARIOS.corbieres.phrase).not.toMatch(/2025|août/);
  });

  it('après le feu : ce qui est détruit chez le joueur, comparé au réel dans le bassin', () => {
    expect(ficheDuMoment(brule)).toBe('apres');
    expect(texte(brule)).toContain('70 ha sur 100 ha');
    expect(texte(brule)).toContain('5 août 2025');
  });

  it('à la fin : la perte nette et la reconstitution', () => {
    expect(ficheDuMoment(fini)).toBe('bilan');
    expect(texte(fini)).toContain('35 ha, soit 50 %');
    expect(contenuDeLaFiche(fini).chapeau).toContain('pas toutes');
    expect(contenuDeLaFiche({ ...fini, bilan: { ...fini.bilan!, gardeesHa: 0, reconstitueesHa: 0 } }).chapeau).toContain('aucune');
  });
});
