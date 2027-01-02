// Les dépôts du joueur (D-0105, D-0330, D-0333), les places de dépôt du bassin et les pistes fermées en
// période humide (D-0332). Tests du développeur, sur un petit bassin : du bois au bord des routes change
// de main, puis on le suit.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesAleas } from '../../../noyau/src/partie-assemblee/aleas-de-la-partie';
import type { EtatDesDepots } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import { lireCommandeDeDepot, type CommandeDeDepot } from '../../../noyau/src/partie-assemblee/depots-de-la-partie';
import type { EtatDesEmprunts } from '../../../noyau/src/partie-assemblee/emprunts';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { LireModule } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { creerPreparationDeLHiver } from '../../../noyau/src/partie-assemblee/preparation-de-l-hiver';
import { creerDepose } from '../../../noyau/src/partie-assemblee/places-de-depot';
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
// 500 m² tiennent 1 000 m³.
const construire = (valeurs: object = {}) => ({ type: 'construire_un_depot', sorte: 'sec', lieu: { site: 0 }, surfaceM2: 500, terrainM2: 500, pret: null, ...valeurs }) as CommandeDeDepot;
const depots = (etat: EtatPartie) => (etat.modules.depot_du_joueur as EtatDesDepots).depots;
const possede = (etat: EtatPartie, unite: number): EtatPartie => {
  const forets = etat.modules.forets as EtatDesForets;
  return { ...etat, modules: { ...etat.modules, forets: { ...forets, acquises: { ...forets.acquises, [unite]: 'joueur' }, achetees: { ...forets.achetees, [unite]: { jour: etat.jourCourant, prix: 1_000_000, erreur: 1 } } } } };
};
const terrain = (sorte: 'agricole' | 'zone_activite') => partie.monde().sitesDeDepot.findIndex((x) => x.terrain === sorte);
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
  it('le terrain et l\'équipement se paient à part ; la valeur nette ne change pas ce jour-là', () => {
    const agricole = demander(ete, 'depot_du_joueur', construire({ lieu: { site: terrain('agricole') }, terrainM2: 800 }));
    expect(noms(agricole)).toContain('depot_ouvert');
    // 6 400 € l'hectare, et 10 € le mètre carré empierré.
    expect([paye(agricole, 'achat_de_terrain'), paye(agricole, 'achat_de_depot')]).toEqual([51_200, 500_000]);
    expect(partie.valeurNette(agricole)).toBeCloseTo(partie.valeurNette(ete), -5);
    expect(partie.vueDuDepot(agricole).depots[0]).toMatchObject({ terrain: 'agricole', capaciteM3: 1000, volumeM3: 0, aOuvrir: [], reserveM2: 300 });
    // L'équipement a déjà un jour d'usure, sur quinze ans.
    expect(partie.vueDuDepot(agricole).depots[0].valeurCentimes).toBeCloseTo(551_200, -3);
    const enZone = demander(ete, 'depot_du_joueur', construire({ lieu: { site: terrain('zone_activite') }, sorte: 'arrose' }));
    // 15 € le mètre carré de terrain ; 5 € par m³ de place pour l'arroser.
    expect([paye(enZone, 'achat_de_terrain'), paye(enZone, 'achat_de_depot')]).toEqual([750_000, 1_000_000]);
  });

  it('au-delà de 1 000 m³, il attend neuf mois son autorisation', () => {
    const demande = demander(ete, 'depot_du_joueur', construire({ surfaceM2: 501, terrainM2: 501 }));
    expect(noms(demande)).toContain('depot_a_autoriser');
    expect(partie.vueDuDepot(demande).depots[0]).toMatchObject({ capaciteM3: 0, aOuvrir: [{ capaciteM3: 1002 }] });
    const veille = attendre(demande, NEUF_MOIS - 1);
    expect(noms(veille)).not.toContain('depot_ouvert');
    expect(noms(attendre(veille, 2))).toContain('depot_ouvert');
  });

  it('s\'agrandit sur sa réserve seulement, et continue de servir pendant l\'autorisation', () => {
    const premier = demander(ete, 'depot_du_joueur', construire({ terrainM2: 700 }));
    expect(partie.refusDeDepot(premier, { type: 'agrandir_un_depot', depot: 1, surfaceM2: 201, pret: null })).toBe('pas_de_reserve');
    const agrandi = demander(premier, 'depot_du_joueur', { type: 'agrandir_un_depot', depot: 1, surfaceM2: 200, pret: null });
    expect(partie.vueDuDepot(agrandi).depots[0]).toMatchObject({ capaciteM3: 1000, aOuvrir: [{ capaciteM3: 400 }], reserveM2: 0 });
    expect(partie.vueDuDepot(attendre(agrandi, NEUF_MOIS)).depots[0]).toMatchObject({ capaciteM3: 1400, aOuvrir: [] });
  });

  it('se refuse sans argent, trop grand, sur un terrain trop petit, ou ailleurs qu\'au bord d\'une route', () => {
    expect(partie.refusDeDepot(enCaisse(ete, 1000), construire())).toBe('tresorerie_insuffisante');
    expect(partie.refusDeDepot(ete, construire({ surfaceM2: 10_001, terrainM2: 10_001 }))).toBe('surface_hors_bornes');
    expect(partie.refusDeDepot(ete, construire({ terrainM2: 499 }))).toBe('surface_hors_bornes');
    expect(partie.refusDeDepot(ete, construire({ lieu: { site: partie.monde().sitesDeDepot.length } }))).toBe('emplacement_impossible');
    expect(partie.refusDeDepot(ete, construire({ lieu: { unite: 0 } }))).toBe('emplacement_impossible');
    expect(partie.vueDuDepot(ete).terrains.length).toBeGreaterThan(100);
    expect(lireCommandeDeDepot({ ...construire(), sorte: 'couvert' })).toBeNull();
    expect(lireCommandeDeDepot({ ...construire(), lieu: { site: 0, unite: 0 } })).toBeNull();
    expect(lireCommandeDeDepot({ ...construire(), autre: 1 })).toEqual(construire());
  });

  it('se revend vide : le terrain à son prix, l\'équipement usé et décoté, et le prêt d\'abord', () => {
    const achete = demander(ete, 'depot_du_joueur', construire({ lieu: { site: terrain('zone_activite') }, pret: { montant: 600_000, dureeAnnees: 5 } }));
    const du = (etat: EtatPartie) => (etat.modules.emprunts as EtatDesEmprunts).prets;
    expect(du(achete)).toMatchObject([{ montant: 600_000, gage: { bien: 'depot', numero: 1 } }]);
    const unAnApres = attendre(achete, 365);
    const [{ reventeCentimes }] = partie.vueDuDepot(unAnApres).depots;
    // 500 m² à 15 €, puis 5 000 € d'équipement sur 15 ans, à moitié prix.
    expect(reventeCentimes).toBeCloseTo(750_000 + (500_000 * (14 / 15)) / 2, -3);
    const vendu = demander(unAnApres, 'depot_du_joueur', { type: 'revendre_un_depot', depot: 1 });
    expect([depots(vendu), du(vendu)]).toEqual([[], []]);
    expect(paye(vendu, 'vente_de_terrain')).toBe(-750_000);
    const plein: EtatPartie = { ...achete, modules: { ...achete.modules, stocks: { ...stocks(achete), lots: stocks(achete).lots.map((l, k) => (k === 0 ? { ...l, emplacement: { type: 'depot', depot: 1 }, auDepotDepuis: 170 } : l)) } } };
    expect(partie.refusDeDepot(plein, { type: 'revendre_un_depot', depot: 1 })).toBe('depot_pas_vide');
  });

  it('la banque saisit le dépôt et son bois pour couvrir un impayé (ordre_saisie)', () => {
    const achete = demander(ete, 'depot_du_joueur', construire({ lieu: { site: terrain('zone_activite') } }));
    const avecDuBois = auJoueur(achete, (l) => l.id % 40 === 0);
    const lots = stocks(avecDuBois).lots.map((l): LotDeBois => (l.proprietaire === 'joueur' ? { ...l, emplacement: { type: 'depot', depot: 1 }, auDepotDepuis: 170 } : l));
    const emprunts = { ...(avecDuBois.modules.emprunts as EtatDesEmprunts), impayeCentimes: 5_000_000_000, saisieLe: avecDuBois.jourCourant };
    const endette = enCaisse({ ...avecDuBois, modules: { ...avecDuBois.modules, emprunts, stocks: { ...stocks(avecDuBois), lots } } }, 0);
    const saisi = attendre(endette, 1);
    expect([depots(saisi), auDepot(saisi)]).toEqual([[], []]);
    expect(noms(saisi)).toContain('depot_saisi');
    rienNeSePerd(saisi);
  });
});

