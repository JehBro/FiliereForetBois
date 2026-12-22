/**
 * File des chantiers (D-0235) : chaque ETF bot choisit ses chantiers avec son moule ;
 * il n'y a pas de file commune arbitrée par le jeu. `effet_annulation` = 0,25 (D-0222).
 */
import { describe, expect, it } from 'vitest';
import { ChantiersETF } from './branchement';
import type { ChantierDemande } from './contrat';

const c = (id: string, e: Partial<ChantierDemande> = {}): ChantierDemande => ({
  id,
  client: id.length * 100 + id.charCodeAt(0),
  sousContratAnnuel: false,
  prixParJourEquipe: 150_000,
  coutParJourEquipe: 100_000,
  jourDeDemande: 10,
  annulationsRetenues: 0,
  ...e,
});

describe('ordre de choix d’un ETF [D-0235 E1, E3]', () => {
  it('les clients sous contrat annuel passent d’abord, même s’ils rapportent moins', () => {
    const ordre = ChantiersETF.ordreDesChantiers([c('a', { prixParJourEquipe: 200_000 }), c('b', { sousContratAnnuel: true, prixParJourEquipe: 120_000 })], 0.25);
    expect(ordre).toEqual(['b', 'a']);
  });

  it('ensuite, le chantier qui rapporte le plus par jour d’équipe, déplacement compris', () => {
    const ordre = ChantiersETF.ordreDesChantiers([c('loin', { prixParJourEquipe: 170_000, coutParJourEquipe: 140_000 }), c('pres', { prixParJourEquipe: 150_000, coutParJourEquipe: 100_000 })], 0.25);
    expect(ordre).toEqual(['pres', 'loin']);
  });

  it('à égalité, le plus ancien demandé', () => {
    expect(ChantiersETF.ordreDesChantiers([c('recent', { jourDeDemande: 20 }), c('ancien', { jourDeDemande: 5 })], 0.25)).toEqual(['ancien', 'recent']);
  });

  it('un propriétaire pressé qui offre plus passe devant : rien n’est écrit pour les chablis (E2)', () => {
    expect(ChantiersETF.ordreDesChantiers([c('normal'), c('chablis', { prixParJourEquipe: 180_000, jourDeDemande: 30 })], 0.25)).toEqual(['chablis', 'normal']);
  });

  it('un client qui annule souvent passe après : gain × 1 / (1 + annulations × 0,25) (E3)', () => {
    // 4 annulations : gain de 60 000 ramené à 30 000, sous les 50 000 du client fidèle.
    const ordre = ChantiersETF.ordreDesChantiers([c('annuleur', { prixParJourEquipe: 160_000, annulationsRetenues: 4, jourDeDemande: 1 }), c('fidele')], 0.25);
    expect(ordre).toEqual(['fidele', 'annuleur']);
  });

  it('le joueur (acteur 1) est traité comme un bot (acteur 7) : à offre égale, l’ordre ne dépend que de la date de demande', () => {
    expect(ChantiersETF.ordreDesChantiers([c('bot', { client: 7, jourDeDemande: 12 }), c('joueur', { client: 1, jourDeDemande: 11 })], 0.25)).toEqual(['joueur', 'bot']);
    expect(ChantiersETF.ordreDesChantiers([c('bot', { client: 7, jourDeDemande: 11 }), c('joueur', { client: 1, jourDeDemande: 12 })], 0.25)).toEqual(['bot', 'joueur']);
  });
});

describe('capacité propre et renforts [D-0235 E4, E5]', () => {
  it('un joueur exploitant qui possède ses machines ne passe pas par la file', () => {
    expect(ChantiersETF.passeParLaFile(true)).toBe(false);
    expect(ChantiersETF.passeParLaFile(false)).toBe(true);
  });

  it('des ETF d’autres régions arrivent après le délai, une fois la file au-dessus du seuil', () => {
    expect(ChantiersETF.renfortsPresents(5, 4, 30, 30)).toBe(true);
    expect(ChantiersETF.renfortsPresents(5, 4, 29, 30)).toBe(false);
    expect(ChantiersETF.renfortsPresents(3, 4, 60, 30)).toBe(false);
  });
});
