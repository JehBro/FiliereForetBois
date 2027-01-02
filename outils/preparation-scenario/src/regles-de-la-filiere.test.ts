// Impôt sur les bénéfices, acheteurs d'industrie, besoin d'argent, coupe jamais commencée et
// dégagement dans la partie complète (D-0292 P1, D-0293 P4, P6, P7, P9, P11, D-0327).
// Tests du développeur : chaque règle est poussée à l'extrême, puis on compte.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesBots } from '../../../noyau/src/partie-assemblee/bots';
import { volumeTotal } from '../../../noyau/src/partie-assemblee/coupes';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { estSonAnniversaire } from '../../../noyau/src/partie-assemblee/exploitants';
import type { EtatDesImpots } from '../../../noyau/src/partie-assemblee/impots-de-la-partie';
import type { EtatDuMarche, LotSurPied } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie, Poste } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { creerVendeursDeCoupes } from '../../../noyau/src/partie-assemblee/vendeurs-de-coupes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'auvergne_rhone_alpes', 10_000);

function monter(valeurs: object) {
  const p = { ...COMPLETS, valeurs: { ...COMPLETS.valeurs, ...valeurs } };
  const partie = assemblerLaPartie(() => bassin, p);
  return {
    partie,
    jusquA: (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour, p).etat,
    demander: (etat: EtatPartie, module: string, commande: object) =>
      avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat,
  };
}
type Partie = ReturnType<typeof monter>['partie'];
const exploitation = (etat: EtatPartie) => etat.modules.exploitation as EtatDeLExploitation;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const economie = (etat: EtatPartie) => etat.modules.economie as EtatDeLEconomie;
const noms = (partie: Partie, etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const verse = (etat: EtatPartie, poste: Poste) => economie(etat).mouvements.parMois.filter((m) => m.poste === poste).reduce((s, m) => s + m.montant, 0);
const enCaisse = (partie: Partie, etat: EtatPartie, montant: number): EtatPartie => {
  const { soldes, fluxExterieurs, ...reste } = economie(etat);
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...reste, fluxExterieurs: fluxExterieurs + montant - soldes[rang], soldes: soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
function rienNeSePerd(partie: Partie, etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

describe('les acheteurs d’industrie (D-0293 P4)', () => {
  it('achètent aussi des lots sur pied où le bois à scier est minoritaire, jamais les autres (D-0359 P1)', () => {
    const { partie, jusquA } = monter({});
    const { industriels } = partie.monde();
    const lots = new Map<number, number>();
    const partAScier = (lot: LotSurPied) => volumeTotal(lot.composants.filter((c) => c.usage === 'sciage')) / volumeTotal(lot.composants);
    const achetes = new Set<number>();
    let etat = partie.nouvellePartie(1);
    // Deux ans : ces lots mixtes sont rares dans le petit bassin d'essai.
    for (let jour = 7; jour <= 2 * UN_AN; jour += 7) {
      etat = jusquA(etat, jour);
      const { lots: enVente, ventes } = marche(etat);
      for (const lot of enVente) lots.set(lot.id, partAScier(lot));
      for (const v of ventes) if (industriels.includes(v.acheteur) && lots.has(v.lot)) achetes.add(v.lot);
    }
    const parts = [...achetes].map((id) => lots.get(id)!);
    expect(parts.some((part) => part > 0)).toBe(true);
    expect(Math.max(...parts)).toBeLessThanOrEqual(0.5);
  }, 60_000);

  it('prennent tout tant que leur capacité dépasse la récolte habituelle', () => {
    const { partie, jusquA } = monter({});
    const etat = jusquA(partie.nouvellePartie(1), UN_AN + 40);
    const { debouches, enAttente } = exploitation(etat);
    expect(debouches.partDeLIndustrie).toBeGreaterThan(0);
    expect(debouches.partDeLIndustrie).toBeLessThan(1);
    expect(debouches.resteDuMois).toHaveLength(partie.monde().industriels.length);
    expect(enAttente).toEqual([]);
  }, 60_000);

  it('pleins, ils laissent le bois au bord des routes et n’achètent plus de coupes ; rien ne se perd', () => {
    const { partie, jusquA } = monter({ marge_capacite_acheteurs_industrie: -0.93 });
    const unAn = jusquA(partie.nouvellePartie(1), UN_AN);
    const etat = jusquA(unAn, UN_AN + 200);
    const attend = exploitation(etat).enAttente.reduce((s, b) => s + versM3(b.volume), 0);
    expect(attend).toBeGreaterThan(0);
    const annee = versM3(exploitation(unAn).consommeParLIndustrie);
    expect(versM3(exploitation(etat).consommeParLIndustrie) - annee).toBeLessThan(annee * 0.4);
    rienNeSePerd(partie, etat);
  }, 60_000);
});

describe('un besoin d’argent (D-0290 P5, D-0293 P6)', () => {
  it('ne touche que les petits propriétaires et s’arrête à leur prochaine vente', () => {
    const { partie, jusquA } = monter({ probabilite_besoin_argent_an: 1 });
    const debut = jusquA(partie.nouvellePartie(1), 1);
    const { besoinsDArgent } = debut.modules.bots as EtatDesBots;
    const archetypes = new Map(partie.monde().unites.map((u) => [u.proprietaire.id, u.proprietaire.archetype]));
    expect(Object.keys(besoinsDArgent).length).toBeGreaterThan(100);
    expect(new Set(Object.keys(besoinsDArgent).map((id) => archetypes.get(id)))).toEqual(new Set(['A1', 'A2']));
    const vendus = new Map<string, number>();
    const etat = jusquA(debut, 300);
    for (const v of marche(etat).ventes) vendus.set(v.vendeur, v.jour);
    const { besoinsSansVente } = creerVendeursDeCoupes(partie.monde, COMPLETS);
    const restent = besoinsSansVente((etat.modules.bots as EtatDesBots).besoinsDArgent, (module: string) => etat.modules[module] as never);
    expect(Object.keys(besoinsDArgent).filter((id) => restent[id] === undefined)).toEqual(Object.keys(besoinsDArgent).filter((id) => vendus.has(id)));
    expect(Object.keys(restent).length).toBeLessThan(Object.keys(besoinsDArgent).length);
  }, 60_000);
});

describe('une coupe jamais commencée (D-0290 P9, D-0293 P7)', () => {
  it('coûte une pénalité, puis revient à son vendeur, qui la remet en vente ; rien ne se perd', () => {
    const { partie, jusquA } = monter({});
    // La deuxième année, une coupe attend son équipe. On vieillit sa vente.
    const enAttente = (etat: EtatPartie) => {
      const enCours = new Set(exploitation(etat).chantiers.chantiers.filter((c) => c.equipe !== undefined).map((c) => c.id));
      return exploitation(etat).bois.find((b) => !b.entame && !enCours.has(b.id));
    };
    // Les retards se regardent le premier du mois : on cherche à la veille de chacun.
    let veille = partie.nouvellePartie(1);
    for (const finDeMois of [30, 58, 89, 119, 150, 180]) {
      veille = jusquA(veille, UN_AN + finDeMois);
      if (enAttente(veille) !== undefined) break;
    }
    const { id, acheteur, vente } = enAttente(veille)!;
    const venduIlYA = (mois: number): EtatPartie => {
      const { bois, ...reste } = exploitation(veille);
      const jour = veille.jourCourant - mois * 31;
      return { ...veille, modules: { ...veille.modules, exploitation: { ...reste, bois: bois.map((b) => (b.id === id ? { ...b, vente: { ...b.vente, jour } } : b)) } } };
    };
    const leBois = (etat: EtatPartie) => exploitation(etat).bois.find((b) => b.id === id)!;

    const enRetard = jusquA(venduIlYA(20), veille.jourCourant + 2);
    expect(leBois(enRetard)).toMatchObject({ acheteur, prolonge: true });
    rienNeSePerd(partie, enRetard);

    const rendue = jusquA(venduIlYA(26), veille.jourCourant + 2);
    expect(leBois(rendue)).toMatchObject({ acheteur: vente.vendeur, enVente: true });
    expect(leBois(rendue).entame).toBeUndefined();
    expect(marche(rendue).lots.filter((l) => l.revente?.chantier === id)).toMatchObject([{ vendeur: vente.vendeur, revente: { rendu: true } }]);
    // Tant que personne ne l'achète, personne ne la coupe, et elle reste en vente.
    const plusTard = jusquA(rendue, rendue.jourCourant + 400);
    const encoreEnVente = marche(plusTard).lots.some((l) => l.revente?.chantier === id);
    const revendue = marche(plusTard).ventes.some((v) => v.unite === leBois(rendue).unite && v.jour > rendue.jourCourant);
    expect(encoreEnVente || revendue).toBe(true);
    rienNeSePerd(partie, plusTard);
  }, 60_000);

  it('dans les délais du jeu, un chantier qui avance n’est jamais repris', () => {
    const { partie, jusquA } = monter({});
    const etat = jusquA(partie.nouvellePartie(1), UN_AN);
    expect(exploitation(etat).bois.some((b) => b.prolonge)).toBe(false);
    expect(marche(etat).lots.some((l) => l.revente?.rendu)).toBe(false);
  }, 60_000);
});

describe('le dégagement des jeunes plants (D-0292 P1, D-0293 P11)', () => {
  it('sans lui, chez les petits propriétaires, la forêt repart cinq ans plus tard ; une forêt qui se régénère seule, trois ans de plus', () => {
    const { partie, jusquA } = monter({});
    const depart = partie.nouvellePartie(1);
    const etat = jusquA(depart, 2 * UN_AN);
    const unites = (e: EtatPartie) => (e.modules.croissance as EtatDeLaForet).unites;
    const seRegenereSeule = (essence: string) => essence !== 'peuplier' && partie.monde().essences[essence].groupe === 'feuillus';
    const enRetard = unites(etat).flatMap((u, rang) => (u.repriseLe === undefined ? [] : [{ u, rang }]));
    const attendus = enRetard.map(({ u, rang }) => {
      const petit = ['A1', 'A2'].includes(partie.monde().unites[rang].proprietaire.archetype);
      const naturelle = u.essences.reduce((s, e) => s + (seRegenereSeule(e.essence) ? e.dixMilliemes : 0), 0) / 10_000;
      const ans = (petit ? 5 : 0) + 3 * naturelle;
      expect(u.repriseLe! - etat.jourCourant).toBeLessThanOrEqual(Math.round(ans * UN_AN));
      expect(u.repriseLe! - etat.jourCourant).toBeGreaterThan((ans - 2) * UN_AN - 1);
      return { petit, naturelle };
    });
    expect(attendus.some((a) => a.petit)).toBe(true);
    expect(attendus.some((a) => !a.petit && a.naturelle > 0)).toBe(true);
  }, 60_000);
});

describe('l’impôt sur les bénéfices (D-0162 M9, D-0293 P9)', () => {
  const { partie, jusquA, demander } = monter({});
  let arrivee: EtatPartie;
  beforeAll(() => {
    arrivee = enCaisse(partie, jusquA(partie.nouvellePartie(1), UN_AN + 1), 10_000_000_000);
  }, 60_000);

  it('ne touche pas un joueur sans entreprise', () => {
    const etat = jusquA(arrivee, 2 * UN_AN + 1);
    expect(verse(etat, 'impot_sur_les_societes')).toBe(0);
    expect(noms(partie, etat)).not.toContain('impot_paye');
  }, 60_000);

  it('sur la scierie du joueur : la vente des produits, moins les frais, l’usure et le bois en stock', () => {
    const scierie = partie.scieriesDuBassin(arrivee).find((x) => x.aVendre)!;
    let etat = demander(arrivee, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: scierie.rang, prix: scierie.aVendre!.prixDemandeCentimes * 2, pret: null, credit: false, scieurDeDepart: false });
    expect(partie.mesScieries(etat)).toHaveLength(1);
    etat = jusquA(etat, 2 * UN_AN);
    const postes: Poste[] = ['vente_de_sciages', 'vente_de_connexes', 'vente_de_bois_d_industrie', 'cvo_de_la_scierie', 'achat_de_bois', 'travaux_en_foret', 'transport', 'sciage', 'sechage', 'salaires', 'entretien', 'penalite_de_contrat'];
    const encaisse = postes.reduce((s, poste) => s + verse(etat, poste), 0);
    // La scierie, trop vieille, ne perd plus de valeur.
    const benefice = encaisse + (etat.modules.impots as EtatDesImpots).stocks;
    const PLAFOND = 4_250_000;
    // Une année de pertes ne paie rien.
    const attendu = Math.min(Math.max(0, benefice), PLAFOND) * 0.15 + Math.max(0, benefice - PLAFOND) * 0.25;
    expect(Math.abs(-verse(etat, 'impot_sur_les_societes') - attendu)).toBeLessThanOrEqual(1);
    expect(noms(partie, etat).includes('impot_paye')).toBe(attendu > 0);
    rienNeSePerd(partie, etat);
  }, 60_000);

  it('les scieries du bassin en paient aussi, une fois l’an', () => {
    const sansImpot = monter({ taux_impot_societes: { normal: 0, reduit: 0, plafond_reduit: 42_500 } });
    const soldes = (etat: EtatPartie) => partie.monde().scieries.map((s) => economie(etat).soldes[partie.monde().rangsDesComptes.get(s.id)!]);
    // Une scierie ferme ses comptes à la date anniversaire de sa ligne.
    const scierie = partie.monde().scieries[0];
    const cloture = Array.from({ length: UN_AN }, (_, i) => UN_AN + 2 + i).find((jour) => estSonAnniversaire((module) => arrivee.modules[module] as never, scierie, jour))!;
    const veille = jusquA(arrivee, cloture - 1);
    const avec = soldes(jusquA(veille, cloture));
    const sans = soldes(sansImpot.jusquA(veille, cloture));
    const impots = sans.map((s, i) => s - avec[i]);
    expect(Math.min(...impots)).toBeGreaterThanOrEqual(0);
    expect(impots.some((i) => i > 0)).toBe(true);
  }, 60_000);
});
