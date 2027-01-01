// Tempête, scolytes, feu et vol dans la partie complète (D-0230 à D-0232, D-0238, D-0291,
// D-0327). Tests du développeur : chaque aléa est rendu certain, puis on compte le bois.

import { beforeAll, describe, expect, it } from 'vitest';
import { chablisAVendre } from '../../../noyau/src/foret/chablis';
import { volumeSurPied } from '../../../noyau/src/foret/croissance';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { avancer, empreinte, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesAleas } from '../../../noyau/src/partie-assemblee/aleas-de-la-partie';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { chargesDUneForet } from '../../../noyau/src/partie-assemblee/monde';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { lireNombre } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const PREMIER_OCTOBRE = 273;
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
const SANS_ALEA = { probabilite_tempete_majeure: 0, chance_vol_bord_route: 0, seuil_annee_seche_z: -100, part_foret_brulee_an: { auvergne_rhone_alpes: 0 } };
const avec = (valeurs: object) => ({ ...COMPLETS, valeurs: { ...COMPLETS.valeurs, ...SANS_ALEA, ...valeurs } });
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'auvergne_rhone_alpes', 10_000);

function monter(valeurs: object) {
  const p = avec(valeurs);
  const partie = assemblerLaPartie(() => bassin, p);
  const jusquA = (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour, p).etat;
  const demander = (etat: EtatPartie, module: string, commande: object) =>
    avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat;
  return { partie, jusquA, demander };
}
const foret = (etat: EtatPartie) => (etat.modules.croissance as EtatDeLaForet).unites;
const aleas = (etat: EtatPartie) => etat.modules.aleas as EtatDesAleas;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const auSol = (u: UniteForestiere) => chablisAVendre(u).reduce((s, c) => s + volumeSurPied(c), 0);
const donnerAuJoueur = (etat: EtatPartie, unite: number): EtatPartie => {
  const forets = etat.modules.forets as EtatDesForets;
  return { ...etat, modules: { ...etat.modules, forets: { ...forets, acquises: { ...forets.acquises, [unite]: 'joueur' }, achetees: { ...forets.achetees, [unite]: { jour: etat.jourCourant, prix: 1, erreur: 1 } } } } };
};
function rienNeSePerd(partie: ReturnType<typeof monter>['partie'], etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

describe('une tempête', () => {
  const { partie, jusquA, demander } = monter({ probabilite_tempete_majeure: 1 });
  let veille: EtatPartie;
  let lendemain: EtatPartie;
  let unAnApres: EtatPartie;
  let touchees: number[];
  beforeAll(() => {
    const octobre = jusquA(partie.nouvellePartie(1), PREMIER_OCTOBRE + 1);
    veille = jusquA(octobre, aleas(octobre).tempeteLe!);
    lendemain = jusquA(veille, veille.jourCourant + 1);
    touchees = foret(lendemain).flatMap((u, rang) => (auSol(u) > 0 ? [rang] : []));
    unAnApres = jusquA(lendemain, lendemain.jourCourant + UN_AN);
  }, 90_000);

  it('traverse 45 % de la forêt, en un couloir', () => {
    const { unites, surfaceHa } = partie.monde();
    const ha = touchees.reduce((s, rang) => s + unites[rang].surfaceM2, 0) / 10_000;
    expect(ha / surfaceHa).toBeGreaterThan(0.4);
    expect(ha / surfaceHa).toBeLessThan(0.5);
    // Dans un couloir, les unités touchées ont surtout des voisines touchées.
    const enTout = new Set(touchees);
    const voisines = touchees.flatMap((rang) => unites[rang].voisines);
    expect(voisines.filter((v) => enTout.has(v)).length / voisines.length).toBeGreaterThan(0.8);
  });

  it('couche des arbres sans en créer ni en perdre', () => {
    for (const rang of touchees) {
      const [avant, apres] = [foret(veille)[rang], foret(lendemain)[rang]];
      const attendu = volumeSurPied(avant.peuplement);
      // Le même jour peut être un premier du mois : la forêt a alors poussé.
      if (veille.jourCourant % 30 !== 0) expect(volumeSurPied(apres.peuplement) + auSol(apres)).toBeGreaterThanOrEqual(attendu);
      expect(apres.essences.reduce((s, e) => s + e.dixMilliemes, 0)).toBe(10_000);
    }
  });

  it('retire les coupes prévues, puis remet le bois au sol en vente, à prix bradé', () => {
    const enTout = new Set(touchees);
    expect(marche(lendemain).lots.some((l) => enTout.has(l.unite) && !l.chablis && l.revente === undefined)).toBe(false);
    const chablis = marche(jusquA(lendemain, lendemain.jourCourant + 31)).lots.filter((l) => l.chablis);
    expect(chablis.length).toBeGreaterThan(0);
    expect(chablis.every((l) => l.composants.every((c) => c.mortLe === veille.jourCourant))).toBe(true);
  });

  it('le bois au sol se vend et arrive déjà vieilli ; rien ne se perd', () => {
    // Une autre tempête a pu passer depuis : on ne suit que les arbres de la première.
    const deLaPremiere = (etat: EtatPartie) => foret(etat).reduce((s, u) => s + chablisAVendre(u).filter((c) => c.depuis === veille.jourCourant).reduce((t, c) => t + volumeSurPied(c) * u.surfaceM2, 0), 0);
    expect(deLaPremiere(unAnApres)).toBeLessThan(deLaPremiere(lendemain));
    rienNeSePerd(partie, unAnApres);
  });

  it('chez le joueur : il l\'apprend, le fait expertiser et le vend', () => {
    const { unites } = partie.monde();
    const rang = touchees.find((r) => unites[r].exploitable && unites[r].terrain === 'mecanisable')!;
    let etat = jusquA(donnerAuJoueur(veille, rang), veille.jourCourant + 1);
    expect(partie.journalDuJoueur(etat).evenements.map((e) => e.nom)).toContain('tempete');
    const sansExpertise = partie.vueDeLaParcelle(etat, rang).coupes[0];
    expect(sansExpertise).toMatchObject({ sorte: 'chablis', volumeM3: null, renouvellementCentimes: 0 });
    etat = jusquA(demander(etat, 'forets', { type: 'commander_une_expertise', unite: rang }), etat.jourCourant + 60);
    expect(partie.vueDeLaParcelle(etat, rang).coupes[0].volumeM3).toBeGreaterThan(0);
    const debout = volumeSurPied(foret(etat)[rang].peuplement);
    etat = demander(etat, 'forets', { type: 'vendre_une_coupe', unite: rang, coupe: 'chablis', enSeance: false, prixMinimum: 1 });
    expect(marche(etat).lots.filter((l) => l.unite === rang).every((l) => l.chablis)).toBe(true);
    expect(volumeSurPied(foret(etat)[rang].peuplement)).toBeGreaterThanOrEqual(debout);
  });

  it('la même graine donne la même tempête', () => {
    expect(empreinte(jusquA(partie.nouvellePartie(1), lendemain.jourCourant))).toBe(empreinte(lendemain));
  });
});

it('le bois au sol que personne n\'a pris perd de sa valeur, puis devient du bois mort', () => {
  const { partie, jusquA } = monter({ probabilite_tempete_majeure: 1 });
  const etat = jusquA(partie.nouvellePartie(1), 3 * UN_AN + 1);
  const { attente } = partie.monde();
  const auSolDepuis = (jours: number) => foret(etat).flatMap((u) => chablisAVendre(u)).filter((c) => etat.jourCourant - c.depuis >= jours);
  expect(auSolDepuis(UN_AN).length).toBeGreaterThan(0);
  for (const c of auSolDepuis(31)) expect(c.essences.every((e) => attente.plusBonARien(e.essence, c.depuis, etat.jourCourant - 31, false))).toBe(false);
  rienNeSePerd(partie, etat);
}, 90_000);

it('un été sec lance une épidémie de scolytes, qui tue 3 % des épicéas et des sapins la première année', () => {
  // Les forêts publiques qui font couper elles-mêmes sortent le bois mort le jour même : on compterait trop peu.
  const { partie, jusquA } = monter({ seuil_annee_seche_z: 100, part_vente_faconnee: { ...(COMPLETS.valeurs.part_vente_faconnee as object), publique: 0 } });
  const veille = jusquA(partie.nouvellePartie(1), 243);
  const apres = jusquA(veille, 244);
  // L'année est sèche : le sapin est attaqué comme l'épicéa (D-0231 S1).
  const hotes = (volume: number, u: Pick<UniteForestiere, 'essences'>, rang: number) =>
    volume * (u.essences.filter((e) => ['epicea', 'sapin'].includes(e.essence)).reduce((s, e) => s + e.dixMilliemes, 0) / 10_000) * partie.monde().unites[rang].surfaceM2;
  const debout = foret(veille).reduce((s, u, rang) => s + hotes(volumeSurPied(u.peuplement), u, rang), 0);
  const tues = foret(apres).reduce((s, u, rang) => s + chablisAVendre(u).reduce((t, c) => t + hotes(volumeSurPied(c), c, rang), 0), 0);
  expect(tues / debout).toBeGreaterThan(0.025);
  expect(tues / debout).toBeLessThan(0.035);
  expect(new Set(foret(apres).flatMap((u) => chablisAVendre(u).flatMap((c) => c.essences.map((e) => e.essence))))).toEqual(new Set(['epicea', 'sapin']));
  expect(Object.keys(aleas(apres).scolytes.epidemies).length).toBeGreaterThan(0);
}, 60_000);

it.each([
  ['éteint à son départ ne détruit que 70 % des arbres du dixième qui a brûlé', 1, 0.07],
  ['que personne n\'éteint détruit 70 % des arbres de la parcelle', 0, 0.7],
])('un feu %s ; le bois brûlé ne se vend pas encore (D-0334 P1)', (_, extinction, detruite) => {
  const { partie, jusquA } = monter({ part_foret_brulee_an: { auvergne_rhone_alpes: 0.2 }, chance_extinction_au_depart: extinction, part_parcelle_feu_naissant: 0.1 });
  const depart = partie.nouvellePartie(1);
  // On attend le premier.
  let etat = jusquA(depart, 1);
  while (foret(etat).every((u) => u.chablis === undefined) && etat.jourCourant < UN_AN) etat = jusquA(etat, etat.jourCourant + 1);
  const brulees = foret(etat).flatMap((u, rang) => (u.chablis !== undefined ? [{ u, avant: foret(depart)[rang] }] : []));
  expect(brulees.length).toBeGreaterThan(0);
  for (const { u } of brulees) {
    const brule = u.chablis!.reduce((s, c) => s + volumeSurPied(c), 0);
    expect(u.chablis!.every((c) => c.cause === 'feu')).toBe(true);
    if (u.peuplement.traitement !== 'irregulier') expect(brule / (brule + volumeSurPied(u.peuplement))).toBeCloseTo(detruite, 2);
    expect(chablisAVendre(u)).toEqual([]);
  }
}, 60_000);

it('un vol au bord de la route se compte', () => {
  const { partie, jusquA } = monter({ chance_vol_bord_route: 1 });
  const etat = jusquA(partie.nouvellePartie(1), 90);
  expect((etat.modules.stocks as EtatDesStocks).sorti).toBeGreaterThan(0);
  rienNeSePerd(partie, etat);
}, 60_000);

describe('la propagation d\'un feu que personne n\'éteint à son départ', () => {
  const PART_BRULEE = 0.03;
  // Quelques feux seulement, certains très grands : il faut beaucoup d'années pour une moyenne.
  const GRAINES = Array.from({ length: 40 }, (_, i) => i + 1);
  const { partie, jusquA } = monter({ part_foret_brulee_an: { auvergne_rhone_alpes: PART_BRULEE }, chance_extinction_au_depart: 0 });
  let fins: EtatPartie[];
  beforeAll(() => {
    fins = GRAINES.map((graine) => jusquA(partie.nouvellePartie(graine), UN_AN));
  }, 150_000);
  const brulees = (fin: EtatPartie) => foret(fin).flatMap((u, rang) => ((u.chablis ?? []).filter((c) => c.cause === 'feu').map((c) => ({ rang, jour: c.depuis }))));

  it('va de voisine en voisine, et peut en prendre plusieurs depuis la même parcelle (D-0333 P4)', () => {
    const { unites } = partie.monde();
    const voisinesBrulees = fins.flatMap((fin) => {
      const parJour = new Map<number, Set<number>>();
      for (const { rang, jour } of brulees(fin)) parJour.set(jour, (parJour.get(jour) ?? new Set()).add(rang));
      return [...parJour.values()].flatMap((rangs) => [...rangs].map((rang) => unites[rang].voisines.filter((v) => rangs.has(v)).length));
    });
    expect(Math.max(...voisinesBrulees)).toBeGreaterThan(2);
  });

  it('brûle en moyenne la part de forêt du fichier, selon la végétation', () => {
    const { unites } = partie.monde();
    const foretM2 = unites.reduce((s, u) => s + u.surfaceM2, 0);
    const part = fins.reduce((s, fin) => s + brulees(fin).reduce((x, { rang }) => x + unites[rang].surfaceM2, 0), 0) / GRAINES.length / foretM2;
    expect(part).toBeGreaterThan(PART_BRULEE / 3);
    expect(part).toBeLessThan(PART_BRULEE * 3);
  });
});


it('seuls les massifs de pin maritime de Nouvelle-Aquitaine sont équipés contre le feu au départ (D-0334 P5)', () => {
  const landes = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 5_000);
  const monde = assemblerLaPartie(() => landes, COMPLETS).monde();
  expect(monde.massifsEquipesDfci.size).toBeGreaterThan(0);
  // D-0084 : leurs propriétaires paient chaque mois leur cotisation par hectare, en plus de l'impôt.
  const parAn = (rang: number) => chargesDUneForet({ id: 'x', archetype: 'A2', unites: [rang], surfaceHa: 100 }, { ...monde, unites: monde.unites.map((u) => ({ ...u, surfaceM2: 1_000_000 })) }, COMPLETS) * 12;
  const [equipee, ordinaire] = [true, false].map((equipe) => monde.unites.findIndex((u) => monde.massifsEquipesDfci.has(u.massif) === equipe));
  expect((parAn(equipee) - parAn(ordinaire)) / 100).toBeCloseTo(lireNombre(COMPLETS, 'cotisation_dfci') * 100, 0);
  expect(monter({}).partie.monde().massifsEquipesDfci.size).toBe(0);
}, 60_000);
