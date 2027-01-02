import { describe, expect, it } from 'vitest';
import {
  boisDeLaCoupe, canalDe, coursDesSciages, coursDuBoisSurPied, detailDeLaCoupe, filtrerLesCoupes, ligneDeLaCoupe, ligneDeMonBois, ligneDuResultat, lignesDesSeances, lignesDuCertificat, nomDeLaCoupe, phraseDuResultat, reponseDuVendeur, seVendHorsDuBassin, type Coupe, type FiltreDeCoupes, type Marche, type MonBois,
} from './marche';
import { MESSAGES_DE_REFUS } from './premier-lancement';

const jour = (mois: number, jourDuMois = 1, annee = 2) => ({ annee, mois, jourDuMois });
const COUPE: Coupe = {
  lot: 1, unite: 11, essencePrincipale: 'douglas', volumeM3: 200, bois: [{ essence: 'douglas', aScierM3: 150, industrieM3: 50 }], parDiametre: null, foretPublique: false, mortsLe: null,
  exploitationM3Centimes: 2_000, versMesScieries: [{ scierie: 0, distanceKm: 12.4, transportM3Centimes: 900, empechement: null }], valeurAuCoursCentimes: 1_234_500, seanceLe: null, prixDemandeCentimes: 1_300_000, offreCentimes: null, negociation: null, empechement: null,
};
const enSeance = { ...COUPE, lot: 2, prixDemandeCentimes: null, seanceLe: jour(3, 5), essencePrincipale: 'hetre', volumeM3: 80 };
const TOUTES: FiltreDeCoupes = { canal: null, essence: null, pourMaScierie: false, mesOffres: false };
const marche = (change: Partial<Marche>): Marche => ({
  jour: jour(2), disponibleCentimes: 0, releves: [], departSurPied: {}, industrie: [], seances: [], joursDePublication: 30, coupes: [], monBois: [], aUneScierie: true, contrats: [], contratsPossibles: [], reglesDesContrats: { dureesAnnees: [1, 2, 3], penaliteEnPart: 0.1, revisionEnMois: 6 }, derniereSeance: null, lotsEnAttente: [], contratEnAttente: false,
  certificat: { jusquAu: null, arrete: false, chiffreDAffairesBoisCentimes: 0, cotisationCentimes: 10_000, auditCentimes: 50_000, enAttente: false }, ...change,
});
const brut = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');

describe('les prix (D-0273 point 6)', () => {
  it('le cours du jour et son évolution sur un an, pas depuis le début', () => {
    const releves = [100, ...Array(12).fill(200), 220].map((euros) => ({ jour: jour(1), surPied: { chene: euros * 100 }, sciages: { emballage: euros / 100 } }));
    const [chene] = coursDuBoisSurPied(marche({ releves, departSurPied: { chene: 10_000 } }));
    expect([chene.nom, ...chene.ligne].map(brut)).toEqual(['Chêne', '220 €', '+10 %']);
    expect(coursDesSciages(marche({ releves })).find((c) => c.cle === 'emballage')!.ligne[0]).toBe('220');
  });

  it('une famille de sciages que personne n’a encore jugée vaut 100', () => {
    const cours = coursDesSciages(marche({ releves: [{ jour: jour(1), surPied: {}, sciages: {} }] }));
    expect(cours.every((c) => c.ligne[0] === '100')).toBe(true);
  });
});

