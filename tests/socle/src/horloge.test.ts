/**
 * Horloge réelle de la partie (bord, serveur) — D-0051, D-0147, D-0148, D-0149, D-0150, U-0125.
 * Banc B1.
 *
 * Ici `dateCible` rend un nombre entier de jours de jeu écoulés depuis le
 * 1er janvier de l'année 1 de la partie : un jour de jeu n'est compté que
 * lorsqu'il est complet [CONTRAT PROPOSÉ].
 */
import { describe, expect, it } from 'vitest';
import { Horloge, Temps } from './branchement';
import { DEBUT_D_ANNEE_COMMUNE_UTC_MS, HEURE_MS, JOUR_REEL_MS, MINUTE_MS, parametresDeTest, verifierRefus } from './fixtures';

const parametres = parametresDeTest();
const T0 = DEBUT_D_ANNEE_COMMUNE_UTC_MS;

describe('horloge : vitesse par défaut [D-0112, D-0125]', () => {
  it('une partie créée au début d\'une année commune démarre au jour 0', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    expect(Horloge.dateCible(horloge, T0)).toBe(0);
  });

  it('24 h réelles plus tard, la partie a avancé de 365 jours de jeu', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    expect(Horloge.dateCible(horloge, T0 + JOUR_REEL_MS)).toBe(365);
  });

  it('une semaine réelle d\'absence = 2 555 jours de jeu à rattraper [R01-09]', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    expect(Horloge.dateCible(horloge, T0 + 7 * JOUR_REEL_MS)).toBe(2555);
  });

  // A-0004 §2 bis [DÉCISION D-0125] : jour et mois communs, numéro d'année propre à la partie.
  it('deux parties créées à des heures différentes ont le même jour et le même mois au même instant', () => {
    const tot = Horloge.creerHorloge(T0, parametres);
    const tard = Horloge.creerHorloge(T0 + 5 * JOUR_REEL_MS + 7 * HEURE_MS, parametres);
    const maintenant = T0 + 9 * JOUR_REEL_MS + 13 * HEURE_MS;
    const dateTot = Horloge.dateCible(tot, maintenant);
    const dateTard = Horloge.dateCible(tard, maintenant);
    expect(Temps.positionDansLAnnee(dateTard)).toEqual(Temps.positionDansLAnnee(dateTot));
    expect(Temps.positionDansLAnnee(dateTot)).toEqual(Temps.positionCommuneParis(maintenant, parametres));
    expect(Temps.anneeDe(dateTard)).toBeLessThan(Temps.anneeDe(dateTot));
  });

  it('une partie créée en cours d\'année commune démarre à la date commune du moment', () => {
    const creation = T0 + 15 * HEURE_MS;
    const horloge = Horloge.creerHorloge(creation, parametres);
    const depart = Horloge.dateCible(horloge, creation);
    expect(Temps.anneeDe(depart)).toBe(1);
    expect(Temps.positionDansLAnnee(depart)).toEqual(Temps.positionCommuneParis(creation, parametres));
  });

  it('ne recule jamais quand le temps réel avance', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    let precedente = 0;
    for (let minutes = 0; minutes < 3 * 24 * 60; minutes += 7) {
      const date = Horloge.dateCible(horloge, T0 + minutes * MINUTE_MS);
      expect(date).toBeGreaterThanOrEqual(precedente);
      precedente = date;
    }
  });
});

