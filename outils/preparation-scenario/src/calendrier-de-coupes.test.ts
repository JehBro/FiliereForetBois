// Le calendrier de coupes du joueur (U-0150, D-0160 S10). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { calendrierDuJoueur } from '../../../noyau/src/partie-assemblee/calendrier-de-coupes';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { Contrat, EtatDesContratsDAppro } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDuPlan } from '../../../noyau/src/partie-assemblee/plan-de-gestion';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { anneeDe, moisPlusTard, premierJourDuMois } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const DEPART = 200;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const changer = <M extends object>(etat: EtatPartie, module: string, nouveau: Partial<M>): EtatPartie => ({ ...etat, modules: { ...etat.modules, [module]: { ...(etat.modules[module] as M), ...nouveau } } });
const jusquA = (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour, P).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) => {
  expect(partie.refus(etat, commande)).toBeNull();
  return avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
};
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const lots = (etat: EtatPartie, unite: number) => (etat.modules.marche as EtatDuMarche).lots.filter((l) => l.unite === unite);
const noms = (etat: EtatPartie, unite: number) => forets(etat).nouvelles.filter((n) => n.unite === unite).map((n) => n.nom);
const calendrier = (etat: EtatPartie) => partie.vueDesPrevisions(etat).calendrier;

const MOIS = moisPlusTard(premierJourDuMois(DEPART), 2);
let depart: EtatPartie;
let maForet: number;
let autre: number;
const programmer = (unite: number, mois = MOIS, valeurs: object = {}): CommandeDeForet => ({ type: 'programmer_une_coupe', unite, mois, demande: { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 9_000_000_000, ...valeurs } });