describe('les coupes à vendre', () => {
  it('dit comment chacune se vend', () => {
    expect(canalDe(COUPE)).toBe('Gré à gré');
    expect(canalDe(enSeance)).toBe('Séance du 5 mars, année 2');
    expect(canalDe({ ...COUPE, prixDemandeCentimes: null })).toBe('Gré à gré, sans prix fixé');
  });

  it('les lots d’une même parcelle sont numérotés', () => {
    const jumeau = { ...COUPE, lot: 7 };
    expect(nomDeLaCoupe(jumeau, [jumeau, COUPE])).toBe('Parcelle 12, lot 2');
    expect(nomDeLaCoupe(COUPE, [COUPE])).toBe('Parcelle 12');
  });

  it('se filtrent et se trient', () => {
    const impossible = { ...COUPE, lot: 3, empechement: 'bois_inadapte' as const, offreCentimes: 5 };
    const lots = [enSeance, impossible, COUPE];
    const numeros = (filtre: Partial<FiltreDeCoupes>, tri: Parameters<typeof filtrerLesCoupes>[2] = 'date') => filtrerLesCoupes(lots, { ...TOUTES, ...filtre }, tri).map((c) => c.lot);
    expect(numeros({})).toEqual([1, 3, 2]);
    expect(numeros({}, 'essence')).toEqual([1, 3, 2]);
    expect(numeros({ canal: 'seance' })).toEqual([2]);
    expect(numeros({ essence: 'douglas', pourMaScierie: true })).toEqual([1]);
    expect(numeros({ mesOffres: true })).toEqual([3]);
  });

  it('la ligne et le détail portent volume, prix et frais à venir', () => {
    expect(ligneDeLaCoupe(COUPE).map(brut)).toEqual(['Douglas', 'Gré à gré', '', '200 m³', '12 000 €', '12 km']);
    expect(ligneDeLaCoupe({ ...COUPE, versMesScieries: [] })).toHaveLength(5);
    const detail = Object.fromEntries(detailDeLaCoupe(COUPE).map(([nom, valeur]) => [nom, brut(valeur)]));
    expect(detail['Prix demandé']).toBe('13 000 €, soit 65 € par m³');
    expect(detail['Coupe et débardage']).toBe('environ 4 000 €, soit 20 € par m³');
    expect(boisDeLaCoupe(COUPE)[0].map(brut)).toEqual(['Douglas', '150 m³', '50 m³']);
  });

  it('un lot de séance ne montre aucun prix de vendeur', () => {
    expect(detailDeLaCoupe(enSeance).map(([nom]) => nom)).not.toContain('Prix demandé');
  });

  it('rappelle où en est l’offre du joueur', () => {
    expect(reponseDuVendeur(COUPE)).toBeNull();
    expect(brut(reponseDuVendeur({ ...enSeance, offreCentimes: 900_000 })!)).toContain('9 000 € attend la séance');
    const negociation = { jour: jour(2, 3), offreCentimes: 1_000_000, contrePropositionCentimes: null, relancePossibleLe: jour(3, 5) };
    expect(brut(reponseDuVendeur({ ...COUPE, negociation })!)).toBe('Votre offre de 10 000 € le 3 février, année 2 a été refusée. Vous pourrez en refaire une le 5 mars, année 2.');
    expect(brut(reponseDuVendeur({ ...COUPE, negociation: { ...negociation, contrePropositionCentimes: 1_250_000, relancePossibleLe: null } })!)).toContain('le vendeur demande 12 500 €');
  });

  it('chaque refus a sa phrase', () => {
    for (const code of ['coupe_plus_a_vendre', 'rien_a_vendre', 'scierie_saisie', 'bois_inadapte']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});

describe('les séances (D-0144)', () => {
  it('le calendrier dit les grandes ventes et le catalogue connu', () => {
    const lignes = lignesDesSeances(marche({ seances: [{ jour: jour(3), grande: true, lots: 2 }, { jour: jour(4), grande: false, lots: 0 }] }));
    expect(lignes).toEqual([['1er mars, année 2', 'Grande vente, avec les forêts publiques', '2 coupes'], ['1er avril, année 2', 'Vente du mois', 'catalogue à venir']]);
  });

  it('le résultat montre le prix gagnant et le nombre d’offres', () => {
    const lot = { unite: 3, essence: 'chene_rouvre', volumeM3: 50, prixCentimes: 500_000, offres: 3, gagne: false, offreDuJoueurCentimes: 400_000 };
    expect(ligneDuResultat(lot).map(brut)).toEqual(['Chêne rouvre', 'Perdue à 4 000 €', '50 m³', '3', '5 000 €', '100 €']);
    expect(ligneDuResultat({ ...lot, prixCentimes: null, offres: 0 })[4]).toBe('Invendue');
    expect(phraseDuResultat({ jour: jour(1), lots: [lot, { ...lot, prixCentimes: null, offres: 0 }] })).toBe('1 coupe vendue sur 2, 1,5 offre par coupe en moyenne.');
  });
});

describe('mon bois coupé, hors du bassin (D-0382 P3)', () => {
  const bois = { essence: 'epicea', qualite: 'Q2', volumeM3: 100, prixAuxScieriesCentimes: 500_000, prixALIndustrieCentimes: 300_000, horsDuBassin: { volumeM3: 100, recetteCentimes: 400_000 } } as MonBois;

  it('donne les trois prix, et dit la part qui peut partir', () => {
    expect(ligneDeMonBois(bois).map(brut)).toEqual(['100 m³', '5 000 €, soit 50 € par m³', '3 000 €, soit 30 € par m³', '4 000 €, soit 40 € par m³']);
    expect(brut(ligneDeMonBois({ ...bois, horsDuBassin: { volumeM3: 50, recetteCentimes: 200_000 } })[3])).toBe('2 000 €, soit 40 € par m³, pour 50 m³ qui peuvent partir');
  });

  it('dit pourquoi il ne se vend pas', () => {
    expect(ligneDeMonBois({ ...bois, prixAuxScieriesCentimes: null })[1]).toBe('Réservé à votre scierie');
    const bloque = { ...bois, horsDuBassin: { volumeM3: 0, recetteCentimes: 0 } };
    const tropCher = { ...bois, horsDuBassin: { volumeM3: 100, recetteCentimes: -1_000 } };
    expect([bloque, tropCher].map((b) => ligneDeMonBois(b)[3])).toEqual(['Bloqué sur une piste par la période humide', 'Le transport coûte plus que le bois']);
    expect([bois, bloque, tropCher].map(seVendHorsDuBassin)).toEqual([true, false, false]);
  });
});

describe('la certification de l\'entreprise (U-0137, D-0365)', () => {
  it('dit ce qu\'il faut payer, puis jusqu\'à quand le bois acheté garde son label', () => {
    const { certificat } = marche({});
    expect(lignesDuCertificat(certificat).at(-1)![0]).toBe('À payer pour un an');
    expect(lignesDuCertificat(certificat).at(-1)![1]).toContain('600');
    expect(lignesDuCertificat({ ...certificat, jusquAu: jour(4) })[0][0]).toContain('prochain paiement');
    expect(lignesDuCertificat({ ...certificat, jusquAu: jour(4), arrete: true })[0][0]).toBe('Certifiée jusqu’au');
  });
});
