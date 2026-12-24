/** Parcours d'achat sans paiement (D-0312). Indicatif (D-0185). */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';

describe('Boutique [D-0312]', () => {
  it('boutique, formule, récapitulatif, moyen de paiement, puis remerciement à la place du paiement', () => {
    expect(Interface.etapesDuParcoursDAchat()).toEqual(['boutique', 'formule', 'recapitulatif', 'moyen_de_paiement', 'remerciement']);
  });

  it('achat ponctuel ou abonnement mensuel ou annuel ; carte ou PayPal', () => {
    expect(Interface.formulesDAchat()).toEqual(['ponctuel', 'mensuel', 'annuel']);
    expect(Interface.moyensDePaiement()).toEqual(['carte', 'paypal']);
  });

  it('aucune donnée de paiement n’est jamais demandée', () => {
    const interdits = /carte|numero|cvc|cvv|expiration|iban|paypal|courriel|email|adresse/i;
    for (const etape of Interface.etapesDuParcoursDAchat()) {
      for (const champ of Interface.champsDemandes(etape)) expect(champ).not.toMatch(interdits);
    }
  });

  it('la fenêtre de remerciement porte le lien de soutien', () => {
    expect(Interface.fenetreDeRemerciement('https://exemple.invalid/soutien').lien).toBe('https://exemple.invalid/soutien');
  });

  it('offre sans avantage par défaut', () => {
    expect(Interface.offreBoutiqueParDefaut()).toBe('sans_avantage');
  });
});
