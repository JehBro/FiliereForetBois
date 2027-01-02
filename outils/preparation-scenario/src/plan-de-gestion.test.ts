// Le plan simple de gestion du joueur (U-0128, D-0154 A1 à A4, D-0198 K4, D-0248 P6). Tests du développeur,
// sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireNombre, lireTable } from '../../../noyau/src/parametres';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { CoupePrevue, EtatDuPlan } from '../../../noyau/src/partie-assemblee/plan-de-gestion';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { rotationDesEclaircies } from '../../../noyau/src/partie-assemblee/valeur-d-avenir';
import { moisPlusTard } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const M2_PAR_HA = 10_000;

const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const plan = (etat: EtatPartie) => forets(etat).plan!;
const unites = (etat: EtatPartie) => (etat.modules.croissance as EtatDeLaForet).unites;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const changer = <M extends object>(etat: EtatPartie, module: string, nouveau: Partial<M>): EtatPartie => ({ ...etat, modules: { ...etat.modules, [module]: { ...(etat.modules[module] as M), ...nouveau } } });
const agree = (etat: EtatPartie, coupes: CoupePrevue[], finLe = etat.jourCourant + 5_000): EtatPartie =>
  changer<EtatDesForets>(etat, 'forets', { plan: { enVigueur: { agreeLe: etat.jourCourant, finLe, coupes }, enInstruction: null } satisfies EtatDuPlan });
const nouvelles = (etat: EtatPartie) => forets(etat).nouvelles.map((n) => n.nom);
const payePourLePlan = (etat: EtatPartie) => -(etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === 'plan_de_gestion').reduce((s, m) => s + m.montant, 0);
const coupe = (etat: EtatPartie, unite: number, sorte: string) => partie.vueDeLaParcelle(etat, unite).coupes.find((c) => c.sorte === sorte)!;
const finale = (unite: number, annee = 1): CoupePrevue => ({ unite, sorte: 'finale', annee });

