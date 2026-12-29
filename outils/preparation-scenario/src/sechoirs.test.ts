// Les séchoirs du joueur (D-0352, U-0134) : ce qui se demande sec sèche avant de se vendre.
// Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { CARNET_VIDE, mettreAuSechoir } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import { AUCUN_SCIAGE, creerMarcheDesSciages, prixDeReferenceDuProduit } from '../../../noyau/src/partie-assemblee/marche-des-sciages';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import { coutCompletM3 } from '../../../noyau/src/partie-assemblee/sechage-des-scieries';
import { lireNombre } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const RICHE = 10_000_000_000;
const QUALITES = ['Q1', 'Q2', 'Q3'] as const;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
function acheterLaPremiere(etat: EtatPartie): EtatPartie {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  const riche = { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + RICHE - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? RICHE : x)) } } };
  const prix = partie.scieriesDuBassin(riche)[0].aVendre!.prixDemandeCentimes;
  const offre = { type: 'offrir_pour_une_scierie', scierie: 0, prix, pret: null, credit: false, scieurDeDepart: false, module: 'scierie_du_joueur', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant };
  return avancer(partie.modules(), riche, [offre as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
}
const carnet = (etat: EtatPartie) => (etat.modules.scierie as EtatDesScieries).carnets[0];
const depenses = (etat: EtatPartie, poste: string) =>
  partie.finances(etat).mois.flatMap((m) => m.mouvements).filter((m) => m.poste === poste).reduce((s, m) => s + m.montantCentimes, 0);

let achetee: EtatPartie;
let auTravail: EtatPartie;
beforeAll(() => {
  achetee = acheterLaPremiere(avancer(partie.modules(), partie.nouvellePartie(2), [], 366, P).etat);
  auTravail = achetee;
  for (let jour = 0; jour < 60 && carnet(auTravail).enSechage.length === 0; jour++) auTravail = attendre(auTravail, 1);
}, 120_000);

describe('le prix du sec', () => {
  it('au départ, il vaut le vert plus le séchage ; ce que rapporte le bois à la scierie ne change pas', () => {
    const marche = creerMarcheDesSciages(partie.monde, P);
    for (const { scie } of Object.values(partie.monde().essences)) {
      if (scie === undefined) continue;
      for (const q of QUALITES) {
        const { prixM3, prixDeVenteM3 } = marche.debouche(scie, q, false, AUCUN_SCIAGE);
        expect(prixDeReferenceDuProduit(scie, q) - scie.prixSciagesM3[q]).toBe(scie.seVendSec[q] ? coutCompletM3(scie.sechage) : 0);
        expect(prixM3).toBe(scie.prixSciagesM3[q]);
        expect(prixDeVenteM3).toBe(prixDeReferenceDuProduit(scie, q));
      }
    }
  });
});

describe('le séchoir', () => {
  it('prend ce que ses cellules contiennent encore, et laisse le reste dehors', () => {
    const tas = { essence: 'epicea', qualite: 'Q1' as const, certifie: false, volumeM3: 70 };
    const premier = mettreAuSechoir(CARNET_VIDE, tas, 10, 100);
    expect(premier.entreM3).toBe(70);
    const second = mettreAuSechoir(premier.carnet, tas, 11, 100);
    expect(second.entreM3).toBe(30);
    expect(mettreAuSechoir(second.carnet, tas, 12, 100)).toEqual({ carnet: second.carnet, entreM3: 0 });
  });

  it('garde les sciages le temps de leur cycle, puis les rend ; l\'énergie se paie', () => {
    const { enSechage } = carnet(auTravail);
    expect(enSechage.length).toBeGreaterThan(0);
    for (const { essence, qualite, sortLe } of enSechage) {
      const { seVendSec, sechage } = partie.monde().essences[essence].scie!;
      expect(seVendSec[qualite]).toBe(true);
      expect(sortLe - auTravail.jourCourant).toBeLessThanOrEqual(sechage.cycleJours);
    }
    // La scierie vide ses séchoirs les jours ouvrés : un lot prêt un samedi sort le lundi.
    const [premier] = enSechage;
    const sorti = attendre(auTravail, premier.sortLe - auTravail.jourCourant + 3);
    expect(carnet(sorti).enSechage.every((l) => l.sortLe > premier.sortLe)).toBe(true);
    expect(Math.abs(depenses(auTravail, 'sechage'))).toBeGreaterThan(0);
  }, 60_000);

  it('ne déborde jamais, et la scierie part avec les cellules qu\'il lui faut (P1)', () => {
    const { cellulesDeSechoir } = partie.monde().scieries[0];
    const placeM3 = cellulesDeSechoir * lireNombre(P, 'capacite_sechoir_m3');
    expect(cellulesDeSechoir).toBeGreaterThan(0);
    let etat = auTravail;
    for (let semaine = 0; semaine < 20; semaine++) {
      etat = attendre(etat, 7);
      expect(partie.mesScieries(etat)[0].carnet.sechoirs.occupeM3).toBeLessThanOrEqual(placeM3 + 1e-6);
    }
    const a = partie.bilanArgent(etat);
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
  }, 60_000);

  it('ce qui sèche compte dans le patrimoine', () => {
    const scierie = auTravail.modules.scierie as EtatDesScieries;
    const vide = { ...auTravail, modules: { ...auTravail.modules, scierie: { ...scierie, carnets: { ...scierie.carnets, 0: { ...scierie.carnets[0], enSechage: [] } } } } };
    const patrimoine = (e: EtatPartie) => JSON.stringify(partie.finances(e));
    expect(patrimoine(vide)).not.toBe(patrimoine(auTravail));
  });
});
