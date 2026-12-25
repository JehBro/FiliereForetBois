/** Le dépôt : accès selon la desserte, manutention, autorisation, sorties (D-0330). Paramètres 2026-12-25.5. */
import { describe, expect, it } from 'vitest';
import { Consignes, Stocks, Transport } from './branchement';

describe('Accès des grumiers selon la desserte [D-0330 P1]', () => {
  it('route empierrée et dépôt : toute l’année', () => {
    expect(Transport.enlevementParGrumierPossible('route_empierree', true)).toBe(true);
    expect(Transport.enlevementParGrumierPossible('depot', true)).toBe(true);
  });

  it('piste ou sans desserte : rien pendant la période humide', () => {
    expect(Transport.enlevementParGrumierPossible('piste', true)).toBe(false);
    expect(Transport.enlevementParGrumierPossible('aucune', true)).toBe(false);
  });

  it('piste ou sans desserte : possible hors période humide', () => {
    expect(Transport.enlevementParGrumierPossible('piste', false)).toBe(true);
    expect(Transport.enlevementParGrumierPossible('aucune', false)).toBe(true);
  });
});

describe('Manutention au dépôt [D-0330 P4]', () => {
  it('2 € par m³ à chaque mouvement : 100 m³ entrés puis sortis → 400 €', () => {
    const entree = Stocks.coutDeManutentionAuDepot(100, 2);
    const sortie = Stocks.coutDeManutentionAuDepot(100, 2);
    expect(entree).toBe(200);
    expect(entree + sortie).toBe(400);
  });
});

describe('Autorisation d’un dépôt [D-0330 P2]', () => {
  it('9 mois au-delà de 1 000 m³, aucun délai jusqu’à 1 000 m³', () => {
    expect(Stocks.delaiDAutorisationDuDepot(1_000, 1_000, 9)).toBe(0);
    expect(Stocks.delaiDAutorisationDuDepot(1_001, 1_000, 9)).toBe(9);
  });
});

describe('Entrées et sorties du dépôt [D-0330 P3]', () => {
  it('C4 envoie le bois à la scierie ou au dépôt', () => {
    expect([...Consignes.destinationsDeC4()].sort()).toEqual(['depot', 'scierie']);
  });

  it('le bois sort vers une scierie du joueur ou par la vente en lots', () => {
    expect([...Stocks.sortiesDuDepot()].sort()).toEqual(['scierie_du_joueur', 'vente_en_lots']);
  });
});
