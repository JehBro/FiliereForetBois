/**
 * Date de jeu (ARCHITECTURE §5.1) : vitesse réglable par le joueur (D-0147), vitesse d'absence au
 * choix dans des bornes (D-0148), pause permise (D-0149), calendrier décalé sans saut après un
 * changement de vitesse (D-0150, U-0125).
 */
import { describe, expect, it } from 'vitest';
import type { Ancrage } from './contrat';
import { Horloge } from './branchement';
import { HEURE, JOUR, T0, verifierRefus } from './fixtures';

const BORNES = { vitesseMinAbsence: 0, vitesseMax: 3_650 };
const PAR_DEFAUT: Ancrage = { dateJeu: 100, instantReel: T0, vitesse: 365 }; // une année de jeu en 24 h

describe('date de jeu [ARCHITECTURE §5.1, D-0147]', () => {
  it('à la vitesse par défaut, 24 h réelles font une année de jeu', () => {
    expect(Horloge.dateDeJeu(PAR_DEFAUT, T0 + JOUR)).toBeCloseTo(465, 9);
  });

  it('date de jeu = date au dernier changement + temps réel écoulé × vitesse', () => {
    expect(Horloge.dateDeJeu(PAR_DEFAUT, T0 + 2 * HEURE)).toBeCloseTo(100 + 365 / 12, 9);
  });

  it('en pause, la date de jeu ne bouge plus [D-0149]', () => {
    const pause = Horloge.changerDeVitesse(PAR_DEFAUT, 0, T0 + HEURE, BORNES);
    expect(Horloge.dateDeJeu(pause, T0 + 30 * JOUR)).toBeCloseTo(Horloge.dateDeJeu(PAR_DEFAUT, T0 + HEURE), 9);
  });
});

describe('changer de vitesse [D-0148, D-0150]', () => {
  it('aucun saut de date au moment du changement', () => {
    const avant = Horloge.dateDeJeu(PAR_DEFAUT, T0 + 5 * HEURE);
    const nouvel = Horloge.changerDeVitesse(PAR_DEFAUT, 730, T0 + 5 * HEURE, BORNES);
    expect(Horloge.dateDeJeu(nouvel, T0 + 5 * HEURE)).toBeCloseTo(avant, 9);
  });

  it('ensuite, le temps passe à la nouvelle vitesse : le calendrier reste décalé', () => {
    const nouvel = Horloge.changerDeVitesse(PAR_DEFAUT, 730, T0 + 5 * HEURE, BORNES);
    const ecoule = Horloge.dateDeJeu(nouvel, T0 + 6 * HEURE) - Horloge.dateDeJeu(nouvel, T0 + 5 * HEURE);
    expect(ecoule).toBeCloseTo(730 / 24, 9);
  });

  it('une vitesse hors des bornes du jeu est refusée', () => {
    verifierRefus(() => Horloge.changerDeVitesse(PAR_DEFAUT, 10_000, T0 + HEURE, BORNES));
    verifierRefus(() => Horloge.changerDeVitesse(PAR_DEFAUT, -1, T0 + HEURE, BORNES));
  });

  it('la vitesse zéro est dans les bornes : la pause est permise partout [D-0149]', () => {
    expect(Horloge.changerDeVitesse(PAR_DEFAUT, 0, T0 + HEURE, BORNES).vitesse).toBe(0);
  });
});