// Deux voisines à couper qui peuvent se réunir, puis de quoi passer le seuil du plan obligatoire.
let [a, b]: number[] = [];
let miennes: number[];
let aMoi: EtatPartie;
beforeAll(() => {
  const depart = attendre(partie.nouvellePartie(3), 30);
  const economie = depart.modules.economie as EtatDeLEconomie;
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  const riche = changer<EtatDeLEconomie>(depart, 'economie', { fluxExterieurs: economie.fluxExterieurs + 10_000_000_000 - economie.soldes[joueur], soldes: economie.soldes.map((s, r) => (r === joueur ? 10_000_000_000 : s)) });
  const avec = (rangs: number[]) => changer<EtatDesForets>(riche, 'forets', { acquises: Object.fromEntries(rangs.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(rangs.map((u) => [u, { jour: 30, prix: 1_000_000, erreur: 1 }])) });
  const { unites: duMonde } = partie.monde();
  const occupees = new Set([...(depart.modules.marche as EtatDuMarche).lots, ...(depart.modules.marche as EtatDuMarche).retires, ...forets(depart).annonces, ...forets(depart).promesses].map((x) => x.unite));
  const convient = (rang: number) => {
    const { peuplement } = unites(depart)[rang];
    return !occupees.has(rang) && duMonde[rang].exploitable && duMonde[rang].terrain !== 'cable' && peuplement.traitement === 'regulier' && peuplement.volumeParClasse.reduce((s, v) => s + v, 0) > 1_500_000;
  };
  const bonnes = duMonde.flatMap((_, rang) => (convient(rang) ? [rang] : []));
  for (const rang of bonnes) {
    const voisine = duMonde[rang].voisines.find((v) => duMonde[v].surfaceM2 < duMonde[rang].surfaceM2 && convient(v) && partie.refus(avec([rang, v]), { type: 'reunir_des_forets', unite: rang, avec: [v] }) === null);
    if (voisine !== undefined) {
      [a, b] = [rang, voisine];
      break;
    }
  }
  miennes = [a, b];
  const surfaceHa = () => miennes.reduce((s, u) => s + duMonde[u].surfaceM2, 0) / M2_PAR_HA;
  for (const rang of bonnes) if (surfaceHa() < lireNombre(P, 'seuil_psg_ha') && !miennes.includes(rang)) miennes.push(rang);
  aMoi = avec(miennes);
}, 100_000);

describe('faire un plan', () => {
  it('le programme proposé se dépose tel quel, se paie à l’hectare et s’agrée six mois plus tard', () => {
    const vue = partie.vueDeLaParcelle(aMoi, a);
    expect([vue.documentDeGestion, vue.plan!.obligatoire, vue.plan!.avenant]).toEqual(['a_faire', true, null]);
    const { programme: coupes, coutCentimes, annees } = vue.plan!.nouveau!;
    expect(coupes.length).toBeGreaterThan(0);
    expect(annees).toHaveLength(lireNombre(P, 'duree_psg_ans') + 1);
    const { forfait, par_ha: parHa } = lireTable(P, 'cout_psg');
    expect(coutCentimes).toBe(Math.round((forfait + parHa * vue.plan!.surfaceHa) * 100));
    const depose = demander(aMoi, { type: 'faire_un_plan', unite: a, coupes });
    expect(payePourLePlan(depose)).toBe(coutCentimes);
    expect(plan(depose)).toMatchObject({ enVigueur: null, enInstruction: { type: 'plan', reponseLe: moisPlusTard(aMoi.jourCourant, 6) } });
    expect(partie.vueDeLaParcelle(depose, a).plan).toMatchObject({ nouveau: null, avenant: null });
    const accepte = attendre(depose, moisPlusTard(aMoi.jourCourant, 6) - depose.jourCourant + 1);
    expect(plan(accepte).enVigueur!.coupes).toHaveLength(coupes.length);
    expect(nouvelles(accepte)).toEqual(expect.arrayContaining(['plan_depose', 'plan_agree']));
    expect(partie.vueDeLaParcelle(accepte, a).documentDeGestion).toBe('plan_agree');
  });

  it('une futaie régulière repasse en éclaircie une rotation après la dernière (D-0406 P1)', () => {
    const premiere = (eclaircieLe: number) => {
      const etat = changer<EtatDeLaForet>(aMoi, 'croissance', { unites: unites(aMoi).map((u, rang) => (miennes.includes(rang) ? { ...u, eclaircieLe } : u)) });
      const annees = partie.vueDeLaParcelle(etat, a).plan!.nouveau!.programme.filter((c) => c.sorte === 'entretien').map((c) => c.annee);
      expect(annees.length).toBeGreaterThan(0);
      return Math.min(...annees);
    };
    const rotation = rotationDesEclaircies(P);
    const longtempsAvant = aMoi.jourCourant - 2 * rotation * 365;
    expect(premiere(aMoi.jourCourant) - premiere(longtempsAvant)).toBeGreaterThanOrEqual(Math.floor(rotation));
  });

  it('refuse la forêt d’un autre, une année hors du plan, une seconde demande et un changement sans plan', () => {
    const autre = partie.monde().unites.findIndex((_, rang) => !miennes.includes(rang));
    const refus = (type: 'faire_un_plan' | 'modifier_le_plan', coupes: CoupePrevue[], etat = aMoi) => partie.refus(etat, { type, unite: a, coupes });
    expect(refus('faire_un_plan', [])).toBeNull();
    expect([refus('faire_un_plan', [finale(autre, 3)]), refus('faire_un_plan', [finale(a, 40)]), refus('modifier_le_plan', [])]).toEqual(['programme_impossible', 'programme_impossible', 'pas_de_plan']);
    const depose = demander(aMoi, { type: 'faire_un_plan', unite: a, coupes: [] });
    expect([refus('faire_un_plan', [], depose), partie.refus(depose, { type: 'reunir_des_forets', unite: a, avec: [b] })]).toEqual(['plan_en_instruction', 'plan_en_instruction']);
    expect(partie.refus(aMoi, { type: 'faire_un_plan', unite: autre, coupes: [] })).toBe('pas_a_vous');
    expect(lireCommandeDeForet({ type: 'faire_un_plan', unite: 0, coupes: [{ unite: 0, sorte: 'chablis', annee: 2 }] })).toBeNull();
  });
});

describe('couper avec un plan', () => {
  it('une coupe du programme, à quatre ans près, se fait sans demander ; une autre attend', () => {
    expect(coupe(aMoi, a, 'finale').autorisationMois).toBe(4);
    expect(coupe(agree(aMoi, [finale(a, 5)]), a, 'finale')).toMatchObject({ autorisationMois: 0, prevueAuPlanPour: 4 * 365, amendeEncourueCentimes: null });
    for (const coupes of [[finale(a, 6)], [finale(b)], [{ ...finale(a), sorte: 'entretien' as const }]]) expect(coupe(agree(aMoi, coupes), a, 'finale')).toMatchObject({ autorisationMois: 4, prevueAuPlanPour: null });
  });

  it('elle se vend tout de suite, puis quitte le programme', () => {
    const etat = agree(aMoi, [finale(a), finale(b)]);
    const vendue = attendre(demander(etat, { type: 'vendre_une_coupe', unite: a, coupe: 'finale', enSeance: false, prixMinimum: 1 }), 60);
    expect(nouvelles(vendue)).toContain('coupe_vendue');
    expect((vendue.modules.marche as EtatDuMarche).lots.some((l) => l.unite === a)).toBe(false);
    expect(plan(vendue).enVigueur!.coupes).toEqual([finale(b)]);
  });

  it('un plan terminé n’autorise plus rien', () => {
    const fini = attendre(agree(aMoi, [finale(a)], aMoi.jourCourant + 3), 5);
    expect(nouvelles(fini)).toContain('plan_termine');
    expect(plan(fini).enVigueur).toBeNull();
    expect(coupe(fini, a, 'finale').autorisationMois).toBe(4);
  });
});

describe('changer avec un avenant', () => {
  const prevu = () => agree(aMoi, [finale(a, 3), finale(b, 3), { unite: b, sorte: 'entretien', annee: 2 }]);
  const cout = Math.round(lireNombre(P, 'cout_avenant_psg') * 100);

  it('un nouveau programme remplace l’ancien à la réponse, sans changer la fin du plan', () => {
    const etat = prevu();
    const demande = demander(etat, { type: 'modifier_le_plan', unite: a, coupes: [finale(b, 4)] });
    expect([payePourLePlan(demande), plan(demande).enVigueur!.coupes.length]).toEqual([cout, 3]);
    const accepte = attendre(demande, 190);
    expect(plan(accepte).enVigueur).toEqual({ ...plan(etat).enVigueur, coupes: [finale(b, 4)] });
    expect(nouvelles(accepte)).toContain('avenant_agree');
  });

  it('deux forêts ne se réunissent qu’à la réponse, et leur programme les suit', () => {
    const etat = prevu();
    expect(partie.vueDeLaParcelle(etat, a).redessin!.avenant).toEqual({ coutCentimes: cout, mois: 6 });
    const demande = demander(etat, { type: 'reunir_des_forets', unite: a, avec: [b] });
    expect(payePourLePlan(demande)).toBe(cout);
    expect(unites(attendre(demande, 30))[b].surfaceM2).toBeGreaterThan(0);
    const reunie = attendre(demande, 190);
    expect(unites(reunie)[b].surfaceM2).toBe(0);
    expect(nouvelles(reunie)).toContain('forets_reunies');
    expect(plan(reunie)).toMatchObject({ enInstruction: null, enVigueur: { coupes: [{ unite: a, sorte: 'entretien', annee: 2 }, finale(a, 3)] } });
  });

  it('une forêt mise en vente entre-temps garde ses limites', () => {
    const demande = demander(prevu(), { type: 'reunir_des_forets', unite: a, avec: [b] });
    const enVente = attendre(demander(demande, { type: 'vendre_la_foret', unite: b, prixMinimum: 1_000_000_000_000 }), 190);
    expect(nouvelles(enVente)).toContain('avenant_sans_effet');
    expect(unites(enVente)[b].surfaceM2).toBeGreaterThan(0);
  });
});
