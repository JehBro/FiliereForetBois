// Protéger ses forêts du feu (U-0078, D-0232 I1 ter et I4). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type ContexteDePas, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { creerFeux } from '../../../noyau/src/partie-assemblee/feux-de-la-partie';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { lireNombre, lireTable } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'occitanie', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const UNITE = 0;
const JUILLET = 181;

const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const paye = (etat: EtatPartie) => (etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === 'debroussaillement').reduce((s, m) => s + m.montant, 0);
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as EtatDeLEconomie;
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const avecForets = (etat: EtatPartie, changees: Partial<EtatDesForets>): EtatPartie => ({ ...etat, modules: { ...etat.modules, forets: { ...forets(etat), ...changees } } });
const laVeille = (etat: EtatPartie) => avecForets(etat, { debroussaillees: forets(etat).debroussaillees.map((d) => ({ ...d, echeanceLe: etat.jourCourant })) });
const RICHE = 100_000_000_000;

let depart: EtatPartie;
let propre: EtatPartie;
beforeAll(() => {
  depart = avecForets(enCaisse(partie.nouvellePartie(3), RICHE), { acquises: { [UNITE]: 'joueur' }, achetees: { [UNITE]: { jour: 0, prix: 1_000_000, erreur: 1 } } });
  propre = demander(depart, { type: 'debroussailler_une_foret', unite: UNITE });
}, 60_000);

describe('débroussailler sa forêt', () => {
  it('le premier passage se paie à la surface, l\'entretien moins cher l\'année suivante (D-0248 P5)', () => {
    const { premiere_fois_m2: premier, entretien_annuel_m2: entretien } = lireTable(P, 'cout_debroussaillement');
    const surfaceM2 = partie.monde().unites[UNITE].surfaceM2;
    expect(paye(propre)).toBe(-Math.round(premier * surfaceM2 * 100));
    const suite = attendre(laVeille(propre), 1);
    expect(paye(suite) - paye(propre)).toBe(-Math.round(entretien * surfaceM2 * 100));
    expect(partie.vueDeLaParcelle(suite, UNITE).debroussaillement!.entretien).toEqual({ echeanceLe: propre.jourCourant + 365, arrete: false });
    expect(partie.bilanArgent(suite).fluxExterieurs).toBe((suite.modules.economie as EtatDeLEconomie).fluxExterieurs);
  });

  it('refus : deux fois la même forêt, celle d\'un autre, sans argent, rien à arrêter', () => {
    const debroussailler = (unite: number): CommandeDeForet => ({ type: 'debroussailler_une_foret', unite });
    expect(partie.refus(propre, debroussailler(UNITE))).toBe('deja_debroussaillee');
    expect(partie.refus(depart, debroussailler(1))).toBe('pas_a_vous');
    expect(partie.refus(enCaisse(depart, 100), debroussailler(UNITE))).toBe('tresorerie_insuffisante');
    expect(partie.refus(depart, { type: 'arreter_le_debroussaillement', unite: UNITE })).toBe('pas_debroussaillee');
  });

  it('arrêté, impayé ou vendu : l\'effet finit à l\'échéance, ou avec la propriété', () => {
    const arretee = demander(propre, { type: 'arreter_le_debroussaillement', unite: UNITE });
    expect(partie.vueDeLaParcelle(arretee, UNITE).debroussaillement!.entretien!.arrete).toBe(true);
    const finie = attendre(laVeille(arretee), 1);
    expect(partie.vueDeLaParcelle(finie, UNITE).debroussaillement!.entretien).toBeNull();
    expect(noms(finie)).toContain('debroussaillement_termine');
    expect(noms(attendre(laVeille(enCaisse(propre, 100)), 1))).toContain('debroussaillement_impaye');
    expect(forets(attendre(avecForets(propre, { acquises: {} }), 1)).debroussaillees).toEqual([]);
  }, 30_000);
});

describe('le feu dans une forêt débroussaillée', () => {
  // Tous les feux de plusieurs étés, dans un bassin où tout est débroussaillé ou rien.
  function partsDetruites(debroussaillees: EtatDesForets['debroussaillees']): number[] {
    const modules: Record<string, unknown> = { ...depart.modules, forets: { ...forets(depart), debroussaillees } };
    const parts: number[] = [];
    for (let graine = 1; graine <= 6; graine++) {
      const contexte = {
        graine, jourDeJeu: JUILLET, parametres: P, lire: (nom: string) => modules[nom],
        ordonner: (nom: string, ordre: { type: string; coups?: { parts: Record<string, number> }[] }) => {
          if (nom === 'croissance' && ordre.type === 'abattre') parts.push(...ordre.coups!.map((c) => Math.max(...Object.values(c.parts))));
        },
        uniforme: () => 0.5, tirerEntierPourObjet: (_: string, min: number) => min, tirerEntier: (min: number) => min,
      } as unknown as ContexteDePas;
      creerFeux(partie.monde, P).bruler(contexte);
    }
    return parts;
  }

  it('détruit la moitié moins d\'arbres (D-0241 R3)', () => {
    const toutes = partie.monde().unites.map((_, unite) => ({ unite, echeanceLe: 1000, arretee: false }));
    const [sans, avec] = [partsDetruites([]), partsDetruites(toutes)];
    // Le plus petit feu : il n'a brûlé qu'un coin de sa parcelle (D-0334 P1).
    const coin = lireNombre(P, 'part_parcelle_feu_naissant');
    expect(Math.min(...sans)).toBeCloseTo(0.7 * coin, 10);
    expect(Math.min(...avec)).toBeCloseTo(0.35 * coin, 10);
  }, 60_000);
});