describe('une place de dépôt dans sa forêt (D-0333 P1)', () => {
  const { unites } = partie.monde();

  it('ne coûte que son empierrement, et sa surface sort de la production', () => {
    const parcelle = unites.findIndex((u) => u.bordeUneRoute && u.surfaceM2 > 20_000);
    const surface = (etat: EtatPartie) => (etat.modules.croissance as EtatDeLaForet).unites[parcelle].surfaceM2;
    const aMoi = possede(ete, parcelle);
    const demande = construire({ lieu: { unite: parcelle } });
    const ouvert = demander(aMoi, 'depot_du_joueur', demande);
    expect([paye(ouvert, 'achat_de_terrain'), paye(ouvert, 'achat_de_depot')]).toEqual([-0, 500_000]);
    expect(surface(ouvert)).toBe(surface(aMoi) - 500);
    expect(partie.refusDeDepot(ouvert, demande)).toBe('emplacement_impossible');
    expect(partie.refusDeDepot(ouvert, { type: 'revendre_un_depot', depot: 1 })).toBe('depot_en_foret');
    // La forêt vendue emporte sa place.
    const forets = ouvert.modules.forets as EtatDesForets;
    const partie_ = attendre({ ...ouvert, modules: { ...ouvert.modules, forets: { ...forets, acquises: {} } } }, 1);
    expect(depots(partie_)).toEqual([]);
  });

  it('reçoit le bois coupé du joueur sans camion ni grue, tant qu\'elle a de la place', () => {
    const parcelle = unites.findIndex((u) => u.bordeUneRoute);
    const ouvert = demander(possede(ete, parcelle), 'depot_du_joueur', construire({ lieu: { unite: parcelle }, surfaceM2: 100 }));
    const { centre } = unites[parcelle];
    const poser = creerDepose(stocks(ouvert).lots, partie.monde(), ouvert.modules.depot_du_joueur as EtatDesDepots, ouvert.jourCourant);
    const lot = { ...stocks(ouvert).lots[0], proprietaire: 'joueur', unite: parcelle, volume: 1_500_000 };
    expect(poser(lot).emplacement).toEqual({ type: 'depot', depot: 1 });
    // 200 m³ de place : le deuxième lot de 150 m³ n'y tient pas.
    expect(poser(lot).emplacement).toEqual({ type: 'bord_de_route', parcelle });
    expect(poser({ ...lot, proprietaire: 'scierie-1', volume: 10_000 }).emplacement.type).toBe('bord_de_route');
    const loin = unites.findIndex((u) => Math.abs(u.centre.x - centre.x) > 500);
    expect(poser({ ...lot, unite: loin, volume: 10_000 }).emplacement.type).toBe('bord_de_route');
  });
});

