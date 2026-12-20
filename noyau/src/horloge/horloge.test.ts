// Tests du développeur pour l'horloge, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { creerHorloge, dateCible, noterRequete, reglerVitesses } from './horloge';

const parametres = {
  version: 'essai-developpeur',
  valeurs: {
    annees_de_jeu_par_jour_reel: 1,
    heure_paris_debut_annee: 2,
    suivre_heure_ete: false,
    vitesse_min_absence: 0,
    vitesse_max: 10,
    delai_absence: 30,
  },
};
const debutAnnee = Date.UTC(2027, 0, 15, 1, 0, 0);
const minute = 60_000;

describe('horloge : refus', () => {
  it('refuse un instant antérieur au dernier changement de vitesse', () => {
    const { horloge } = reglerVitesses(creerHorloge(debutAnnee, parametres), debutAnnee + minute, { vitesseConnecte: 1, vitesseAbsence: 1 }, parametres);
    expect(() => dateCible(horloge, debutAnnee)).toThrow(RangeError);
  });

  it('refuse une vitesse qui n\'est pas un nombre', () => {
    const horloge = creerHorloge(debutAnnee, parametres);
    expect(() => reglerVitesses(horloge, debutAnnee, { vitesseConnecte: Number.NaN, vitesseAbsence: 1 }, parametres)).toThrow(RangeError);
  });

  it('refuse un instant fractionnaire', () => {
    expect(() => creerHorloge(debutAnnee + 0.5, parametres)).toThrow(RangeError);
  });
});

describe('horloge : absence', () => {
  it('une requête pile à delai_absence ne compte pas comme une absence', () => {
    const horloge = creerHorloge(debutAnnee, parametres);
    expect(noterRequete(horloge, debutAnnee + 30 * minute, parametres).commandes).toEqual([]);
  });

  it('chaque requête repousse le début de l\'absence', () => {
    let horloge = creerHorloge(debutAnnee, parametres);
    horloge = noterRequete(horloge, debutAnnee + 20 * minute, parametres).horloge;
    expect(noterRequete(horloge, debutAnnee + 40 * minute, parametres).commandes).toEqual([]);
  });

  it('l\'horloge survit à un passage en JSON', () => {
    const horloge = creerHorloge(debutAnnee, parametres);
    const rechargee = JSON.parse(JSON.stringify(horloge));
    expect(dateCible(rechargee, debutAnnee + 5 * 60 * minute)).toBe(dateCible(horloge, debutAnnee + 5 * 60 * minute));
  });
});
