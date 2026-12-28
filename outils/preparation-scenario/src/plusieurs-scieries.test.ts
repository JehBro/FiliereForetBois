// Le joueur a deux scieries (D-0329 P5) : il choisit laquelle reçoit chaque coupe, et les règle
// l'une après l'autre. Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { scierieDestinataire } from '../../../noyau/src/partie-assemblee/exploitants';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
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
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
function acheter(etat: EtatPartie, scierie: number, { scieurDeDepart = false, aCredit = false } = {}): EtatPartie {
  const { prixDemandeCentimes: prix, pretMaximumCentimes: montant } = partie.scieriesDuBassin(etat)[scierie].aVendre!;
  return demander(etat, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie, prix, pret: aCredit ? { montant, dureeAnnees: 15 } : null, credit: false, scieurDeDepart });
}
// Une liste d'achats vide : seules les offres du joueur comptent.
const sansAchats = (etat: EtatPartie, scierie?: number) =>
  demander(etat, 'consignes', { type: 'regler_consigne', consigne: { code: 'C2', active: true, parametres: { lignes: [] } }, ...(scierie === undefined ? {} : { scierie }) });
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const rangs = (etat: EtatPartie) => partie.mesScieries(etat).map((s) => s.rang);
const sesAchats = (etat: EtatPartie, pour: number) => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur' && v.pour === pour).length;
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

let deux: EtatPartie;
let arrivee: EtatPartie;
beforeAll(() => {
  arrivee = enCaisse(avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat, RICHE);
  deux = acheter(acheter(arrivee, 0), 1);
}, 120_000);

describe('en avoir deux', () => {
  it('elles se suivent dans l\'ordre d\'achat ; on ne rachète pas la sienne', () => {
    expect(rangs(deux)).toEqual([0, 1]);
    expect(partie.situationDuJoueur(deux).scieries).toEqual([0, 1]);
    expect(partie.finances(deux).scieries.map((s) => s.rang)).toEqual([0, 1]);
    expect(partie.refusDeScierie(deux, { type: 'offrir_pour_une_scierie', scierie: 1, prix: 1, pret: null, credit: false, scieurDeDepart: false })).toBe('deja_la_votre');
  });

  it('la trésorerie de départ d\'un scieur ne se touche qu\'une fois', () => {
    const premiere = acheter(arrivee, 0, { scieurDeDepart: true });
    const seconde = acheter(premiere, 1, { scieurDeDepart: true });
    const aides = partie.finances(seconde).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === 'aide_au_depart').map((m) => m.montantCentimes);
    const deLaPremiere = partie.finances(premiere).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === 'aide_au_depart').map((m) => m.montantCentimes);
    expect(deLaPremiere.length).toBe(1);
    expect(aides).toEqual(deLaPremiere);
  });

  it('sans rien régler, les deux achètent, scient et vendent ; aucun bois ni argent ne se perd', () => {
    const plusTard = attendre(deux, 150);
    for (const { mois } of partie.mesScieries(plusTard)) expect(mois.reduce((s, m) => s + m.scieM3, 0)).toBeGreaterThan(0);
    rienNeSePerd(plusTard);
  }, 60_000);
});

describe('choisir la scierie qui reçoit le bois', () => {
  it('avec deux scieries possibles, il faut dire laquelle ; le bois va à celle-là, même plus loin', () => {
    // Réglées avant l'achat, elles n'ont rien acheté d'elles-mêmes.
    const calme = acheter(acheter(sansAchats(arrivee), 0), 1);
    const lot = partie.vueDuMarche(calme).coupes.find((c) => c.essencePrincipale === 'pin_maritime' && c.empechement === null && c.prixDemandeCentimes !== null && c.versMesScieries.length === 2 && c.versMesScieries.every((s) => s.empechement === null))!;
    const [proche, loin] = lot.versMesScieries;
    expect(proche.distanceKm).toBeLessThanOrEqual(loin.distanceKm);
    const offre = { type: 'offrir_pour_une_coupe' as const, lot: lot.lot, prix: lot.prixDemandeCentimes! };
    expect(partie.refusDeCoupe(calme, { ...offre, scierie: null })).toBe('scierie_a_choisir');
    const achats = (e: EtatPartie) => [sesAchats(e, loin.scierie), sesAchats(e, proche.scierie)];
    const [auLoin, auPres] = achats(calme);
    let etat = demander(calme, 'offres_du_joueur', { ...offre, scierie: loin.scierie });
    expect(noms(etat)).toContain('bois_achete');
    expect(achats(etat)).toEqual([auLoin + 1, auPres]);
    // Le vendeur est parti avec son bois : elles ne scient que ce que le joueur achète.
    const scie = (rang: number) => partie.mesScieries(etat).find((s) => s.rang === rang)!.mois.reduce((s, m) => s + m.scieM3, 0);
    const avant = scie(proche.scierie);
    for (let mois = 0; mois < 12 && scie(loin.scierie) === 0; mois++) etat = attendre(etat, 30);
    expect(scie(loin.scierie)).toBeGreaterThan(0);
    expect(scie(proche.scierie)).toBe(avant);
    rienNeSePerd(etat);
  }, 60_000);

  it('quand la scierie choisie n\'est plus à lui, la plus proche des autres reprend le bois', () => {
    const { scieries } = partie.monde();
    const siennes = [scieries[0], scieries[1]];
    const proche = siennes[0].distancesM[5] <= siennes[1].distancesM[5] ? siennes[0] : siennes[1];
    expect(scierieDestinataire(siennes, { unite: 5, pour: 1 })).toBe(scieries[1]);
    expect(scierieDestinataire(siennes, { unite: 5, pour: 3 })).toBe(proche);
    expect(scierieDestinataire(siennes, { unite: 5 })).toBe(proche);
    expect(scierieDestinataire([], { unite: 5 })).toBeNull();
  });
});

describe('les régler l\'une après l\'autre', () => {
  it('une liste d\'achats vide n\'arrête que la scierie réglée', () => {
    const reglee = attendre(sansAchats(deux, 0), 120);
    expect(sesAchats(reglee, 0)).toBe(sesAchats(deux, 0));
    expect(sesAchats(reglee, 1)).toBeGreaterThan(sesAchats(deux, 1));
  }, 60_000);
});

describe('la saisie', () => {
  it('la première achetée part la première, et ne revient pas au joueur', () => {
    let etat = enCaisse(acheter(acheter(arrivee, 1, { aCredit: true }), 0), -100_000);
    for (let jour = 0; jour < 60 && !noms(etat).includes('scierie_saisie'); jour++) etat = attendre(etat, 1);
    const [premiere, seconde] = partie.mesScieries(etat);
    expect(premiere.saisieVendueLe).not.toBeNull();
    expect(seconde.saisieVendueLe).toBeNull();
    const vendue = attendre(etat, 28);
    expect(rangs(vendue)).toEqual([0]);
    const b = partie.bilanMatiere(vendue);
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  }, 60_000);
});
