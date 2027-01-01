// Le joueur fait lui-même des offres sur des coupes (V7, U-0102, D-0142 à D-0144, D-0273).
// Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeCoupe } from '../../../noyau/src/partie-assemblee/coupes-achetees-par-le-joueur';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesOffresDeCoupe } from '../../../noyau/src/partie-assemblee/offres-de-coupe';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { CoupeEnVente } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 366;
const RICHE = 10_000_000_000;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const offrir = (etat: EtatPartie, lot: number, prix: number) => demander(etat, 'offres_du_joueur', { type: 'offrir_pour_une_coupe', lot, prix, scierie: null });
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const marche = (etat: EtatPartie) => partie.vueDuMarche(etat);
const offres = (etat: EtatPartie) => etat.modules.offres_du_joueur as EtatDesOffresDeCoupe;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enForet = (etat: EtatPartie, unite: number) => (etat.modules.exploitation as { bois: { unite: number; acheteur: string }[] }).bois.some((b) => b.unite === unite && b.acheteur === 'joueur');
// Sa scierie n'achète rien d'elle-même : seules les offres du joueur comptent.
const sansAchatsAutomatiques = (etat: EtatPartie) => demander(etat, 'consignes', { type: 'regler_consigne', consigne: { code: 'C2', active: true, parametres: { lignes: [] } } });

let arrivee: EtatPartie;
let scieur: EtatPartie;
beforeAll(() => {
  arrivee = enCaisse(avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat, RICHE);
  const scierie = partie.scieriesDuBassin(arrivee).find((s) => s.ligne === 'petite_ruban')!;
  scieur = demander(sansAchatsAutomatiques(arrivee), 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: scierie.rang, prix: scierie.aVendre!.prixDemandeCentimes * 2, pret: null, credit: false, scieurDeDepart: false });
  expect(partie.mesScieries(scieur)).toHaveLength(1);
}, 120_000);

const achetable = (c: CoupeEnVente) => c.empechement === null;
const lotDe = (etat: EtatPartie, garde: (c: CoupeEnVente) => boolean) => marche(etat).coupes.find((c) => achetable(c) && garde(c))!;
const enSeance = (c: CoupeEnVente) => c.seanceLe !== null;
const aPrixDemande = (c: CoupeEnVente) => c.prixDemandeCentimes !== null;
const jusquaLaSeance = (etat: EtatPartie, lot: CoupeEnVente) => attendre(etat, lot.seanceLe! - etat.jourCourant + 1);