describe('les places de dépôt du bassin (D-0332 P1 et P2)', () => {
  const { monde } = partie;
  const rien = { depots: [], renforcements: [] };

  it('chacune tient selon son relief ; pleine, elle renvoie le bois sur une piste', () => {
    expect(new Set(monde().capacitesDesPlaces.map(versM3)).size).toBeGreaterThan(1);
    const pres = monde().unites.findIndex((u) => u.distanceARouteM <= 500);
    const place = monde().capacitesDesPlaces[monde().unites[pres].place];
    const lot = { ...stocks(ete).lots[0], unite: pres, volume: place };
    const poser = creerDepose([], monde(), rien, 0);
    expect(poser(lot).surPiste).toBeUndefined();
    expect(poser({ ...lot, volume: 1 }).surPiste).toBe(true);
  });

  it('trop loin d\'une route empierrée, le bois attend sur une piste, sauf si le joueur la renforce', () => {
    const loin = monde().unites.findIndex((u) => u.distanceARouteM > 500);
    const lot = { ...stocks(ete).lots[0], unite: loin, volume: 10_000 };
    expect(creerDepose([], monde(), rien, 0)(lot).surPiste).toBe(true);
    const aMoi = possede(ete, loin);
    const [{ metres, prixCentimes, entretienParAnCentimes }] = partie.vueDuDepot(aMoi).dessertes;
    expect(metres).toBe(Math.ceil(monde().unites[loin].distanceARouteM - 500));
    // 50 € le mètre (D-0247).
    expect(prixCentimes).toBe(metres * 5000);
    const renforcee = demander(aMoi, 'depot_du_joueur', { type: 'renforcer_la_desserte', unite: loin });
    expect(paye(renforcee, 'renforcement_de_desserte')).toBe(prixCentimes);
    // 2 % de son prix par an, un douzième chaque mois (D-0246 P7, D-0247 P6).
    expect(entretienParAnCentimes).toBe(prixCentimes * 0.02);
    expect(paye(attendre(renforcee, 31), 'entretien_de_la_desserte')).toBe(Math.round(entretienParAnCentimes / 12));
    expect(creerDepose([], monde(), renforcee.modules.depot_du_joueur as EtatDesDepots, 0)(lot).surPiste).toBeUndefined();
    expect(partie.refusDeDepot(renforcee, { type: 'renforcer_la_desserte', unite: loin })).toBe('desserte_deja_bonne');
    expect(partie.refusDeDepot(ete, { type: 'renforcer_la_desserte', unite: loin })).toBe('pas_a_vous');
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
    const [premier] = partie.vueDuDepot(rempli).bois;
    const vendu = demander(rempli, 'bots', { type: 'vendre_au_bord_de_la_route', essence: premier.essence, qualite: premier.qualite, acheteurs: 'industrie', lieu: 'depot' });
    // Suivis un à un : le même jour, un lot plus beau peut vieillir et tomber dans cette qualité.
    const vendus = auDepot(rempli).filter((l) => l.essence === premier.essence && l.qualite === premier.qualite).map((l) => l.id);
    expect(auDepot(vendu).some((l) => vendus.includes(l.id))).toBe(false);
    expect(paye(vendu, 'depot') - paye(rempli, 'depot')).toBeGreaterThan(premier.volumeM3 * 199);
    rienNeSePerd(vendu);
    // Vendu à une scierie, il part de là avec un camion, dès que son parc a de la place.
    const aux = partie.vueDuDepot(rempli).bois.reduce((etat, { essence, qualite }) => demander(etat, 'bots', { type: 'vendre_au_bord_de_la_route', essence, qualite, acheteurs: 'scieries', lieu: 'depot' }), rempli);
    const parti = attendre(aux, 20);
    const auDepart = auDepot(rempli).map((l) => l.id);
    const restent = new Set(stocks(parti).lots.filter((l) => l.emplacement.type === 'depot').map((l) => l.id));
    expect(auDepart.some((id) => !restent.has(id))).toBe(true);
    rienNeSePerd(parti);
  });

  it('arrosé, il ne vieillit pas ; sec, il s\'abîme comme ailleurs', () => {
    // Du bois frais, encore sain.
    const sain = { ...stocks(rempli).lots[0].degats.coloration, installe: false, intensite: 0 };
    const frais = stocks(rempli).lots.map((l) => ({ ...l, jourAbattage: rempli.jourCourant, degats: { coloration: sain, pourriture: sain }, qualite: l.qualiteALAbattage }));
    const [sec, arrose] = (['sec', 'arrose'] as const).map((sorte) => {
      const depose = { ...rempli, modules: { ...rempli.modules, stocks: { ...stocks(rempli), lots: frais }, depot_du_joueur: { ...(rempli.modules.depot_du_joueur as EtatDesDepots), depots: depots(rempli).map((d) => ({ ...d, sorte })) } } };
      return attendre(depose, 150);
    });
    const touches = (etat: EtatPartie) => auDepot(etat).filter((l) => l.degats.coloration.installe || l.degats.pourriture.installe).length;
    expect(touches(arrose)).toBe(0);
    // Le bois sec trop abîmé est parti : on compte ce qui reste intact.
    const intacts = (etat: EtatPartie) => auDepot(etat).length - touches(etat);
    expect(intacts(sec)).toBeLessThan(intacts(arrose));
  });
});

