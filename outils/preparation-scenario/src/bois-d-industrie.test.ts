// D-0407 P2 : un lot sans rien à scier ne passe plus en séance, il se vend de gré à gré. Tests du développeur, sur un
// petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche, LotSurPied } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const PAS = 5;
const JOURS_SUIVIS = 180;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const sansRienAScier = (lot: LotSurPied) => lot.composants.every((c) => c.usage === 'industrie');

let depart: EtatPartie;
const vus = new Map<number, LotSurPied>();
beforeAll(() => {
  depart = attendre(partie.nouvellePartie(3), 30);
  for (let etat = depart; etat.jourCourant < JOURS_SUIVIS; etat = attendre(etat, PAS)) for (const lot of marche(etat).lots) vus.set(lot.id, lot);
}, 100_000);

describe('un lot sans rien à scier', () => {
  it('ne se présente jamais en séance : il se vend de gré à gré', () => {
    const lots = [...vus.values()].filter(sansRienAScier);
    expect(lots.length).toBeGreaterThan(0);
    for (const lot of lots) expect(lot).toMatchObject({ enSeance: false, enGreAGre: true });
    expect([...vus.values()].some((lot) => lot.enSeance)).toBe(true);
  });

  it('la fiche du joueur le dit une fois la forêt expertisée, et la séance demandée devient une vente de gré à gré', () => {
    const aMoi = (unite: number, expertises: EtatDesForets['expertises'] = {}): EtatPartie => ({ ...depart, modules: { ...depart.modules, forets: { ...(depart.modules.forets as EtatDesForets), expertises, acquises: { [unite]: 'joueur' }, achetees: { [unite]: { jour: 30, prix: 1_000_000, erreur: 1 } } } } });
    const occupees = new Set(marche(depart).lots.map((l) => l.unite));
    const releve = (unite: number) => {
      const { peuplement } = (depart.modules.croissance as EtatDeLaForet).unites[unite];
      return { jour: depart.jourCourant, ageJours: peuplement.traitement === 'irregulier' ? null : peuplement.ageJours, volumeParClasse: peuplement.volumeParClasse };
    };
    const expertisee = (unite: number) => aMoi(unite, { [unite]: releve(unite) });
    const coupeFermee = (unite: number) => partie.vueDeLaParcelle(expertisee(unite), unite).coupes.find((c) => !c.seanceOuverte && c.autorisationMois === 0);
    const unite = partie.monde().unites.findIndex((u, rang) => u.exploitable && !occupees.has(rang) && coupeFermee(rang) !== undefined);
    const { sorte } = coupeFermee(unite)!;
    expect(partie.vueDeLaParcelle(aMoi(unite), unite).coupes.every((c) => c.seanceOuverte)).toBe(true);
    const demande: CommandeDeForet = { type: 'vendre_une_coupe', unite, coupe: sorte, enSeance: true, prixMinimum: 1 };
    const etat = expertisee(unite);
    expect(partie.refus(etat, demande)).toBeNull();
    const vendue = avancer(partie.modules(), etat, [{ ...demande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
    const siens = marche(vendue).lots.filter((l) => l.unite === unite);
    expect(siens.length).toBeGreaterThan(0);
    for (const lot of siens) expect(lot).toMatchObject({ enSeance: false, enGreAGre: true });
  }, 60_000);
});