describe('faire une offre sur une coupe', () => {
  it('elle est permise même sans scierie ; une demande illisible ou trop tardive est refusée', () => {
    const { lot } = marche(arrivee).coupes[0];
    expect(partie.refusDeCoupe(arrivee, { type: 'offrir_pour_une_coupe', lot, prix: 100, scierie: null })).toBeNull();
    expect(partie.refusDeCoupe(scieur, { type: 'offrir_pour_une_coupe', lot: 999_999, prix: 100, scierie: null })).toBe('coupe_plus_a_vendre');
    expect(lireCommandeDeCoupe({ type: 'offrir_pour_une_coupe', lot: 3, prix: -5, scierie: null })).toBeNull();
    expect(lireCommandeDeCoupe({ type: 'offrir_pour_une_coupe', lot: 3, prix: 5, acheteur: 'autre' })).toEqual({ type: 'offrir_pour_une_coupe', lot: 3, prix: 5, scierie: null });
  });

  it('en séance, l’offre attend son jour, puis la plus haute l’emporte', () => {
    const lot = lotDe(scieur, enSeance);
    const offerte = offrir(scieur, lot.lot, lot.valeurAuCoursCentimes * 5);
    expect(marche(offerte).coupes.find((c) => c.lot === lot.lot)!.offreCentimes).toBe(lot.valeurAuCoursCentimes * 5);
    expect(marche(offerte).disponibleCentimes).toBe(marche(attendre(scieur, 1)).disponibleCentimes - lot.valeurAuCoursCentimes * 5);
    const apres = jusquaLaSeance(offerte, lot);
    expect(noms(apres)).toContain('bois_achete');
    expect(enForet(apres, lot.unite)).toBe(true);
    const juge = marche(apres).derniereSeance!.lots.find((l) => l.unite === lot.unite)!;
    expect(juge).toMatchObject({ gagne: true, prixCentimes: lot.valeurAuCoursCentimes * 5, offreDuJoueurCentimes: lot.valeurAuCoursCentimes * 5 });
    expect(offres(attendre(apres, 1)).offres).toEqual([]);
    expect(noms(attendre(apres, 1))).not.toContain('offre_de_coupe_perdue');
    expect(partie.situationDuJoueur(apres).objectifsAtteints).toEqual(expect.arrayContaining(['acheter_lot_de_grumes', 'acheter_coupe_sur_pied']));
  });

  it('une offre trop basse est perdue, son argent se libère le lendemain', () => {
    const lot = lotDe(scieur, enSeance);
    const apres = jusquaLaSeance(offrir(scieur, lot.lot, 100), lot);
    expect(noms(apres)).not.toContain('bois_achete');
    const lendemain = attendre(apres, 1);
    expect(noms(lendemain)).toContain('offre_de_coupe_perdue');
    expect(offres(lendemain).offres).toEqual([]);
  });

  it('de gré à gré, le prix demandé suffit, un prix dérisoire est refusé net', () => {
    const lot = lotDe(scieur, aPrixDemande);
    const achete = offrir(scieur, lot.lot, lot.prixDemandeCentimes!);
    expect(noms(achete)).toEqual(expect.arrayContaining(['offre_de_coupe_acceptee', 'bois_achete']));
    expect(marche(achete).coupes.some((c) => c.lot === lot.lot)).toBe(false);
    const refusee = offrir(scieur, lot.lot, 100);
    expect(noms(refusee)).toContain('offre_de_coupe_refusee');
    expect(partie.refusDeCoupe(refusee, { type: 'offrir_pour_une_coupe', lot: lot.lot, prix: lot.prixDemandeCentimes!, scierie: null })).toBe('vendeur_a_relancer');
  });

  it('un peu sous le prix demandé, le vendeur contre-propose, et tient sa parole', () => {
    const unPeuSous = (c: CoupeEnVente) => offrir(scieur, c.lot, Math.round(c.prixDemandeCentimes! * 0.98));
    // Un vendeur accommodant accepte aussitôt : il faut en trouver un qui négocie.
    const lot = lotDe(scieur, (c) => aPrixDemande(c) && offres(unPeuSous(c)).negociations.length > 0);
    const etat = unPeuSous(lot);
    const { contreProposition } = offres(etat).negociations[0];
    expect(contreProposition).toBeGreaterThan(lot.prixDemandeCentimes! * 0.98);
    expect(contreProposition).toBeLessThanOrEqual(lot.prixDemandeCentimes!);
    expect(noms(offrir(etat, lot.lot, contreProposition!))).toContain('bois_achete');
  });

  it('on n’offre pas plus que ce qu’on peut payer, offres en attente comprises', () => {
    const [un, deux] = marche(scieur).coupes.filter((c) => achetable(c) && enSeance(c));
    const { disponibleCentimes } = marche(scieur);
    const engage = offrir(scieur, un.lot, disponibleCentimes);
    expect(partie.refusDeCoupe(engage, { type: 'offrir_pour_une_coupe', lot: deux.lot, prix: marche(engage).disponibleCentimes + 1, scierie: null })).toBe('tresorerie_insuffisante');
    // Une nouvelle offre remplace l'ancienne.
    expect(partie.refusDeCoupe(engage, { type: 'offrir_pour_une_coupe', lot: un.lot, prix: disponibleCentimes - 200_000, scierie: null })).toBeNull();
  });
});

describe('ce que montre le marché', () => {
  it('douze séances, dont les grandes ; chaque coupe a sa séance ou son vendeur', () => {
    const { seances, coupes, releves, jour } = marche(scieur);
    expect(seances).toHaveLength(12);
    expect(seances.filter((s) => s.grande).length).toBeGreaterThan(0);
    expect(coupes.length).toBeGreaterThan(0);
    expect(releves.length).toBeGreaterThan(12);
    expect(releves[releves.length - 1].jour).toBe(jour);
    for (const c of coupes) expect(c.bois.reduce((s, b) => s + b.aScierM3 + b.industrieM3, 0)).toBeCloseTo(c.volumeM3, 0);
  });

  it('le prix de retrait d’un lot de séance n’est jamais montré', () => {
    for (const c of marche(scieur).coupes.filter(enSeance)) expect(c.prixDemandeCentimes).toBeNull();
  });

  it('rien ne se perd après une année d’offres', () => {
    let etat = scieur;
    for (let mois = 0; mois < 12; mois++) {
      const lot = lotDe(etat, (c) => enSeance(c) || aPrixDemande(c));
      etat = attendre(lot === undefined ? etat : offrir(etat, lot.lot, Math.round(lot.valeurAuCoursCentimes * 1.1)), 30);
    }
    const a = partie.bilanArgent(etat);
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
    const b = partie.bilanMatiere(etat);
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
    expect((etat.modules.marche as EtatDuMarche).ventes.some((v) => v.acheteur === 'joueur')).toBe(true);
  });
});