describe('la période humide (D-0330 P1, D-0332)', () => {
  const pendant = (etat: EtatPartie, aleas: Partial<EtatDesAleas>): EtatPartie => ({ ...etat, modules: { ...etat.modules, aleas: { ...(etat.modules.aleas as EtatDesAleas), ...aleas } } });
  const humide = { hiver: { premierJour: 0, dernierJour: 364 } };
  const coupe = (etat: EtatPartie) => (etat.modules.exploitation as EtatDeLExploitation).abattu;

  it('un camion ne va pas chercher le bois resté sur une piste', () => {
    // Un lot sur deux attend sur une piste.
    const lots = stocks(ete).lots.map(({ surPiste: _, ...l }): LotDeBois => (l.emplacement.type === 'bord_de_route' && l.id % 2 === 0 ? { ...l, surPiste: true } : l));
    const sec = { ...ete, modules: { ...ete.modules, stocks: { ...stocks(ete), lots } } };
    const surPiste = new Set(lots.filter((l) => l.surPiste).map((l) => l.id));
    const auBord = new Set(lots.filter((l) => l.emplacement.type === 'bord_de_route').map((l) => l.id));
    // Un parc scie vite ce qu'il reçoit : on regarde chaque jour ce qui y arrive.
    const livres = (depart: EtatPartie) => {
      const vus = new Set<number>();
      for (let etat = depart; etat.jourCourant < depart.jourCourant + 30; etat = attendre(etat, 1)) {
        for (const l of stocks(etat).lots) if (l.emplacement.type === 'stock_entree' && auBord.has(l.id)) vus.add(l.id);
      }
      return [...vus];
    };
    expect(livres(pendant(sec, humide)).length).toBeGreaterThan(0);
    expect(livres(pendant(sec, humide)).some((id) => surPiste.has(id))).toBe(false);
    expect(livres(sec).some((id) => surPiste.has(id))).toBe(true);
  });

  it('aucun chantier du bassin ne travaille, ni quand le danger de feu est extrême', () => {
    expect(coupe(attendre(pendant(ete, humide), 40))).toBe(coupe(ete));
    expect(coupe(attendre(pendant(ete, { dangerDeFeuExtreme: true }), 5))).toBe(coupe(ete));
    expect(coupe(attendre(ete, 40))).toBeGreaterThan(coupe(ete));
    expect(partie.vueDesEquipes(pendant(ete, humide)).arret).toBe('sol_humide');
    expect(partie.vueDesEquipes(pendant(ete, { dangerDeFeuExtreme: true })).arret).toBe('danger_de_feu');
  });

  it('avant la saison, une scierie vise un stock plus haut ; pendant, le bois sur piste ne compte plus (D-0332 P5)', () => {
    const scieries = creerPreparationDeLHiver(partie.monde, P, 20);
    const lire = (<T>(module: string) => ete.modules[module] as T) as LireModule;
    const scierie = partie.monde().scieries.find((s) => stocks(ete).lots.some((l) => l.emplacement.type === 'bord_de_route' && l.proprietaire === s.id))!;
    const lots = stocks(ete).lots.map((l): LotDeBois => ({ ...l, surPiste: true }));
    const sousLaPluie = pendant({ ...ete, modules: { ...ete.modules, stocks: { ...stocks(ete), lots } } }, humide);
    const lireHumide = (<T>(module: string) => sousLaPluie.modules[module] as T) as LireModule;
    // Tout son bois attend sur des pistes : elle vise plus haut quand la saison approche, pas avant.
    const cibles = Array.from({ length: 365 }, (_, jour) => scieries.cibleM3(scierie, 100, lireHumide, 365 + jour));
    expect(Math.min(...cibles)).toBe(2000);
    expect(Math.max(...cibles)).toBeGreaterThan(2000);
    expect(scieries.stockDisponibleM3(scierie, lireHumide, ete.jourCourant)).toBe(0);
    expect(scieries.stockDisponibleM3(scierie, lire, ete.jourCourant)).toBeGreaterThan(0);
  });

  it('le jour où les pistes se ferment, le joueur apprend que son bois y est bloqué', () => {
    const aLui = auJoueur(ete, (l) => l.id % 2 === 0);
    const lots = stocks(aLui).lots.map((l): LotDeBois => (l.proprietaire === 'joueur' ? { ...l, surPiste: true } : l));
    const demain = { hiver: { premierJour: ete.jourCourant + 1, dernierJour: ete.jourCourant + 20 } };
    const bloque = attendre(pendant({ ...aLui, modules: { ...aLui.modules, stocks: { ...stocks(aLui), lots } } }, demain), 3);
    expect(noms(bloque).filter((n) => n === 'bois_bloque_sur_piste')).toHaveLength(1);
    expect(partie.vueDuDepot(bloque).surPiste).toMatchObject({ pistesFermees: true });
  });
});
