// Les coupes du joueur vont à sa propre scierie, sans vente (U-0155, D-0165 R1 et R2). Tests du
// développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { lireCommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, p);
const RICHE = 10_000_000_000;
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const economie = (etat: EtatPartie) => etat.modules.economie as EtatDeLEconomie;
const noms = (etat: EtatPartie) => forets(etat).nouvelles.map((n) => n.nom);
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, p).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat;
const recuA = (etat: EtatPartie, rang: number, unite: number) =>
  (etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.unite === unite && l.emplacement.type === 'stock_entree' && l.emplacement.scierie === rang).length;

function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

let sansScierie: EtatPartie; // il a les forêts d'un propriétaire, et de l'argent
let avec: EtatPartie; // il a en plus une scierie
let unite: number; // une coupe finale s'y livre sans autorisation
let sorte: 'entretien' | 'finale' | 'chablis';
const SCIERIE = 0;

beforeAll(() => {
  const neuve = partie.nouvellePartie(3);
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  const { soldes, ...reste } = economie(neuve);
  const riche = { ...reste, fluxExterieurs: reste.fluxExterieurs + RICHE - soldes[rang], soldes: soldes.map((x, r) => (r === rang ? RICHE : x)) };
  // Moins de 20 ha en tout : une petite coupe n'y demande pas d'autorisation.
  const petites = partie.monde().unites.flatMap(({ surfaceM2, proprietaire, exploitable }, u) => (exploitable && proprietaire.archetype === 'A2' && surfaceM2 > 10_000 && surfaceM2 < 18_000 ? [u] : [])).slice(0, 12);
  const acquises = Object.fromEntries(petites.map((u) => [u, 'joueur']));
  const achetees = Object.fromEntries(petites.map((u) => [u, { jour: 0, prix: 100_000, erreur: 1 }]));
  sansScierie = attendre({ ...neuve, modules: { ...neuve.modules, economie: riche, aleas: { ...(neuve.modules.aleas as object), tempeteLe: null }, forets: { ...forets(neuve), acquises, achetees } } }, 1);
  const { prixDemandeCentimes: prix } = partie.scieriesDuBassin(sansScierie)[SCIERIE].aVendre!;
  avec = demander(sansScierie, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: null, credit: false, scieurDeDepart: false });
  const choix = petites.flatMap((u) => partie.vueDeLaParcelle(avec, u).coupes.filter((c) => c.autorisationMois === 0 && c.scieriesPossibles.includes(SCIERIE)).map((c) => ({ u, sorte: c.sorte })));
  const trouvee = choix.find((c) => partie.refus(avec, { type: 'livrer_une_coupe', unite: c.u, coupe: c.sorte, scierie: SCIERIE }) === null)!;
  unite = trouvee.u;
  sorte = trouvee.sorte;
}, 120_000);

const livrer = () => ({ type: 'livrer_une_coupe', unite, coupe: sorte, scierie: SCIERIE }) as const;

describe('livrer une coupe à sa scierie', () => {
  it('seulement de ses forêts, vers une de ses scieries', () => {
    expect(partie.refus(avec, livrer())).toBeNull();
    expect(partie.refus(sansScierie, livrer())).toBe('scierie_a_choisir');
    expect(partie.refus(avec, { ...livrer(), scierie: 1 })).toBe('scierie_a_choisir');
    const autre = [...partie.monde().unites.keys()].find((u) => partie.vueDeLaParcelle(avec, u).proprietaire === 'prive')!;
    expect(partie.refus(avec, { ...livrer(), unite: autre })).toBe('pas_a_vous');
    expect(partie.vueDeLaParcelle(sansScierie, unite).coupes.every((c) => c.scieriesPossibles.length === 0)).toBe(true);
  });

  it('au prix du marché, sans argent qui change de main, hors de l\'indice', () => {
    const etat = attendre(demander(avec, 'forets', livrer()), 1);
    expect(noms(etat)).toEqual(expect.arrayContaining(['livraison_demandee', 'coupe_livree']));
    expect(noms(etat)).not.toContain('coupe_vendue');
    const vente = marche(etat).ventes.find((v) => v.unite === unite)!;
    expect(vente).toMatchObject({ vendeur: 'joueur', acheteur: 'joueur', pour: SCIERIE });
    expect(vente.prix).toBeGreaterThan(0);
    const { cotations } = marche(etat);
    expect(cotations.some((c) => c.vendeur - partie.monde().scieries.length - partie.monde().industriels.length - partie.monde().negociants.length - 1 === unite)).toBe(false);
    // Un an plus tard, les échéances d'une vente seraient passées.
    const plusTard = attendre(etat, 200);
    const postes = new Set(economie(plusTard).mouvements.parMois.map((m) => m.poste));
    expect(postes.has('vente_de_bois')).toBe(false);
    expect(postes.has('contributions')).toBe(true);
    rienNeSePerd(plusTard);
  }, 60_000);

  it('le bois arrive à la scierie choisie', () => {
    let etat = demander(avec, 'forets', livrer());
    expect((attendre(etat, 1).modules.exploitation as EtatDeLExploitation).bois.find((b) => b.unite === unite)).toMatchObject({ acheteur: 'joueur', pour: SCIERIE });
    for (let semaine = 0; semaine < 80 && recuA(etat, SCIERIE, unite) === 0; semaine++) etat = attendre(etat, 7);
    expect(recuA(etat, SCIERIE, unite)).toBeGreaterThan(0);
    rienNeSePerd(etat);
  }, 60_000);

  it('une demande illisible est refusée', () => {
    expect(lireCommandeDeForet(livrer())).toEqual(livrer());
    expect(lireCommandeDeForet({ ...livrer(), scierie: -1 })).toBeNull();
    expect(lireCommandeDeForet({ ...livrer(), scierie: null })).toBeNull();
  });
});

describe('rattacher une forêt à une scierie', () => {
  it('se lit dans sa fiche, et se défait', () => {
    const rattacher = (scierie: number | null) => ({ type: 'rattacher_la_foret', unite, scierie }) as const;
    expect(partie.refus(sansScierie, rattacher(SCIERIE))).toBe('scierie_a_choisir');
    const etat = demander(avec, 'forets', rattacher(SCIERIE));
    expect(partie.vueDeLaParcelle(etat, unite)).toMatchObject({ mesScieries: [SCIERIE], rattacheeA: SCIERIE });
    expect(partie.vueDeLaParcelle(demander(etat, 'forets', rattacher(null)), unite).rattacheeA).toBeNull();
  });
});
