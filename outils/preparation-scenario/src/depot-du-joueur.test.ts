// Le dépôt du joueur (D-0105, D-0330), et les pistes fermées en période humide. Tests du
// développeur, sur un petit bassin : du bois au bord des routes change de main, puis on le suit.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesAleas } from '../../../noyau/src/partie-assemblee/aleas-de-la-partie';
import { lireCommandeDeDepot, type CommandeDeDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks, LotDeBois } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const RICHE = 10_000_000_000;
const NEUF_MOIS = 274;

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as EtatDeLEconomie;
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const stocks = (etat: EtatPartie) => etat.modules.stocks as EtatDesStocks;
const sesLots = (etat: EtatPartie) => stocks(etat).lots.filter((l) => l.proprietaire === 'joueur');
const auDepot = (etat: EtatPartie) => sesLots(etat).filter((l) => l.emplacement.type === 'depot');
const m3 = (lots: LotDeBois[]) => versM3(lots.reduce((s, l) => s + l.volume, 0));
const paye = (etat: EtatPartie, poste: string) => -(etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === poste).reduce((s, m) => s + m.montant, 0);
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const construire = (valeurs: Partial<CommandeDeDepot> = {}): CommandeDeDepot => ({ type: 'construire_un_depot', sorte: 'sec', capaciteM3: 1000, site: 0, ...valeurs });
const auJoueur = (etat: EtatPartie, choisir: (l: LotDeBois) => boolean): EtatPartie =>
  ({ ...etat, modules: { ...etat.modules, stocks: { ...stocks(etat), lots: stocks(etat).lots.map((l) => (l.emplacement.type === 'bord_de_route' && choisir(l) ? { ...l, proprietaire: 'joueur', coutM3: 5000 } : l)) } } });
const envoyer = (etat: EtatPartie, destination: 'depot' | 'scierie') => demander(etat, 'consignes', { type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite: 'plus_anciens', destination } } });
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

// Un été, quand les pistes portent les camions.
let ete: EtatPartie;
beforeAll(() => {
  ete = enCaisse(avancer(partie.modules(), partie.nouvellePartie(3), [], 170, P).etat, RICHE);
}, 60_000);

describe('construire un dépôt', () => {
  it('jusqu\'à 1 000 m³, il ouvre tout de suite et entre dans la valeur nette au prix payé', () => {
    const avant = partie.valeurNette(ete);
    const apres = demander(ete, 'depot_du_joueur', construire());
    expect(noms(apres)).toContain('depot_ouvert');
    expect(paye(apres, 'achat_de_depot')).toBe(1_500_000);
    expect(partie.valeurNette(apres)).toBeCloseTo(avant, -5);
    expect(partie.vueDuDepot(apres)).toMatchObject({ depot: { capaciteM3: 1000, volumeM3: 0, ouvreLe: null }, emplacements: [] });
    expect(partie.refusDeDepot(apres, construire())).toBe('depot_existant');
  });

  it('au-delà, il attend neuf mois son autorisation', () => {
    const demande = demander(ete, 'depot_du_joueur', construire({ capaciteM3: 1001, sorte: 'arrose' }));
    expect(noms(demande)).toContain('depot_a_autoriser');
    // 15 € par m³ de place, et 5 € pour l'arroser.
    expect(paye(demande, 'achat_de_depot')).toBe(2_002_000);
    const veille = attendre(demande, NEUF_MOIS - 1);
    expect(noms(veille)).not.toContain('depot_ouvert');
    expect(noms(attendre(veille, 2))).toContain('depot_ouvert');
  });

  it('se refuse sans argent, trop grand, ou ailleurs qu\'au bord d\'une route', () => {
    expect(partie.refusDeDepot(enCaisse(ete, 1000), construire())).toBe('tresorerie_insuffisante');
    expect(partie.refusDeDepot(ete, construire({ capaciteM3: 20_001 }))).toBe('capacite_hors_bornes');
    expect(partie.refusDeDepot(ete, construire({ site: partie.monde().sitesDeDepot.length }))).toBe('emplacement_impossible');
    expect(partie.vueDuDepot(ete).emplacements.length).toBeGreaterThan(100);
    expect(lireCommandeDeDepot({ ...construire(), sorte: 'couvert' })).toBeNull();
    expect(lireCommandeDeDepot({ ...construire(), autre: 1 })).toEqual(construire());
  });
});

