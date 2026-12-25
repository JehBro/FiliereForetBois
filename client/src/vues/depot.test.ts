import { describe, expect, it } from 'vitest';
import { emplacementLePlusProche, lignesDeMonDepot, lignesDuProjet, lireLaTaille, phraseDeLAutorisation, phraseDesCamions, reglageDesCamions } from './depot';

const COUTS = { constructionCentimesM3: 1500, entreeCentimesM3: 200, gardeCentimesM3An: 50, sortieCentimesM3: 200 };
const lisible = (texte: string) => texte.replace(/[\u202f\u00a0]/g, ' ');

describe('le dépôt (V5, D-0330)', () => {
  it('le prix suit la taille ; une taille illisible ou trop grande se refuse', () => {
    expect(lisible(lignesDuProjet(COUTS, 1000)[0][1])).toBe('15 000 €');
    expect(lisible(lignesDuProjet(COUTS, null)[0][1])).toBe('15 € par m³ de place');
    expect(lisible(lignesDuProjet(COUTS, null)[2][1])).toBe('0,50 € par m³ et par an');
    expect(lireLaTaille('1 000 m³', 20_000)).toBe(1000);
    for (const refusee of ['', '0', '-5', '20001', '12,5', 'mille']) expect(lireLaTaille(refusee, 20_000)).toBeNull();
  });

  it('au-delà du seuil, l\'attente est annoncée', () => {
    const autorisation = { auDelaDeM3: 1000, mois: 9 };
    expect(lisible(phraseDeLAutorisation(autorisation, 1000))).toContain('ouvre tout de suite');
    expect(phraseDeLAutorisation(autorisation, 1001)).toContain('ouvrira dans 9 mois');
  });

  it('dit où vont les camions, selon la consigne et la scierie', () => {
    expect(phraseDesCamions({ enlevements: { priorite: 'plus_anciens', destination: 'scierie' }, aUneScierie: false })).toContain('attend au bord de la route');
    expect(phraseDesCamions({ enlevements: { priorite: 'plus_anciens', destination: 'depot' }, aUneScierie: true })).toContain('se sert au dépôt');
    expect(reglageDesCamions('plus_proches', 'depot').consigne.parametres).toEqual({ priorite: 'plus_proches', destination: 'depot' });
  });

  it('la fiche dit l\'ouverture et le remplissage', () => {
    const depot = { sorte: 'sec' as const, capaciteM3: 1000, volumeM3: 250.4, lieu: { x: 0, y: 0 }, ouvreLe: null, prixPayeCentimes: 1_500_000, kmDeMaScierie: null, bois: [] };
    const fiche = Object.fromEntries(lignesDeMonDepot(depot));
    expect(fiche.Ouverture).toBe('Ouvert');
    expect(lisible(fiche['Bois stocké'])).toBe('250 m³ sur 1 000 m³');
  });

  it('un clic choisit l\'emplacement le plus proche', () => {
    expect(emplacementLePlusProche([{ x: 0, y: 0 }, { x: 100, y: 0 }], { x: 70, y: 10 })).toBe(1);
    expect(emplacementLePlusProche([], { x: 0, y: 0 })).toBeNull();
  });
});
