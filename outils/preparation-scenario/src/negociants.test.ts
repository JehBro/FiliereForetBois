// Les négociants exportateurs dans la partie (D-0145, D-0220, D-0340, D-0345). Tests du développeur,
// sur un petit bassin : du bois leur est donné, parce qu'aux prix du départ ils n'en achètent presque pas.

import { describe, expect, it } from 'vitest';
import { depuisM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { capaciteConteneurM3, parametresDesDeparts } from '../../../noyau/src/bots/departs';
import { estPremierJourDeLAnnee } from '../../../noyau/src/temps/calendrier';
import type { EtatDesImpots } from '../../../noyau/src/partie-assemblee/impots-de-la-partie';
import type { EtatDesNegociants } from '../../../noyau/src/partie-assemblee/negociants';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks, LotDeBois } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const reglage = parametresDesDeparts(P);
const [negociant] = partie.monde().negociants;
const debut = partie.nouvellePartie(3);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const stocks = (etat: EtatPartie) => etat.modules.stocks as EtatDesStocks;
const aLui = (etat: EtatPartie) => stocks(etat).lots.filter((l) => l.proprietaire === negociant);
const depart = (etat: EtatPartie) => (etat.modules.negociants as EtatDesNegociants).dates[negociant];
const solde = (etat: EtatPartie) => (etat.modules.economie as EtatDeLEconomie).soldes[partie.monde().rangsDesComptes.get(negociant)!];

// Du chêne de troisième qualité au bord de la route, compté en conteneurs pleins.
function avecDuBois(conteneurs: number): EtatPartie {
  const essence = 'chene_pedoncule';
  const m3 = conteneurs * capaciteConteneurM3(partie.monde().essences[essence].densiteKgM3, reglage);
  const { lots, prochainLot } = stocks(debut);
  const lot: LotDeBois = { ...lots[0], id: prochainLot, proprietaire: negociant, unite: 0, essence, qualite: 'Q3', qualiteALAbattage: 'Q3', volume: depuisM3(m3), emplacement: { type: 'bord_de_route', parcelle: 0 } };
  return { ...debut, modules: { ...debut.modules, stocks: { ...stocks(debut), lots: [...lots, lot], prochainLot: prochainLot + 1 } } };
}

describe('un négociant du bassin', () => {
  it('ne paie rien tant qu’il n’a pas de quoi remplir un conteneur (D-0345 P2)', () => {
    const etat = attendre(avecDuBois(0.5), 40);
    expect(depart(etat)).toBeUndefined();
    expect(solde(etat)).toBe(partie.monde().tresoreriesDeDepart[negociant]);
  });

  it('réserve un départ, puis expédie : le bois sort du bassin et lui est payé', () => {
    const avant = avecDuBois(3);
    const reservee = attendre(avant, 2);
    const date = depart(reservee);
    expect(date).toBeGreaterThanOrEqual(reglage.echeanceDepartJours);
    const veille = attendre(reservee, date - reservee.jourCourant);
    expect(aLui(veille)).toHaveLength(1);

    const apres = attendre(veille, 2);
    expect(aLui(apres)).toHaveLength(0);
    expect(solde(apres)).not.toBe(solde(veille));
    const b = partie.bilanMatiere(apres);
    const ajoute = stocks(avant).lots.at(-1)!.volume;
    expect(b.stockInitial + ajoute + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
    const a = partie.bilanArgent(apres);
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
  });

  it('garde pour le départ suivant ce qui dépasse dix conteneurs', () => {
    const etat = attendre(avecDuBois(reglage.nbConteneursDepart + 2), reglage.echeanceDepartJours + 4);
    const reste = aLui(etat).reduce((s, l) => s + l.volume, 0);
    expect(reste).toBeGreaterThan(0);
    expect(depart(etat)).toBeGreaterThan(etat.jourCourant);
  });

  it('paie l’impôt sur son bénéfice le 31 décembre, bois en stock compris (D-0351 P3)', () => {
    const { impots, economie } = debut.modules as { impots: EtatDesImpots; economie: EtatDeLEconomie };
    const rang = partie.monde().rangsDesComptes.get(negociant)!;
    const gagne = (benefice: number): EtatPartie => {
      const soldes = economie.soldes.map((s, r) => (r === rang ? s + benefice : s));
      return { ...debut, modules: { ...debut.modules, economie: { ...economie, soldes }, impots } };
    };
    const jourDeLAn = [...Array(366).keys()].find((n) => n > 0 && estPremierJourDeLAnnee(debut.jourCourant + n))!;
    const impotPaye = (benefice: number) => {
      const avant = gagne(benefice);
      return solde(avant) - solde(attendre(avant, jourDeLAn));
    };
    const { reduit, plafond_reduit: plafond } = P.valeurs.taux_impot_societes as Record<string, number>;
    // Le reste de son année ne change pas, même s'il a perdu un peu sur un achat : l'écart entre deux
    // années bénéficiaires est l'impôt sur ce qu'il a gagné en plus.
    const benefice = (plafond * 100) / 4;
    expect(impotPaye(2 * benefice) - impotPaye(benefice)).toBe(Math.round(benefice * reduit));
  });
});
