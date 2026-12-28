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

describe('Offres et prix de la boutique [D-0342]', () => {
  it('abonnement, scénario, région, cosmétique ; crédits seulement avec « avec_credits »', () => {
    const sans = Interface.offresDeLaBoutique('sans_avantage');
    expect(sans).toEqual(expect.arrayContaining(['abonnement', 'scenario', 'region', 'cosmetique']));
    expect(sans).not.toContain('credits');
    expect(Interface.offresDeLaBoutique('avec_credits')).toContain('credits');
  });

  it('les six régions de lancement restent gratuites', () => {
    const lancement = ['bfc', 'grand_est', 'nouvelle_aquitaine', 'auvergne_rhone_alpes', 'occitanie', 'centre_val_de_loire'];
    expect(Interface.regionPayante('occitanie', lancement)).toBe(false);
    expect(Interface.regionPayante('bretagne', lancement)).toBe(true);
  });

  it('prix lus dans prix_boutique : abonnement mensuel 3,99 €, région 7,99 €', () => {
    const prix = { abonnement_mensuel: 3.99, abonnement_annuel: 29.99, scenario: 4.99, region: 7.99, cosmetique: 1.99, credits: 4.99 };
    expect(Interface.prixAffiche('abonnement_mensuel', prix)).toBe(3.99);
    expect(Interface.prixAffiche('region', prix)).toBe(7.99);
  });
});
