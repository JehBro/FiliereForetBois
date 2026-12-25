// Tempête, scolytes, feu et vol dans la partie complète (D-0230 à D-0232, D-0238, D-0291,
// D-0327). Tests du développeur : chaque aléa est rendu certain, puis on compte le bois.

import { beforeAll, describe, expect, it } from 'vitest';
import { chablisAVendre } from '../../../noyau/src/foret/chablis';
import { volumeSurPied } from '../../../noyau/src/foret/croissance';
import type { EtatDeLaForet, UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { avancer, empreinte, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesAleas } from '../../../noyau/src/partie-assemblee/aleas-de-la-partie';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const PREMIER_OCTOBRE = 273;
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
const SANS_ALEA = { probabilite_tempete_majeure: 0, probabilite_vol_reseau: 0, chance_vol_bord_route: 0, seuil_annee_seche_z: -100, part_foret_brulee_an: { auvergne_rhone_alpes: 0 } };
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

it('après 18 mois, le bois au sol que personne n\'a pris devient du bois mort', () => {
  const { partie, jusquA } = monter({ probabilite_tempete_majeure: 1 });
  const etat = jusquA(partie.nouvellePartie(1), 3 * UN_AN + 1);
  for (const u of foret(etat)) for (const c of u.chablis ?? []) expect(etat.jourCourant - c.depuis).toBeLessThan(548);
  rienNeSePerd(partie, etat);
}, 90_000);

it('un été sec lance une épidémie de scolytes, qui tue 3 % des épicéas la première année', () => {
  const { partie, jusquA } = monter({ seuil_annee_seche_z: 100 });
  const veille = jusquA(partie.nouvellePartie(1), 243);
  const apres = jusquA(veille, 244);
  const epicea = (volume: number, u: Pick<UniteForestiere, 'essences'>, rang: number) =>
    volume * ((u.essences.find((e) => e.essence === 'epicea')?.dixMilliemes ?? 0) / 10_000) * partie.monde().unites[rang].surfaceM2;
  const debout = foret(veille).reduce((s, u, rang) => s + epicea(volumeSurPied(u.peuplement), u, rang), 0);
  const tues = foret(apres).reduce((s, u, rang) => s + chablisAVendre(u).reduce((t, c) => t + epicea(volumeSurPied(c), c, rang), 0), 0);
  expect(tues / debout).toBeGreaterThan(0.025);
  expect(tues / debout).toBeLessThan(0.035);
  expect(foret(apres).every((u) => chablisAVendre(u).every((c) => c.essences.every((e) => e.essence === 'epicea')))).toBe(true);
  expect(Object.keys(aleas(apres).scolytes.epidemies).length).toBeGreaterThan(0);
}, 60_000);

it('un feu détruit 70 % des arbres de la parcelle ; le bois brûlé ne se vend pas encore', () => {
  const { partie, jusquA } = monter({ part_foret_brulee_an: { auvergne_rhone_alpes: 1 } });
  const depart = partie.nouvellePartie(1);
  const etat = jusquA(depart, 1);
  const brulees = foret(etat).flatMap((u, rang) => (u.chablis !== undefined ? [{ u, avant: foret(depart)[rang] }] : []));
  expect(brulees.length).toBeGreaterThan(0);
  for (const { u } of brulees) {
    const brule = u.chablis!.reduce((s, c) => s + volumeSurPied(c), 0);
    expect(u.chablis!.every((c) => c.cause === 'feu')).toBe(true);
    if (u.peuplement.traitement !== 'irregulier') expect(brule / (brule + volumeSurPied(u.peuplement))).toBeCloseTo(0.7, 2);
    expect(chablisAVendre(u)).toEqual([]);
  }
}, 60_000);

it('un vol sur pied ne se voit qu\'à la visite suivante ; un vol au bord de la route se compte', () => {
  const { partie, jusquA, demander } = monter({ probabilite_vol_reseau: 12, chance_vol_bord_route: 1 });
  const { unites } = partie.monde();
  const rang = unites.findIndex((u) => u.exploitable && u.distanceARouteM < 200 && u.terrain === 'mecanisable');
  let etat = jusquA(donnerAuJoueur(partie.nouvellePartie(1), rang), 32);
  expect(aleas(etat).volsCaches.some((v) => v.unite === rang)).toBe(true);
  expect(partie.journalDuJoueur(etat).evenements.map((e) => e.nom)).not.toContain('vol_decouvert');
  etat = jusquA(demander(etat, 'forets', { type: 'commander_une_expertise', unite: rang }), 90);
  expect(partie.journalDuJoueur(etat).evenements.map((e) => e.nom)).toContain('vol_decouvert');
  expect((etat.modules.stocks as EtatDesStocks).sorti).toBeGreaterThan(0);
  rienNeSePerd(partie, etat);
}, 60_000);
