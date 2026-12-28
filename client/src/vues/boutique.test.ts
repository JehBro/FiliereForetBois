import { describe, expect, it } from 'vitest';
import { fenetreDeRemerciement, formulesDuProduit, prixAffiche, produitsDeLaBoutique, type Boutique } from './boutique';

const BOUTIQUE: Boutique = { offre: 'sans_avantage', prixEuros: { scenario: 3.5, region: null, abonnement_mensuel: 2 }, lienSoutien: null };
const brut = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');

describe('la boutique (D-0312)', () => {
  it('ne vend des crédits de jeu que si le réglage le dit', () => {
    expect(produitsDeLaBoutique(BOUTIQUE)).toEqual(['scenario', 'region', 'cosmetique', 'abonnement']);
    expect(produitsDeLaBoutique({ ...BOUTIQUE, offre: 'avec_credits' })).toContain('credits');
  });

  it('l’abonnement est au mois ou à l’année, le reste s’achète une fois', () => {
    expect(formulesDuProduit('abonnement')).toEqual(['mensuel', 'annuel']);
    expect(formulesDuProduit('region')).toEqual(['ponctuel']);
  });

  it('un prix qui manque est dit, jamais inventé', () => {
    expect(brut(prixAffiche(BOUTIQUE, 'scenario', 'ponctuel'))).toBe('3,50 €');
    expect(brut(prixAffiche(BOUTIQUE, 'abonnement', 'mensuel'))).toBe('2,00 € par mois');
    expect(prixAffiche(BOUTIQUE, 'region', 'ponctuel')).toBe('prix pas encore fixé');
    expect(prixAffiche(BOUTIQUE, 'abonnement', 'annuel')).toBe('prix pas encore fixé');
  });

  it('sans adresse de soutien, la dernière fenêtre remercie sans promettre de lien', () => {
    expect(fenetreDeRemerciement(null)).toEqual({ texte: 'Merci d’être allé jusqu’ici : pour l’instant le jeu est 100 % gratuit.', lien: null });
  });
});
