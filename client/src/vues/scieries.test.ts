import { describe, expect, it } from 'vitest';
import { MESSAGES_DE_REFUS } from './premier-lancement';
import { alerteDuParc, dernierMoisDeSciage, detailDuCout, lignesDesAchats, moisDeProduction, phraseDeLaReponse, phraseDesAchats, phraseDuGoulot, remplissageDuParc, schemaDuFlux, type MaScierie } from './scieries';

const espacesSimples = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');
const date = (mois: number) => ({ annee: 1, mois, jourDuMois: 3 });

const SCIERIE: MaScierie = {
  rang: 2,
  ligne: 'petite_ruban',
  acheteeLe: date(1),
  prixDAchatCentimes: 39_600_000,
  valeurComptableCentimes: 35_000_000,
  flux: { enForetM3: 300, auBordDeLaRouteM3: 60, auParcM3: 12, recuM3: 9.5, sciage: { jour: date(6), prevuM3: 30, scieM3: 12, sciagesM3: 6, connexesM3: 5.5 }, goulot: 'transport' },
  reglages: { seuilDiametreCm: 90, capaciteM3ParJour: 30, joursTravaillesParAn: 250, coutTransformationM3Centimes: 6_000, entretienMensuelCentimes: 166_667, rendements: [{ essence: 'pin_maritime', part: 0.5 }] },
  parc: { capaciteM3: 600, joursDeSciage: 0, bois: [{ essence: 'pin_maritime', volumeM3: 12, plusVieuxJours: 40, declasseM3: 0 }] },
  mois: [
    { mois: date(6), scieM3: 0, sciagesM3: 0, coutM3Centimes: null, prixDeVenteM3Centimes: null },
    { mois: date(5), scieM3: 400, sciagesM3: 200, coutM3Centimes: { bois: 14_000, transformation: 6_000, entretien: 800, connexes: 1_800, total: 19_000 }, prixDeVenteM3Centimes: 24_000 },
  ],
  achats: { lignes: null, boisAPayerCentimes: 0 },
};

describe('l\'écran de la scierie (V4, D-0271)', () => {
  it('le schéma suit le bois, de la forêt à la ligne', () => {
    expect(schemaDuFlux(SCIERIE).map((e) => espacesSimples(e.valeur))).toEqual(['300 m³', '60 m³', '12 m³', '12 m³']);
    expect(espacesSimples(schemaDuFlux(SCIERIE)[1].versLaSuite!)).toBe('9,5 m³ arrivés ce jour');
    expect(phraseDuGoulot(SCIERIE)).toContain('le transport');
  });

  it('une scierie qui n\'a jamais tourné le dit', () => {
    const neuve = { ...SCIERIE, flux: { ...SCIERIE.flux, sciage: null } };
    expect(schemaDuFlux(neuve).at(-1)!.valeur).toBe('À l’arrêt');
  });

  it('le coût de revient se compare au prix de vente ; un mois sans sciage n\'en a pas', () => {
    expect(moisDeProduction(SCIERIE.mois[0]).slice(3)).toEqual(['', '', '']);
    expect(moisDeProduction(SCIERIE.mois[1]).slice(3).map(espacesSimples)).toEqual(['190 €', '240 €', '+50 €']);
    expect(detailDuCout(dernierMoisDeSciage(SCIERIE)!).map(([, v]) => espacesSimples(v))).toEqual(['140 €', '60 €', '8 €', '−18 €', '190 €', '240 €']);
  });

  it('un bois déclassé se signale, un parc trop plein reste à 100 %', () => {
    expect(alerteDuParc(SCIERIE)).toBeNull();
    const attente = { ...SCIERIE, parc: { ...SCIERIE.parc, bois: [{ ...SCIERIE.parc.bois[0], declasseM3: 4 }] } };
    expect(espacesSimples(alerteDuParc(attente)!)).toContain('4 m³');
    expect(remplissageDuParc({ ...SCIERIE, flux: { ...SCIERIE.flux, auParcM3: 700 } })).toBe(1);
  });

  it('sans consigne la scierie achète seule ; avec, l\'écran dit ce qu\'il reste à acheter', () => {
    expect(phraseDesAchats(SCIERIE)).toContain('achète seule');
    const reglee = { ...SCIERIE, achats: { boisAPayerCentimes: 0, lignes: [{ essence: 'pin_maritime', classe: '30', volumeM3ParSemaine: 40, prixMaximalCentimesM3: 9_000, resteM3: -5 }] } };
    expect(lignesDesAchats(reglee)[0].slice(1).map(espacesSimples)).toEqual(['30 cm', '40 m³', '90 €', '0 m³']);
  });

  it('la réponse du vendeur, et une phrase pour chaque refus', () => {
    const aVendre = { prixDemandeCentimes: 1, valeurComptableCentimes: 1, pretMaximumCentimes: 0, dureeDuPretAnnees: [2, 15] as [number, number] };
    const negociation = { jour: date(4), offreCentimes: 30_000_000, contrePropositionCentimes: null };
    expect(phraseDeLaReponse({ ...aVendre, negociation: null })).toBeNull();
    expect(espacesSimples(phraseDeLaReponse({ ...aVendre, negociation })!)).toBe('Votre offre de 300 000 € le 3 avril, année 1 a été refusée.');
    expect(espacesSimples(phraseDeLaReponse({ ...aVendre, negociation: { ...negociation, contrePropositionCentimes: 36_000_000 } })!)).toContain('demande 360 000 €');
    for (const code of ['scierie_inconnue', 'deja_une_scierie', 'vendeur_a_relancer']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});