describe('horloge : vitesses réglées par le joueur [D-0147, D-0148, D-0149]', () => {
  it('à vitesse 2, une journée réelle fait avancer de 2 ans', () => {
    const { horloge } = Horloge.reglerVitesses(Horloge.creerHorloge(T0, parametres), T0, { vitesseConnecte: 2, vitesseAbsence: 2 }, parametres);
    expect(Horloge.dateCible(horloge, T0 + JOUR_REEL_MS)).toBe(730);
  });

  it('en pause (vitesse 0), la date de jeu ne bouge pas [D-0149]', () => {
    const avant = Horloge.creerHorloge(T0, parametres);
    const { horloge } = Horloge.reglerVitesses(avant, T0 + HEURE_MS, { vitesseConnecte: 0, vitesseAbsence: 0 }, parametres);
    const dateAuMomentDeLaPause = Horloge.dateCible(horloge, T0 + HEURE_MS);
    expect(Horloge.dateCible(horloge, T0 + 30 * JOUR_REEL_MS)).toBe(dateAuMomentDeLaPause);
  });

  it('refuse une vitesse négative', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    verifierRefus(() => Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: -1, vitesseAbsence: 1 }, parametres));
  });

  it('refuse une vitesse au-dessus de vitesse_max', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    const auDessus = (parametres.valeurs.vitesse_max as number) + 1;
    verifierRefus(() => Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: auDessus, vitesseAbsence: 1 }, parametres));
    verifierRefus(() => Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: 1, vitesseAbsence: auDessus }, parametres));
  });

  it('accepte une pause sur la seule vitesse connectée [D-0149]', () => {
    const horloge = Horloge.creerHorloge(T0, parametres);
    const { horloge: enPause } = Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: 0, vitesseAbsence: 1 }, parametres);
    expect(Horloge.dateCible(enPause, T0 + HEURE_MS)).toBe(Horloge.dateCible(enPause, T0));
  });

  it('refuse une vitesse d\'absence sous vitesse_min_absence [D-0148]', () => {
    const avecBorne = { ...parametres, valeurs: { ...parametres.valeurs, vitesse_min_absence: 0.5 } };
    const horloge = Horloge.creerHorloge(T0, avecBorne);
    verifierRefus(() => Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: 1, vitesseAbsence: 0.25 }, avecBorne));
  });

  // D-0150 : « la partie garde un calendrier décalé, sans saut de date ».
  it('changer de vitesse ne fait sauter aucune date', () => {
    const avant = Horloge.creerHorloge(T0, parametres);
    const instant = T0 + 5 * HEURE_MS + 17 * MINUTE_MS;
    const { horloge: apres } = Horloge.reglerVitesses(avant, instant, { vitesseConnecte: 4, vitesseAbsence: 1 }, parametres);
    expect(Horloge.dateCible(apres, instant)).toBe(Horloge.dateCible(avant, instant));
  });

  it('après une accélération puis un retour à la vitesse par défaut, le calendrier reste décalé [D-0150]', () => {
    let horloge = Horloge.creerHorloge(T0, parametres);
    horloge = Horloge.reglerVitesses(horloge, T0, { vitesseConnecte: 3, vitesseAbsence: 3 }, parametres).horloge;
    horloge = Horloge.reglerVitesses(horloge, T0 + 2 * HEURE_MS, { vitesseConnecte: 1, vitesseAbsence: 1 }, parametres).horloge;
    const maintenant = T0 + 10 * HEURE_MS;
    expect(Temps.positionDansLAnnee(Horloge.dateCible(horloge, maintenant))).not.toEqual(Temps.positionCommuneParis(maintenant, parametres));
  });

  it('chaque changement de vitesse produit une commande datée pour le journal [D-0138, U-0125]', () => {
    const instant = T0 + 3 * HEURE_MS;
    const horloge = Horloge.creerHorloge(T0, parametres);
    const { commandes } = Horloge.reglerVitesses(horloge, instant, { vitesseConnecte: 2, vitesseAbsence: 1 }, parametres);
    expect(commandes).toHaveLength(1);
    expect(commandes[0]).toMatchObject({
      type: 'changement_de_vitesse',
      instantReelMs: instant,
      jourDeJeu: Horloge.dateCible(horloge, instant),
      ancienneVitesse: 1,
      nouvelleVitesse: 2,
      motif: 'joueur',
    });
  });
});

describe('horloge : absence du joueur [U-0125, D-0148]', () => {
  const delaiAbsenceMs = (parametres.valeurs.delai_absence as number) * MINUTE_MS;

  function horlogeAvecPauseEnAbsence() {
    const creee = Horloge.creerHorloge(T0, parametres);
    return Horloge.reglerVitesses(creee, T0, { vitesseConnecte: 1, vitesseAbsence: 0 }, parametres).horloge;
  }

  it('une requête avant delai_absence ne change rien', () => {
    const horloge = horlogeAvecPauseEnAbsence();
    const { commandes } = Horloge.noterRequete(horloge, T0 + delaiAbsenceMs - MINUTE_MS, parametres);
    expect(commandes).toEqual([]);
  });

  it('au retour après une longue absence, le passage à la vitesse d\'absence est daté a posteriori', () => {
    const horloge = horlogeAvecPauseEnAbsence();
    const retour = T0 + 10 * HEURE_MS;
    const { horloge: apresRetour, commandes } = Horloge.noterRequete(horloge, retour, parametres);

    // Le passage est daté « dernière requête + delai_absence ».
    const passage = commandes.find((c) => c.motif === 'absence');
    expect(passage).toBeDefined();
    expect(passage?.instantReelMs).toBe(T0 + delaiAbsenceMs);
    expect(passage?.nouvelleVitesse).toBe(0);

    // Avec une vitesse d'absence nulle, le monde n'a avancé que pendant delai_absence.
    const attendu = Horloge.dateCible(Horloge.creerHorloge(T0, parametres), T0 + delaiAbsenceMs);
    expect(Horloge.dateCible(apresRetour, retour)).toBe(attendu);
  });

  it('au retour, la vitesse « connecté » reprend et cela aussi est une commande du journal', () => {
    const horloge = horlogeAvecPauseEnAbsence();
    const retour = T0 + 10 * HEURE_MS;
    const { horloge: apresRetour, commandes } = Horloge.noterRequete(horloge, retour, parametres);
    const reprise = commandes.find((c) => c.motif === 'retour');
    expect(reprise?.instantReelMs).toBe(retour);
    expect(reprise?.nouvelleVitesse).toBe(1);
    expect(Horloge.dateCible(apresRetour, retour + JOUR_REEL_MS) - Horloge.dateCible(apresRetour, retour)).toBe(365);
  });
});
