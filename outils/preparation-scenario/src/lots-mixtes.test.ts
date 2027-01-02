// D-0404 P2 : une scierie achète un lot dont elle ne scie pas toutes les essences, et revend les autres au bord de la
// route. Tests du développeur, sur un petit bassin dont toutes les scieries ne scient que des résineux.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { BoisDuChantier, EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { volumeTotal } from '../../../noyau/src/partie-assemblee/coupes';
import { creerExterieurDuBassin } from '../../../noyau/src/partie-assemblee/exterieur-du-bassin';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const PAS = 5;
const TROIS_ANS = 3 * 365;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'auvergne_rhone_alpes', 10_000);
const partie = assemblerLaPartie(() => bassin, P);
for (const scierie of partie.monde().scieries) scierie.resineuse = true;

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const chantiers = (etat: EtatPartie) => (etat.modules.exploitation as EtatDeLExploitation).bois;
const aRevendre = (b: BoisDuChantier) => b.composants.filter((c) => c.usage === 'revente');
const estResineux = (essence: string) => partie.monde().essences[essence].groupe === 'resineux';

let achete: EtatPartie;
let coupe: BoisDuChantier;
beforeAll(() => {
  achete = partie.nouvellePartie(1);
  const mixte = () => chantiers(achete).find((b) => !b.entame && aRevendre(b).length > 0);
  while (mixte() === undefined && achete.jourCourant < TROIS_ANS) achete = attendre(achete, PAS);
  coupe = mixte()!;
}, 60_000);

describe('un lot dont la scierie ne scie pas toutes les essences', () => {
  it('elle l’achète, et compte les autres essences au meilleur des deux prix, dehors moins le transport ou industrie (D-0407 P4)', () => {
    expect(coupe.composants.some((c) => c.usage === 'sciage')).toBe(true);
    for (const c of coupe.composants) if (c.usage !== 'industrie') expect(c.usage).toBe(estResineux(c.essence) ? 'sciage' : 'revente');
    const exterieur = creerExterieurDuBassin(partie.monde, P);
    const { essence, reventeM3 } = aRevendre(coupe)[0];
    const net = (qualite: 'Q1' | 'Q3') => exterieur.prixAuPortM3(essence, qualite, coupe.vente!.jour) - exterieur.transportAuPortM3(essence);
    expect(reventeM3).toBeLessThan(net('Q1'));
    expect(reventeM3).toBeGreaterThan(net('Q3'));
    expect(reventeM3).toBeGreaterThanOrEqual(partie.monde().essences[essence].prixIndustrieM3);
  });

  it('coupées, elles sont revendues et n’attendent jamais un camion pour la scierie ; rien ne se perd', () => {
    let etat = achete;
    while (chantiers(etat).some((b) => b.id === coupe.id) && etat.jourCourant < achete.jourCourant + TROIS_ANS) etat = attendre(etat, PAS);
    const dAUneScierie = (etat.modules.stocks as EtatDesStocks).lots.filter((l) => partie.monde().scieries.some((s) => s.id === l.proprietaire));
    expect(dAUneScierie.length).toBeGreaterThan(0);
    expect(dAUneScierie.filter((l) => !estResineux(l.essence))).toEqual([]);
    const { sorti, ...b } = partie.bilanMatiere(etat);
    expect(versM3(sorti - partie.bilanMatiere(achete).sorti)).toBeGreaterThan(0.5 * versM3(volumeTotal(aRevendre(coupe))));
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + sorti + b.perdu);
  }, 60_000);
});