beforeAll(() => {
  const etat = jusquA(partie.nouvellePartie(3), DEPART);
  const aMoi = (rangs: number[]) => changer<EtatDesForets>(etat, 'forets', { acquises: Object.fromEntries(rangs.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(rangs.map((u) => [u, { jour: DEPART, prix: 1_000_000, erreur: 1 }])) });
  const marche = etat.modules.marche as EtatDuMarche;
  const occupees = new Set([...marche.lots, ...marche.retires, ...forets(etat).annonces].map((l) => l.unite));
  const libres = partie.monde().unites.flatMap((u, rang) => (rang % 20 === 0 && u.exploitable && !occupees.has(rang) ? [rang] : []));
  [maForet, autre] = libres.filter((rang) => partie.vueDeLaParcelle(aMoi([rang]), rang).coupes.some((c) => c.sorte === 'finale' && c.autorisationMois === 0));
  depart = aMoi([maForet, autre]);
}, 60_000);

describe('choisir le mois d’une coupe', () => {
  it('rien ne se vend avant le premier du mois choisi ; ce jour-là, la coupe part comme une demande du jour', () => {
    const inscrite = demander(depart, programmer(maForet));
    expect(noms(inscrite, maForet)).toContain('coupe_au_calendrier');
    expect(calendrier(inscrite).coupes).toMatchObject([{ unite: maForet, sorte: 'finale', mois: { numero: MOIS }, vente: { enSeance: true, prixMinimumCentimes: 9_000_000_000 }, auPlan: false }]);
    expect(partie.vueDesPrevisions(inscrite).ventes.mesCoupes).toMatchObject([{ unite: maForet, etat: 'au_calendrier', le: MOIS }]);
    const veille = jusquA(inscrite, MOIS);
    expect(lots(veille, maForet)).toEqual([]);
    const venue = jusquA(veille, MOIS + 1);
    expect(lots(venue, maForet).length).toBeGreaterThan(0);
    expect(noms(venue, maForet)).toContain('coupe_mise_en_vente');
    expect(calendrierDuJoueur(forets(venue))).toEqual([]);
  }, 60_000);

  it('une coupe se déplace, se retire, et une vente à la main la remplace', () => {
    const plusTard = moisPlusTard(MOIS, 3);
    const deplacee = demander(demander(depart, programmer(maForet)), programmer(maForet, plusTard));
    expect(calendrierDuJoueur(forets(deplacee)).map((c) => c.mois)).toEqual([plusTard]);
    expect(calendrierDuJoueur(forets(demander(deplacee, { type: 'deprogrammer_la_coupe', unite: maForet })))).toEqual([]);
    expect(calendrierDuJoueur(forets(demander(deplacee, { type: 'vendre_une_coupe', unite: maForet, coupe: 'finale', enSeance: true, prixMinimum: 9_000_000_000 })))).toEqual([]);
  });

  it('devenue impossible, elle quitte le calendrier et le joueur l’apprend ; une forêt vendue l’emporte sans bruit', () => {
    const inscrite = demander(depart, programmer(maForet));
    const saisieLaVeille = changer<EtatDesForets>(jusquA(inscrite, MOIS), 'forets', { saisies: [maForet] });
    const impossible = jusquA(saisieLaVeille, MOIS + 1);
    expect(noms(impossible, maForet)).toContain('coupe_du_calendrier_impossible');
    expect(calendrierDuJoueur(forets(impossible))).toEqual([]);
    const { [maForet]: _, ...acquises } = forets(inscrite).acquises;
    const vendue = jusquA(changer<EtatDesForets>(inscrite, 'forets', { acquises }), MOIS + 1);
    expect(noms(vendue, maForet)).not.toContain('coupe_du_calendrier_impossible');
    expect(calendrierDuJoueur(forets(vendue))).toEqual([]);
  }, 60_000);

  it('se refusent : un mois commencé ou trop lointain, la forêt d’un autre, une scierie qu’il n’a pas', () => {
    const refus = (commande: CommandeDeForet) => partie.refus(depart, commande);
    expect(refus(programmer(maForet, premierJourDuMois(DEPART)))).toBe('mois_impossible');
    expect(refus(programmer(maForet, MOIS + 1))).toBe('mois_impossible');
    expect(refus(programmer(maForet, moisPlusTard(premierJourDuMois(DEPART), 12)))).toBe('mois_impossible');
    expect(refus(programmer(partie.monde().unites.findIndex((_, u) => !(u in forets(depart).acquises))))).toBe('pas_a_vous');
    expect(refus({ type: 'programmer_une_coupe', unite: maForet, mois: MOIS, demande: { type: 'livrer_une_coupe', unite: maForet, coupe: 'finale', scierie: 0 } })).toBe('scierie_a_choisir');
    expect(refus({ type: 'deprogrammer_la_coupe', unite: maForet })).toBe('pas_au_calendrier');
  });

  it('une éclaircie se prévoit avec son type et son intensité, et se marque ainsi le mois venu (D-0403 P2)', () => {
    const jeune = partie.monde().unites.findIndex((u, rang) => {
      const etat = changer<EtatDesForets>(depart, 'forets', { acquises: { [rang]: 'joueur' } });
      const lesCoupes = u.exploitable && lots(depart, rang).length === 0 ? partie.vueDeLaParcelle(etat, rang).coupes.filter((c) => c.sorte === 'entretien') : [];
      return lesCoupes.some((c) => c.eclaircies.length > 0 && c.autorisationMois === 0);
    });
    const aMoi = changer<EtatDesForets>(depart, 'forets', { acquises: { [jeune]: 'joueur' }, achetees: { [jeune]: { jour: DEPART, prix: 1_000_000, erreur: 1 } } });
    const choix = calendrier(aMoi).forets.find((f) => f.unite === jeune)!.eclaircies;
    expect(choix.map(({ mode, taux }) => ({ mode, taux }))).toEqual(partie.vueDeLaParcelle(aMoi, jeune).coupes.find((c) => c.sorte === 'entretien')!.eclaircies.map(({ mode, taux }) => ({ mode, taux })));
    const { mode, taux } = choix.find((c) => c.mode === 'par_le_haut' && !c.parDefaut)!;
    const prevoir = (valeurs: object) => programmer(jeune, MOIS, { coupe: 'entretien', ...valeurs });
    expect(partie.refus(aMoi, prevoir({ eclaircie: { mode, taux: 0.9 } }))).toBe('eclaircie_impossible');
    expect(partie.refus(aMoi, programmer(jeune, MOIS, { eclaircie: { mode, taux } }))).toBe('eclaircie_impossible');
    const commande = prevoir({ eclaircie: { mode, taux } });
    expect(lireCommandeDeForet(commande)).toEqual(commande);
    const inscrite = demander(aMoi, commande);
    expect(calendrier(inscrite).coupes).toMatchObject([{ unite: jeune, eclaircie: { mode, taux } }]);
    expect(lots(jusquA(inscrite, MOIS + 1), jeune)[0].eclaircie).toMatchObject({ mode, taux });
  }, 60_000);

  it('une demande illisible se rejette à la réception', () => {
    expect(lireCommandeDeForet(programmer(maForet))).toEqual(programmer(maForet));
    for (const valeurs of [{ coupe: 'chablis' }, { unite: autre }, { sansAutorisation: true }, { type: 'retirer_la_coupe' }, { type: 'programmer_une_coupe', demande: null }]) expect(lireCommandeDeForet(programmer(maForet, MOIS, valeurs))).toBeNull();
    expect(lireCommandeDeForet({ ...programmer(maForet), mois: 'mars' })).toBeNull();
  });
});

describe('ce que le jeu montre et propose', () => {
  const plan: EtatDuPlan = { enVigueur: { agreeLe: DEPART, finLe: DEPART + 5_000, coupes: [] }, enInstruction: null };
  const avecPlan = (coupes: { unite: number; annee: number }[]) => changer<EtatDesForets>(depart, 'forets', { plan: { ...plan, enVigueur: { ...plan.enVigueur!, coupes: coupes.map((c) => ({ ...c, sorte: 'finale' as const })) } } });
  const cetteAnnee = anneeDe(DEPART);

  it('la proposition suit le plan : la coupe de l’année, dans l’année, au mois où il se vend le moins de bois', () => {
    const etat = avecPlan([{ unite: maForet, annee: cetteAnnee }, { unite: autre, annee: cetteAnnee + 8 }]);
    const { ventes, calendrier: { proposees } } = partie.vueDesPrevisions(etat);
    expect(proposees).toMatchObject([{ unite: maForet, sorte: 'finale', auPlan: true }]);
    const attendu = (mois: number) => ventes.bois.filter((b) => ventes.mois[b.mois] === mois).reduce((s, b) => s + b.aScierM3 + b.industrieM3, 0);
    const possibles = ventes.mois.slice(1).filter((m) => anneeDe(m) === cetteAnnee);
    expect(attendu(proposees[0].mois.numero)).toBe(Math.min(...possibles.map(attendu)));
  });

  it('une coupe déjà inscrite ne se propose plus, et le plan la reconnaît', () => {
    const inscrite = demander(avecPlan([{ unite: maForet, annee: cetteAnnee }]), programmer(maForet));
    expect(calendrier(inscrite)).toMatchObject({ proposees: [], coupes: [{ unite: maForet, auPlan: true }] });
  });

  describe('l’automatique (D-0397)', () => {
    const automatiser = (unite: number, active = true): CommandeDeForet => ({ type: 'automatiser_les_coupes', unite, active });
    const prevoir = () => {
      const etat = avecPlan([{ unite: maForet, annee: cetteAnnee }, { unite: autre, annee: cetteAnnee + 3 }]);
      // Une expertise sans erreur : le peuplement tel qu'il est.
      const { unites } = etat.modules.croissance as EtatDeLaForet;
      const photo = (u: number) => ({ jour: DEPART, ageJours: unites[u].peuplement.traitement === 'irregulier' ? null : unites[u].peuplement.ageJours, volumeParClasse: unites[u].peuplement.volumeParClasse });
      return changer<EtatDesForets>(etat, 'forets', { expertises: { [maForet]: photo(maForet), [autre]: photo(autre) } });
    };

    it('désactivé au départ : les coupes du plan ne partent pas seules', () => {
      const etat = prevoir();
      expect(calendrier(etat).automatique).toEqual({ actif: false, unite: expect.any(Number) });
      expect(calendrierDuJoueur(forets(jusquA(etat, MOIS + 1)))).toEqual([]);
    }, 60_000);

    it('activé, il inscrit la coupe de l’année au mois proposé, pas celle d’une autre année ; elle se vend ce mois-là', () => {
      const etat = prevoir();
      const [proposee] = calendrier(etat).proposees;
      const active = demander(etat, automatiser(autre));
      expect(calendrier(active).automatique.actif).toBe(true);
      expect(calendrierDuJoueur(forets(active)).map((c) => [c.demande.unite, c.mois])).toEqual([[maForet, proposee.mois.numero]]);
      const venue = jusquA(active, proposee.mois.numero + 1);
      expect(lots(venue, maForet).length).toBeGreaterThan(0);
      expect(noms(venue, maForet)).toEqual(expect.arrayContaining(['coupe_au_calendrier', 'coupe_mise_en_vente']));
    }, 60_000);

    it('une coupe retirée ne revient pas ; éteint, il laisse au calendrier ce qui y est', () => {
      const active = demander(prevoir(), automatiser(maForet));
      const retiree = demander(active, { type: 'deprogrammer_la_coupe', unite: maForet });
      expect(calendrierDuJoueur(forets(jusquA(retiree, MOIS + 1)))).toEqual([]);
      const eteint = demander(active, automatiser(maForet, false));
      expect(forets(eteint).coupesAutomatiques).toBeUndefined();
      expect(calendrierDuJoueur(forets(eteint))).toHaveLength(1);
    }, 60_000);

    it('il lui faut un plan agréé', () => {
      expect(partie.refus(depart, automatiser(maForet))).toBe('pas_de_plan');
      expect(calendrier(depart).automatique).toEqual({ actif: false, unite: null });
      expect(lireCommandeDeForet(automatiser(maForet))).toEqual(automatiser(maForet));
      expect(lireCommandeDeForet({ ...automatiser(maForet), active: 'oui' })).toBeNull();
    });
  });

  it('les chantiers déjà en file et ses contrats, mois par mois', () => {
    const contrat: Contrat = { id: 1, vendeur: 'joueur', scierie: 0, essence: 'chene_rouvre', volumeAnnuelM3: 1_200, dureeAns: 1, signeLe: DEPART, annees: 0, livreM3: 0, prix: {} as Contrat['prix'] };
    // Le jour où les équipes ont du travail change avec le rythme du marché.
    let occupees = depart;
    for (let semaine = 0; semaine < 20 && calendrier(occupees).parMois[0].enFileM3 === 0; semaine++) occupees = jusquA(occupees, occupees.jourCourant + 7);
    const etat = changer<EtatDesContratsDAppro>(occupees, 'contrats_d_appro', { contrats: [contrat] });
    const { parMois, attenteMois, moisPossibles, forets: possibles } = calendrier(etat);
    expect(parMois).toHaveLength(12);
    expect(parMois[0].enFileM3).toBeGreaterThan(0);
    expect(parMois[3].aLivrerM3).toBeCloseTo(100, -1);
    expect(parMois.every((m) => m.aRecevoirM3 === 0)).toBe(true);
    expect(attenteMois).toBeGreaterThan(0);
    expect(moisPossibles).toHaveLength(11);
    expect(possibles.map((f) => f.unite).sort()).toEqual([maForet, autre].sort());
  });
});
