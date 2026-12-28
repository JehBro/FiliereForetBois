// L'assurance des forêts du joueur (U-0153, D-0163 J2). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type ContexteDePas, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { creerAssurances } from '../../../noyau/src/partie-assemblee/assurances-des-forets';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { coutDeRenouvellement } from '../../../noyau/src/partie-assemblee/coupes';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import type { CauseDeChablis } from '../../../noyau/src/foret/chablis';
import { creerRenouvellement } from '../../../noyau/src/partie-assemblee/renouvellement';
import type { EtatDeLEconomie, EtatDesContrats } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { DossierDAide, EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const UNITE = 0;
const COMPLETE = { formule: 'incendie_tempete_neige', capitalParHa: 200_000 } as const; // 2 000 €/ha

const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const paye = (etat: EtatPartie, poste: string) => (etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === poste).reduce((s, m) => s + m.montant, 0);
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as EtatDeLEconomie;
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const surfaceHa = () => partie.monde().unites[UNITE].surfaceM2 / 10_000;

let depart: EtatPartie;
let assuree: EtatPartie;
beforeAll(() => {
  const neuve = enCaisse(attendre(partie.nouvellePartie(3), 30), 10_000_000);
  depart = { ...neuve, modules: { ...neuve.modules, forets: { ...forets(neuve), acquises: { [UNITE]: 'joueur' }, achetees: { [UNITE]: { jour: 30, prix: 1_000_000, erreur: 1 } } } } };
  assuree = demander(depart, { type: 'assurer_une_foret', unite: UNITE, garantie: COMPLETE });
}, 60_000);

describe('souscrire', () => {
  it('la grille donne trois capitaux pour chaque formule, et la prime suit la surface', () => {
    const { garantiesProposees } = partie.vueDeLaParcelle(depart, UNITE);
    expect(garantiesProposees).toHaveLength(6);
    expect(garantiesProposees.find((g) => g.garantie.formule === COMPLETE.formule && g.garantie.capitalParHa === COMPLETE.capitalParHa)!.primeCentimes).toBe(Math.round(813 * surfaceHa()));
  });

  it('la prime se paie tout de suite, et apparaît dans les comptes et le journal', () => {
    const { assurance, garantiesProposees } = partie.vueDeLaParcelle(assuree, UNITE);
    expect(assurance).toMatchObject({ garantie: COMPLETE, resiliee: false });
    expect(garantiesProposees).toEqual([]);
    expect(paye(assuree, 'prime_d_assurance')).toBe(-assurance!.primeCentimes);
    expect(noms(assuree)).toContain('assurance_souscrite');
  });

  it('refuse une forêt des autres, un second contrat, un capital hors grille et une demande illisible', () => {
    const assurer = (unite: number, garantie: object) => ({ type: 'assurer_une_foret', unite, garantie }) as CommandeDeForet;
    expect(partie.refus(depart, assurer(1, COMPLETE))).toBe('pas_a_vous');
    expect(partie.refus(assuree, assurer(UNITE, COMPLETE))).toBe('deja_assuree');
    expect(partie.refus(depart, assurer(UNITE, { ...COMPLETE, capitalParHa: 300_000 }))).toBe('garantie_inconnue');
    expect(partie.refus(depart, assurer(UNITE, { ...COMPLETE, formule: 'toString' }))).toBe('garantie_inconnue');
    expect(partie.refus(enCaisse(depart, 1), assurer(UNITE, COMPLETE))).toBe('tresorerie_insuffisante');
    expect(partie.refus(depart, { type: 'resilier_une_assurance', unite: UNITE })).toBe('pas_assuree');
    expect(lireCommandeDeForet({ type: 'assurer_une_foret', unite: UNITE })).toBeNull();
    expect(lireCommandeDeForet({ type: 'assurer_une_foret', unite: UNITE, garantie: COMPLETE, autre: 1 })).toEqual(assurer(UNITE, COMPLETE));
  });
});

describe('à l’échéance', () => {
  const laVeille = (etat: EtatPartie): EtatPartie => ({ ...etat, modules: { ...etat.modules, forets: { ...forets(etat), assurances: forets(etat).assurances.map((a) => ({ ...a, echeanceLe: etat.jourCourant })) } } });

  it('le contrat repart pour un an et la prime se repaie', () => {
    const suite = attendre(laVeille(assuree), 1);
    expect(forets(suite).assurances[0].echeanceLe).toBe(assuree.jourCourant + 365);
    expect(paye(suite, 'prime_d_assurance')).toBe(2 * paye(assuree, 'prime_d_assurance'));
  });

  it('arrêté, il couvre jusqu’à l’échéance puis se termine sans rien coûter', () => {
    const arretee = demander(assuree, { type: 'resilier_une_assurance', unite: UNITE });
    expect(partie.vueDeLaParcelle(arretee, UNITE).assurance!.resiliee).toBe(true);
    const finie = attendre(laVeille(arretee), 1);
    expect(partie.vueDeLaParcelle(finie, UNITE).assurance).toBeNull();
    expect(noms(finie)).toContain('assurance_terminee');
    expect(paye(finie, 'prime_d_assurance')).toBe(paye(assuree, 'prime_d_assurance'));
  });

  it('sans assez d’argent, la forêt n’est plus couverte, et le joueur l’apprend', () => {
    const ruinee = attendre(laVeille(enCaisse(assuree, 0)), 1);
    expect(forets(ruinee).assurances).toEqual([]);
    expect(noms(ruinee)).toContain('assurance_impayee');
  });

  it('une forêt vendue n’est plus assurée', () => {
    const vendue = { ...assuree, modules: { ...assuree.modules, forets: { ...forets(assuree), acquises: {} } } };
    expect(forets(attendre(vendue, 1)).assurances).toEqual([]);
  });
});

describe('après un sinistre', () => {
  // Les ordres passés aux autres modules, sans jouer de vrai sinistre.
  function indemniser(cause: CauseDeChablis, part: number, capitalParHa: number = COMPLETE.capitalParHa) {
    const ordres: Record<string, unknown>[] = [];
    const modules: Record<string, unknown> = { ...assuree.modules, forets: { ...forets(assuree), assurances: forets(assuree).assurances.map((a) => ({ ...a, capitalParHa })) } };
    const contexte = { jourDeJeu: assuree.jourCourant, lire: (module: string) => modules[module], ordonner: (_: string, ordre: Record<string, unknown>) => ordres.push(ordre) } as unknown as ContexteDePas;
    const avant = (assuree.modules.croissance as EtatDeLaForet).unites[UNITE];
    creerAssurances(partie.monde, P).indemniser(cause, UNITE, avant, Object.fromEntries(avant.essences.map((e) => [e.essence, part])), contexte);
    return ordres;
  }

  it('l’indemnité vaut le capital par hectare fois la surface détruite', () => {
    const [virement, nouvelle] = indemniser('tempete', 0.5);
    const attendu = Math.round(COMPLETE.capitalParHa * surfaceHa() * 0.5);
    expect(Math.abs((virement.montant as number) - attendu)).toBeLessThanOrEqual(1);
    expect(virement).toMatchObject({ vers: 'joueur', motif: { poste: 'indemnite_d_assurance' } });
    expect(nouvelle).toMatchObject({ nouvelle: { nom: 'indemnite_recue', montant: virement.montant } });
  });

  it('elle ne dépasse jamais la valeur des arbres détruits (D-0347)', () => {
    const montantAvec = (capitalParHa: number) => indemniser('tempete', 1, capitalParHa)[0].montant as number;
    // Un capital démesuré ne rapporte pas plus que les arbres.
    const plafond = montantAvec(1_000_000_000);
    expect(plafond).toBeLessThan(1_000_000_000 * surfaceHa());
    expect(montantAvec(2_000_000_000)).toBe(plafond);
  });

  it('les scolytes ne sont pas couverts', () => {
    expect(indemniser('scolytes', 1)).toEqual([]);
  });
});

describe('l’aide au renouvellement (U-0154, D-0348 P1)', () => {
  // Une forêt qu'il faut planter : une autre se ressème seule, et n'a rien à aider.
  const unites = () => (depart.modules.croissance as EtatDeLaForet).unites;
  const aPlanter = () => unites().find((u) => coutDeRenouvellement(u, partie.monde()) > 0)!;
  const seRessemeSeule = () => unites().find((u) => coutDeRenouvellement(u, partie.monde()) === 0)!;
  function replanter(cause: 'coupe_finale' | CauseDeChablis, id = 'joueur', avant = aPlanter()) {
    const ordres: Record<string, any>[] = [];
    const contexte = { jourDeJeu: depart.jourCourant, lire: (module: string) => depart.modules[module], ordonner: (_: string, ordre: Record<string, unknown>) => ordres.push(ordre) } as unknown as ContexteDePas;
    const proprietaire = { ...partie.monde().proprietaires[0], id, ...(id === 'joueur' ? { archetype: 'joueur' as const } : {}) };
    creerRenouvellement(partie.monde, P).replanter(cause, proprietaire, UNITE, avant, contexte);
    return ordres;
  }
  const dossier = () => replanter('tempete').find((o) => o.type === 'ouvrir_un_dossier_d_aide')!.dossier as DossierDAide;
  const avecDossier = (jusquAu?: number): EtatPartie => ({ ...depart, modules: { ...depart.modules, forets: { ...forets(depart), dossiersDAide: [{ ...dossier(), ...(jusquAu === undefined ? {} : { jusquAu }) }] } } });

  it('une coupe finale ordinaire n’ouvre aucun droit', () => {
    expect(JSON.stringify(replanter('coupe_finale'))).not.toContain('aide');
    expect(JSON.stringify(replanter('coupe_finale', partie.monde().proprietaires[0].id))).not.toContain('aide');
  });

  it('une forêt qui se ressème seule non plus', () => {
    expect(JSON.stringify(replanter('tempete', 'joueur', seRessemeSeule()))).not.toContain('aide');
  });

  it('après une tempête, un bot touche l’aide ; le joueur doit la demander', () => {
    expect(JSON.stringify(replanter('tempete', partie.monde().proprietaires[0].id))).toContain('aide_a_la_replantation');
    const siens = JSON.stringify(replanter('tempete'));
    expect(siens).not.toContain('aide_a_la_replantation');
    expect(siens).toContain('aide_a_demander');
  });

  it('demandée une fois, l’aide est promise ; une seconde demande est refusée', () => {
    const etat = avecDossier();
    expect(partie.vueDeLaParcelle(etat, UNITE).aide).toMatchObject({ montantCentimes: dossier().montant });
    const suite = demander(etat, { type: 'demander_l_aide', unite: UNITE });
    expect(noms(suite)).toContain('aide_accordee');
    expect((suite.modules.contrats as EtatDesContrats).echeances.some((e) => e.vers === 'joueur' && e.montant === dossier().montant)).toBe(true);
    expect(partie.refus(suite, { type: 'demander_l_aide', unite: UNITE })).toBe('pas_d_aide');
    expect(partie.refus(depart, { type: 'demander_l_aide', unite: UNITE })).toBe('pas_d_aide');
  });

  it('passé le délai, le droit est perdu', () => {
    expect(partie.vueDeLaParcelle(attendre(avecDossier(depart.jourCourant), 1), UNITE).aide).toBeNull();
  });
});
