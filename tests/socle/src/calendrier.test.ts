/**
 * Calendrier de jeu (module `temps`) — D-0038, D-0112, D-0125, D-0131, R01-09.
 * Banc B1 ; M01-5 (calage du calendrier).
 */
import { describe, expect, it } from 'vitest';
import { Temps } from './branchement';
import { DEBUT_D_ANNEE_COMMUNE_UTC_MS, HEURE_MS, JOUR_REEL_MS, MINUTE_MS, parametresDeTest } from './fixtures';

describe('calendrier : une année de 365 jours en 12 mois', () => {
  // R01-09 : une semaine d'absence = 2 555 pas journaliers = 7 × 365.
  it('une année de jeu compte 365 jours', () => {
    expect(Temps.joursParAnnee()).toBe(365);
  });

  it('le jour 0 est le 1er janvier de l\'année 1', () => {
    expect(Temps.positionDansLAnnee(0)).toEqual({ mois: 1, jourDuMois: 1 });
    expect(Temps.anneeDe(0)).toBe(1);
    expect(Temps.estPremierJourDeLAnnee(0)).toBe(true);
  });

  it('le jour 365 est le 1er janvier de l\'année 2', () => {
    expect(Temps.positionDansLAnnee(365)).toEqual({ mois: 1, jourDuMois: 1 });
    expect(Temps.anneeDe(365)).toBe(2);
  });

  it('une année compte exactement 12 premiers jours de mois', () => {
    let premiersJours = 0;
    for (let jour = 0; jour < 365; jour++) if (Temps.estPremierJourDuMois(jour)) premiersJours++;
    expect(premiersJours).toBe(12);
  });

  it('les mois se suivent de 1 à 12, chacun de 28 à 31 jours', () => {
    const longueurs = new Map<number, number>();
    for (let jour = 0; jour < 365; jour++) {
      const { mois } = Temps.positionDansLAnnee(jour);
      longueurs.set(mois, (longueurs.get(mois) ?? 0) + 1);
    }
    expect([...longueurs.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const longueur of longueurs.values()) {
      expect(longueur).toBeGreaterThanOrEqual(28);
      expect(longueur).toBeLessThanOrEqual(31);
    }
  });
});

describe('calendrier réel, sans année bissextile [D-0183]', () => {
  const parametres = parametresDeTest();
  const LONGUEURS_REELLES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  it('les mois ont les longueurs du calendrier réel, février compte 28 jours', () => {
    const longueurs: number[] = [];
    for (let jour = 0; jour < 365; jour++) if (Temps.estPremierJourDuMois(jour)) longueurs.push(Temps.joursDuMois(jour));
    expect(longueurs).toEqual(LONGUEURS_REELLES);
  });

  it('le 1er mars tombe le jour 59, chaque année', () => {
    expect(Temps.positionDansLAnnee(59)).toEqual({ mois: 3, jourDuMois: 1 });
    expect(Temps.positionDansLAnnee(365 * 4 + 59)).toEqual({ mois: 3, jourDuMois: 1 });
  });

  it('jour de la semaine = (jour de jeu + jour_semaine_depart) modulo 7, 0 = lundi', () => {
    const depart = parametres.valeurs.jour_semaine_depart as number;
    expect(Temps.jourDeLaSemaine(0, parametres)).toBe(depart);
    for (let jour = 0; jour < 30; jour++) expect(Temps.jourDeLaSemaine(jour, parametres)).toBe((jour + depart) % 7);
  });

  it('les semaines continuent d\'une année à l\'autre : le 1er janvier avance d\'un jour de semaine chaque année', () => {
    // 365 = 52 × 7 + 1 : le 1er janvier de l'année 2 tombe un jour plus tard dans la semaine.
    const premierJanvierAn1 = Temps.jourDeLaSemaine(0, parametres);
    const premierJanvierAn2 = Temps.jourDeLaSemaine(365, parametres);
    expect(premierJanvierAn2).toBe((premierJanvierAn1 + 1) % 7);
  });

  it('année affichée : 1 en partie solo, la vraie année dans un scénario daté', () => {
    expect(Temps.anneeAffichee(0, parametres)).toBe(1);
    expect(Temps.anneeAffichee(365 * 2, parametres)).toBe(3);
    const scenario1999 = { ...parametres, valeurs: { ...parametres.valeurs, annee_affichee_depart: 1999 } };
    expect(Temps.anneeAffichee(0, scenario1999)).toBe(1999);
    expect(Temps.anneeAffichee(365, scenario1999)).toBe(2000);
  });
});

describe('calendrier commun calé sur Paris, à la vitesse par défaut [D-0112, D-0125, D-0131]', () => {
  const parametres = parametresDeTest();

  it('à heure_paris_debut_annee, le calendrier commun est au 1er janvier', () => {
    expect(Temps.positionCommuneParis(DEBUT_D_ANNEE_COMMUNE_UTC_MS, parametres)).toEqual({ mois: 1, jourDuMois: 1 });
  });

  it('un jour réel plus tard, on est de nouveau au 1er janvier : 1 an de jeu par jour réel', () => {
    expect(Temps.positionCommuneParis(DEBUT_D_ANNEE_COMMUNE_UTC_MS + JOUR_REEL_MS, parametres)).toEqual({ mois: 1, jourDuMois: 1 });
  });

  // R01-02 : « une journée de jeu dure environ 4 minutes réelles » (24 h / 365 ≈ 3 min 57 s).
  it('une journée de jeu dure un peu moins de 4 minutes réelles', () => {
    const apres3min50 = Temps.positionCommuneParis(DEBUT_D_ANNEE_COMMUNE_UTC_MS + 3 * MINUTE_MS + 50_000, parametres);
    const apres4min = Temps.positionCommuneParis(DEBUT_D_ANNEE_COMMUNE_UTC_MS + 4 * MINUTE_MS, parametres);
    expect(apres3min50).toEqual({ mois: 1, jourDuMois: 1 });
    expect(apres4min).toEqual({ mois: 1, jourDuMois: 2 });
  });

  // D-0131 : décalage fixe UTC+1 toute l'année, sans heure d'été.
  it('ne suit pas l\'heure d\'été : même heure UTC en hiver et en été, même date de jeu', () => {
    const hiver = Date.UTC(2027, 0, 10, 19, 0, 0);
    const ete = Date.UTC(2027, 6, 10, 19, 0, 0);
    expect(Temps.positionCommuneParis(ete, parametres)).toEqual(Temps.positionCommuneParis(hiver, parametres));
  });

  // M01-5. Dépend du PARAMÈTRE heure_paris_debut_annee = 2 h (valeur déduite, non tranchée).
  // On teste au milieu de chaque tranche de 6 h pour ne pas dépendre de la longueur des mois.
  const saisons: Array<[string, number, number[]]> = [
    ['soirée (21 h) : septembre à novembre', 21, [9, 10, 11]],
    ['nuit (3 h) : décembre à février', 3, [12, 1, 2]],
    ['matin (9 h) : mars à mai', 9, [3, 4, 5]],
    ['après-midi (15 h) : juin à août', 15, [6, 7, 8]],
  ];
  for (const [libelle, heureParis, moisAttendus] of saisons) {
    it(`calage des saisons [M01-5] — ${libelle}`, () => {
      const instant = Date.UTC(2027, 2, 3, 0, 0, 0) + (heureParis - 1) * HEURE_MS; // UTC+1 fixe
      expect(moisAttendus).toContain(Temps.positionCommuneParis(instant, parametres).mois);
    });
  }
});
