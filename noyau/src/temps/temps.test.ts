// Tests du développeur pour le calendrier, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { anneeDe, jourDeLaSemaine, joursDuMois, moisPlusTard, positionCommuneParis, positionDansLAnnee } from './index';

const parametres = {
  version: 'essai-developpeur',
  valeurs: {
    annees_de_jeu_par_jour_reel: 1,
    heure_paris_debut_annee: 2,
    suivre_heure_ete: false,
    jour_semaine_depart: 0,
    annee_affichee_depart: 1,
  },
};

describe('calendrier : bornes des mois', () => {
  it('le 31 décembre est le dernier jour de l\'année', () => {
    expect(positionDansLAnnee(364)).toEqual({ mois: 12, jourDuMois: 31 });
    expect(anneeDe(364)).toBe(1);
  });

  it('le 28 février est suivi du 1er mars', () => {
    expect(positionDansLAnnee(58)).toEqual({ mois: 2, jourDuMois: 28 });
    expect(joursDuMois(58)).toBe(28);
  });
});

describe('calendrier : refus', () => {
  it('refuse une date négative ou fractionnaire', () => {
    expect(() => positionDansLAnnee(-1)).toThrow(RangeError);
    expect(() => anneeDe(1.5)).toThrow(RangeError);
  });

  it('refuse un jour de départ de semaine hors de 0 à 6', () => {
    const faux = { ...parametres, valeurs: { ...parametres.valeurs, jour_semaine_depart: 7 } };
    expect(() => jourDeLaSemaine(0, faux)).toThrow(RangeError);
  });

  it('refuse un paramètre absent', () => {
    const sansDepart = { version: 'x', valeurs: {} };
    expect(() => jourDeLaSemaine(0, sansDepart)).toThrow(/jour_semaine_depart/);
  });
});

describe('calendrier commun', () => {
  // D-0131 : l'heure d'été n'est pas suivie ; un fichier qui la demande est refusé.
  it('refuse suivre_heure_ete = vrai', () => {
    const avecHeureEte = { ...parametres, valeurs: { ...parametres.valeurs, suivre_heure_ete: true } };
    expect(() => positionCommuneParis(0, avecHeureEte)).toThrow(/D-0131/);
  });

  it('un instant avant 1970 donne une position valide', () => {
    expect(positionCommuneParis(-1, parametres).mois).toBeGreaterThanOrEqual(1);
  });

  it('juste avant heure_paris_debut_annee, on est le 31 décembre', () => {
    const debutAnneeUtcMs = Date.UTC(2027, 0, 15, 1, 0, 0);
    expect(positionCommuneParis(debutAnneeUtcMs - 1, parametres)).toEqual({ mois: 12, jourDuMois: 31 });
  });
});

describe('moisPlusTard', () => {
  it('le même jour du mois, ou le dernier quand le mois est plus court', () => {
    expect(moisPlusTard(73, 12)).toBe(73 + 365); // 15 mars
    expect(positionDansLAnnee(moisPlusTard(30, 1))).toEqual({ mois: 2, jourDuMois: 28 }); // 31 janvier
    expect(moisPlusTard(364, 1)).toBe(365 + 30); // 31 décembre
  });
});