describe('le bois au dépôt', () => {
  let rempli: EtatPartie;
  beforeAll(() => {
    const avecDuBois = auJoueur(ete, (l) => l.volume < 1_000_000);
    // Puis plus rien n'arrive : sans scierie, le reste attend au bord des routes.
    rempli = envoyer(attendre(envoyer(demander(avecDuBois, 'depot_du_joueur', construire()), 'depot'), 12), 'scierie');
  }, 60_000);

  it('y arrive par camion, dans la limite de la place ; la grue se paie à l\'entrée', () => {
    expect(auDepot(rempli).length).toBeGreaterThan(0);
    expect(m3(auDepot(rempli))).toBeLessThanOrEqual(1000);
    // 2 € par m³ posé ; la garde du premier du mois est bien plus petite.
    const entree = m3(auDepot(rempli)) * 200;
    expect(paye(rempli, 'depot')).toBeGreaterThan(entree * 0.99);
    expect(paye(rempli, 'depot')).toBeLessThan(entree * 1.1);
    expect(auDepot(rempli).every((l) => l.coutM3! > 5200)).toBe(true);
    rienNeSePerd(rempli);
  });

  it('se vend en lots par essence et qualité, même la grue de sortie comprise', () => {
    const [premier] = partie.vueDuDepot(rempli).depot!.bois;
    const vendu = demander(rempli, 'bots', { type: 'vendre_au_bord_de_la_route', essence: premier.essence, qualite: premier.qualite, acheteurs: 'industrie', lieu: 'depot' });
    expect(partie.vueDuDepot(vendu).depot!.bois.some((b) => b.essence === premier.essence && b.qualite === premier.qualite)).toBe(false);
    expect(paye(vendu, 'depot') - paye(rempli, 'depot')).toBeGreaterThan(premier.volumeM3 * 199);
    rienNeSePerd(vendu);
    // Vendu à une scierie, il part de là avec un camion, dès que son parc a de la place.
    const aux = partie.vueDuDepot(rempli).depot!.bois.reduce((etat, { essence, qualite }) => demander(etat, 'bots', { type: 'vendre_au_bord_de_la_route', essence, qualite, acheteurs: 'scieries', lieu: 'depot' }), rempli);
    const parti = attendre(aux, 20);
    const vendus = stocks(aux).lots.filter((l) => l.emplacement.type === 'depot' && l.proprietaire !== 'joueur').map((l) => l.id);
    const restent = new Set(stocks(parti).lots.filter((l) => l.emplacement.type === 'depot').map((l) => l.id));
    expect(vendus.some((id) => !restent.has(id))).toBe(true);
    rienNeSePerd(parti);
  });

  it('arrosé, il ne vieillit pas ; sec, il s\'abîme comme ailleurs', () => {
    const [sec, arrose] = (['sec', 'arrose'] as const).map((sorte) => {
      const depose = { ...rempli, modules: { ...rempli.modules, depot_du_joueur: { depot: { sorte, capaciteM3: 1000, site: 0, achete: { jour: 170, prix: 1 }, ouvreLe: 170 } } } };
      return attendre(depose, 150);
    });
    const touches = (etat: EtatPartie) => auDepot(etat).filter((l) => l.degats.coloration.installe || l.degats.pourriture.installe).length;
    expect(touches(arrose)).toBe(auDepot(rempli).filter((l) => l.degats.coloration.installe || l.degats.pourriture.installe).length);
    expect(touches(sec) + stocks(sec).perdu - stocks(arrose).perdu).toBeGreaterThan(touches(arrose));
  });
});

it('en période humide, un camion ne va ni sur une piste ni sans desserte (D-0330 P1)', () => {
  const { unites } = partie.monde();
  const empierree = (l: LotDeBois) => unites[l.unite].desserte === 'route_empierree';
  // Un lot sur deux vient d'une forêt au bord d'une route empierrée.
  const facile = unites.findIndex((u) => u.desserte === 'route_empierree');
  const lots = stocks(ete).lots.map((l): LotDeBois => (l.emplacement.type === 'bord_de_route' && l.id % 2 === 0 ? { ...l, unite: facile, emplacement: { type: 'bord_de_route', parcelle: facile } } : l));
  const sec = { ...ete, modules: { ...ete.modules, stocks: { ...stocks(ete), lots } } };
  const humide = { ...sec, modules: { ...sec.modules, aleas: { ...(ete.modules.aleas as EtatDesAleas), hiver: { premierJour: 0, dernierJour: 364 } } } };
  const dejaLa = new Set(stocks(ete).lots.filter((l) => l.emplacement.type === 'stock_entree').map((l) => l.id));
  const livres = (etat: EtatPartie) => stocks(attendre(etat, 30)).lots.filter((l) => l.emplacement.type === 'stock_entree' && l.venuDehors !== true && !dejaLa.has(l.id));
  expect(livres(humide).length).toBeGreaterThan(0);
  expect(livres(humide).every(empierree)).toBe(true);
  expect(livres(sec).every(empierree)).toBe(false);
});
