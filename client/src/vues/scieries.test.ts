import { describe, expect, it } from 'vitest';
import { MESSAGES_DE_REFUS } from './premier-lancement';
import { ageEnClair, alerteDeSaisie, alerteDuParc, dernierMoisDeSciage, detailDuCout, etatDeLaCommande, etatDeLaScierie, grumesAEnvoyer, intituleDuCredit, ligneDeLaCommande, lignesDesAchats, moisDeProduction, phraseDeLaDestination, phraseDeLaReponse, phraseDesAchats, phraseDuBoisDuDehors, phraseDesEncheres, phraseDesRetards, phraseDuBesoinDeTresorerie, phraseDuGoulot, phrasesDeLaLigneNeuve, remplissageDuParc, schemaDuFlux, type MaScierie, type ScierieDuBassin } from './scieries';

const espacesSimples = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');
const date = (mois: number) => ({ annee: 1, mois, jourDuMois: 3 });

const SCIERIE: MaScierie = {
  rang: 2,
  ligne: 'petite_ruban',
  acheteeLe: date(1),
  ageDeLaLigneAnnees: 7,
  saisieVendueLe: null,
  prixDAchatCentimes: 39_600_000,
  valeurComptableCentimes: 35_000_000,
  flux: { enForetM3: 300, auBordDeLaRouteM3: 60, auParcM3: 12, recuM3: 9.5, sciage: { jour: date(6), prevuM3: 30, scieM3: 12, sciagesM3: 6, connexesM3: 5.5 }, goulot: 'transport' },
  ligneNeuve: { prixCentimes: 90_000_000, pretMaximumCentimes: 60_000_000, dureeDuPretAnnees: [2, 15], capaciteM3ParJour: 33, entretienMensuelCentimes: 100_000 },
  reglages: { seuilDiametreCm: 90, capaciteM3ParJour: 30, joursTravaillesParAn: 250, coutTransformationM3Centimes: 6_000, salairesMensuelsCentimes: 500_000, entretienMensuelCentimes: 166_667, rendements: [{ essence: 'pin_maritime', part: 0.5 }] },
  parc: { capaciteM3: 600, joursDeSciage: 0, bois: [{ essence: 'pin_maritime', volumeM3: 12, plusVieuxJours: 40, declasseM3: 0 }], tris: [{ essence: 'pin_maritime', classe: '55', volumeM3: 8, partVers: null }, { essence: 'pin_maritime', classe: null, volumeM3: 4, partVers: 0 }] },
  autresScieries: [{ rang: 0, ligne: 'moyenne', seuilDiametreCm: 70, distanceKm: 24.4, voyageCentimes: 32_000 }],
  mois: [
    { mois: date(6), scieM3: 0, sciagesM3: 0, certifiesM3: 0, coutM3Centimes: null, prixDeVenteM3Centimes: null },
    { mois: date(5), scieM3: 400, sciagesM3: 200, certifiesM3: 0, coutM3Centimes: { bois: 14_000, transformation: 5_000, salaires: 1_000, entretien: 800, connexes: 1_800, total: 19_000 }, prixDeVenteM3Centimes: 24_000 },
  ],
  carnet: {
    propositions: [], retardsRecents: 1, penaliteEnPart: 0.1, memoireDesRetardsMois: 6,
    reglages: { accepterCeQuiTient: false, garderEnStock: true }, enStockM3: 32, capaciteM3: 400, sechoirs: { cellules: 1, capaciteM3: 250, occupeM3: 40 }, decoteComptant: 0.05,
    stock: [{ famille: 'construction', essence: 'pin_maritime', certifie: false, volumeM3: 20 }],
    acceptees: [{ id: 1, famille: 'construction', essence: 'pin_maritime', certifie: false, volumeM3: 30, pretM3: 12, prixM3Centimes: 24_000, echeanceLe: date(7), retardPossible: true }],
  },
  achats: { lignes: null, boisAPayerCentimes: 0, horsDuBassin: { acheteM3: 120, maximumM3: 4_000 } },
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
    expect(moisDeProduction(SCIERIE.mois[0]).slice(4)).toEqual(['', '', '']);
    expect(moisDeProduction(SCIERIE.mois[1]).slice(4).map(espacesSimples)).toEqual(['190 €', '240 €', '+50 €']);
    expect(detailDuCout(dernierMoisDeSciage(SCIERIE)!).map(([, v]) => espacesSimples(v))).toEqual(['140 €', '50 €', '10 €', '8 €', '−18 €', '190 €', '240 €']);
  });

  it('un bois déclassé se signale, un parc trop plein reste à 100 %', () => {
    expect(alerteDuParc(SCIERIE)).toBeNull();
    const attente = { ...SCIERIE, parc: { ...SCIERIE.parc, bois: [{ ...SCIERIE.parc.bois[0], declasseM3: 4 }] } };
    expect(espacesSimples(alerteDuParc(attente)!)).toContain('4 m³');
    expect(remplissageDuParc({ ...SCIERIE, flux: { ...SCIERIE.flux, auParcM3: 700 } })).toBe(1);
  });

  it('les grumes à envoyer à une autre de ses scieries, triées par diamètre (D-0341)', () => {
    const [aEnvoyer, enPartance] = grumesAEnvoyer(SCIERIE);
    expect(aEnvoyer.texte.slice(1).map(espacesSimples)).toEqual(['55 cm', '8 m³']);
    expect(aEnvoyer.enPartance).toBeNull();
    expect(enPartance.texte[1]).toBe('inconnu');
    expect(enPartance.enPartance).toBe('Attend un camion pour la scierie 1');
    expect(espacesSimples(phraseDeLaDestination(SCIERIE.autresScieries[0]))).toBe('Scierie 1 : scierie moyenne, bois de 70 cm au plus, à 24 km. Un camion coûte environ 320 €.');
  });

  it('le carnet dit où en est chaque commande, et ce que coûte un retard (D-0338)', () => {
    const [commande] = SCIERIE.carnet.acceptees;
    expect(ligneDeLaCommande(commande).map(espacesSimples)).toEqual(['Pin maritime, construction', '30 m³', '240 €', '3 juillet, année 1']);
    expect(espacesSimples(etatDeLaCommande(commande))).toBe('12 m³ prêts sur 30 m³, retard possible');
    expect(phraseDesRetards(SCIERIE)).toContain('10 % de la valeur de ce qui manque');
    expect(phraseDesRetards(SCIERIE)).toContain('Vous avez eu 1 retard ');
  });

  it('sans consigne la scierie achète seule ; avec, l\'écran dit ce qu\'il reste à acheter', () => {
    expect(phraseDesAchats(SCIERIE)).toContain('achète seule');
    const reglee = { ...SCIERIE, achats: { ...SCIERIE.achats, lignes: [{ essence: 'pin_maritime', classe: '30', volumeM3ParSemaine: 40, prixMaximalCentimesM3: 9_000, resteM3: -5 }] } };
    expect(espacesSimples(phraseDuBoisDuDehors(SCIERIE))).toContain('de l’extérieur, transport compris dans le prix. Depuis le 1er janvier : 120 m³, sur 4 000 m³ au plus');
    expect(phraseDuBoisDuDehors(reglee)).toContain('que dans le bassin');
    expect(lignesDesAchats(reglee)[0].slice(1).map(espacesSimples)).toEqual(['30 cm', '40 m³', '90 €', '0 m³']);
  });

  it('la réponse du vendeur, et une phrase pour chaque refus', () => {
    const aVendre = { prixDemandeCentimes: 1, valeurComptableCentimes: 1, pretMaximumCentimes: 0, dureeDuPretAnnees: [2, 15] as [number, number], achatsDeBoisMensuelsCentimes: 1_500_000, creditDeTresorerie: { montantCentimes: 3_000_000, mois: 12 } };
    const negociation = { jour: date(4), offreCentimes: 30_000_000, contrePropositionCentimes: null };
    expect(phraseDeLaReponse({ ...aVendre, negociation: null })).toBeNull();
    expect(espacesSimples(phraseDeLaReponse({ ...aVendre, negociation })!)).toBe('Votre offre de 300 000 € le 3 avril, année 1 a été refusée.');
    expect(espacesSimples(phraseDeLaReponse({ ...aVendre, negociation: { ...negociation, contrePropositionCentimes: 36_000_000 } })!)).toContain('demande 360 000 €');
    for (const code of ['scierie_inconnue', 'deja_la_votre', 'scierie_a_choisir', 'vendeur_a_relancer']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });

  it('avant l\'achat, l\'écran prévient du besoin de trésorerie et propose le crédit (D-0314)', () => {
    const aVendre = { prixDemandeCentimes: 1, valeurComptableCentimes: 1, pretMaximumCentimes: 0, dureeDuPretAnnees: [2, 15] as [number, number], negociation: null, achatsDeBoisMensuelsCentimes: 1_500_000, creditDeTresorerie: { montantCentimes: 3_000_000, mois: 12 } };
    expect(espacesSimples(phraseDuBesoinDeTresorerie(aVendre))).toContain('environ 15 000 € de bois par mois');
    expect(phraseDuBesoinDeTresorerie({ ...aVendre, achatsDeBoisMensuelsCentimes: 0 })).toContain('n’a pas acheté de bois');
    expect(espacesSimples(intituleDuCredit(aVendre))).toBe('Prendre aussi un crédit de trésorerie de 30 000 €, à rembourser en 12 mois');
  });

  it('une ligne neuve se compare à celle d’aujourd’hui (U-0070)', () => {
    const [chiffres] = phrasesDeLaLigneNeuve(SCIERIE).map(espacesSimples);
    expect(chiffres).toContain('coûte 900 000 €');
    expect(chiffres).toMatch(/jusqu’à 33 m³ de bois par jour, contre 30 m³ aujourd’hui/);
    expect(chiffres).toMatch(/1 000 € d’entretien par mois, contre 1 66/);
  });

  it('une scierie aux enchères, fermée ou saisie le dit (D-0315, D-0316)', () => {
    const encheres = { motif: 'depart_sans_repreneur', clotureLe: date(2), offreCentimes: null } as const;
    const scierie: ScierieDuBassin = { rang: 1, ligne: 'petite_ruban', ageDeLaLigneAnnees: 12, capaciteM3ParJour: 30, seuilDiametreCm: 90, cellulesDeSechoir: 1, exigeDuCertifie: false, fermee: false, encheres, aVendre: null };
    expect(etatDeLaScierie(scierie)).toBe('Aux enchères');
    expect(etatDeLaScierie({ ...scierie, encheres: null, fermee: true })).toBe('Fermée');
    expect(phraseDesEncheres(encheres)).toContain('sans offre, elle fermera. Les enchères se terminent le 3 février, année 1.');
    expect(espacesSimples(phraseDesEncheres({ ...encheres, motif: 'saisie', offreCentimes: 200_000 }))).toContain('Vous avez proposé 2 000 €.');
    expect(alerteDeSaisie(SCIERIE)).toBeNull();
    expect(alerteDeSaisie({ saisieVendueLe: date(2) })).toContain('la vend aux enchères le 3 février');
    expect([0.4, 1, 7.9].map(ageEnClair)).toEqual(['Moins d’un an', '1 an', '7 ans']);
  });
});
