// Les semaines d'achats, de chantiers et de camions du joueur (U-0147, D-0160 S7). Tests du développeur, sur un
// petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { ChantierDuPlan } from '../../../noyau/src/partie-assemblee/chantiers';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { lireOrdreDePlan, type OrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import type { VoyagePlanifie } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import { jourDeLaSemaine } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 365;
const SCIERIE = 0;
const CREDIT_INITIAL = 1_000_000;
const complets = parametresComplets(PARAMETRES_DU_JEU);
const P = { ...complets, valeurs: { ...complets.valeurs, credit_initial: CREDIT_INITIAL } };
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const planifier = (etat: EtatPartie, ordre: OrdreDePlan) => {
  expect(partie.refusDePlan(etat, ordre)).toBeNull();
  return demander(etat, 'plans', ordre);
};
const maScierie = (etat: EtatPartie) => partie.mesScieries(etat)[0];
const mesEquipes = (etat: EtatPartie) => partie.vueDesEquipes(etat);
const voyages = (etat: EtatPartie) => partie.vueDuDepot(etat).voyages;
const achats = (etat: EtatPartie, depuis: number) => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur' && v.jour >= depuis);
// Jusqu'au lundi `lundi`, puis `jours` de plus.
const jusquA = (etat: EtatPartie, jour: number) => attendre(etat, jour - etat.jourCourant);
function chercher(etat: EtatPartie, convient: (etat: EtatPartie) => boolean): EtatPartie {
  for (let jour = 0; jour < 400; jour++) {
    if (jourDeLaSemaine(etat.jourCourant, P) === 4 && convient(etat)) return etat;
    etat = attendre(etat, 1);
  }
  throw new Error('rien trouvé en quatre cents jours');
}

let scieur: EtatPartie;
beforeAll(() => {
  const arrivee = avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat;
  const { prixDemandeCentimes: prix, pretMaximumCentimes: montant } = partie.scieriesDuBassin(arrivee)[SCIERIE].aVendre!;
  const achetee = demander(arrivee, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: montant === 0 ? null : { montant, dureeAnnees: 15 }, credit: false, scieurDeDepart: true });
  scieur = chercher(achetee, (etat) => maScierie(etat).planDAchats.semaines[0].proposition.length > 0 && achats(jusquA(etat, etat.jourCourant + 10), maScierie(etat).planDAchats.semaines[0].lundi).length > 0);
}, 240_000);

describe('les semaines d\'achats', () => {
  const fixer = (etat: EtatPartie, lignes: Extract<OrdreDePlan, { type: 'planifier_les_achats' }>['lignes'], rang = 0) => ({ type: 'planifier_les_achats', scierie: SCIERIE, lundi: maScierie(etat).planDAchats.semaines[rang].lundi, lignes }) as const;

  it('une semaine vide n\'achète rien ; la suivante, pas fixée, reprend seule', () => {
    const { lundi } = maScierie(scieur).planDAchats.semaines[0];
    const fixee = planifier(scieur, fixer(scieur, []));
    expect(maScierie(fixee).planDAchats).toMatchObject({ niveau: 'manuel', semaines: [{ lundi, lignes: [] }, { lignes: null }, { lignes: null }, { lignes: null }] });
    expect(achats(jusquA(fixee, lundi + 7), lundi)).toEqual([]);
    expect(maScierie(jusquA(fixee, lundi + 1)).achats).toMatchObject({ lignes: [], semaineFixee: true });
    const ensuite = jusquA(fixee, lundi + 60);
    expect(maScierie(ensuite).achats.semaineFixee).toBe(false);
    expect(achats(ensuite, lundi + 7).length).toBeGreaterThan(0);
  }, 60_000);

  it('la proposition se valide telle quelle ; la semaine n\'achète que ces bois', () => {
    const { lundi, proposition } = maScierie(scieur).planDAchats.semaines[0];
    for (const l of proposition) expect(l.volumeM3ParSemaine > 0 && l.prixMaximalCentimesM3 > 0).toBe(true);
    const ordre = fixer(scieur, proposition);
    expect(lireOrdreDePlan(JSON.parse(JSON.stringify(ordre)), partie.boisDuBassin())).toEqual(ordre);
    const validee = planifier(planifier(scieur, { type: 'choisir_le_niveau_des_achats', scierie: SCIERIE, niveau: 'assiste' }), ordre);
    expect(maScierie(validee).planDAchats.niveau).toBe('assiste');
    const mardi = maScierie(jusquA(validee, lundi + 1)).achats;
    expect(mardi.lignes!.map(({ resteM3: _, ...l }) => l)).toEqual(proposition);
    expect(achats(jusquA(validee, lundi + 7), lundi).length).toBeGreaterThan(0);
  }, 60_000);

  it('une semaine rendue à l\'automatique se joue comme si de rien n\'était', () => {
    const rendue = planifier(planifier(scieur, fixer(scieur, [])), fixer(scieur, null));
    expect(attendre(rendue, 10).modules.marche).toEqual(attendre(scieur, 12).modules.marche);
  }, 60_000);

  it('une semaine commencée, trop lointaine ou d\'une scierie qui n\'est pas à lui se refuse', () => {
    const bonne = fixer(scieur, []);
    const refus = (valeurs: object) => partie.refusDePlan(scieur, { ...bonne, ...valeurs });
    expect(refus({})).toBeNull();
    expect(refus({ lundi: bonne.lundi - 7 })).toBe('semaine_commencee');
    expect(refus({ lundi: bonne.lundi + 1 })).toBe('commande_refusee');
    expect(refus({ lundi: bonne.lundi + 28 })).toBe('commande_refusee');
    expect(refus({ scierie: 1 })).toBe('scierie_inconnue');
  });
});

describe('les semaines de chantiers', () => {
  let depart: EtatPartie;
  let lundi: number;
  beforeAll(() => {
    // Une revente, un arrêt ou un autre chantier peuvent déplacer une date annoncée : on prend une semaine où elle tient.
    depart = chercher(scieur, (etat) => {
      const [semaine] = mesEquipes(etat).planDesChantiers.semaines;
      return semaine.proposition.length > 0 && commences(jusquA(etat, semaine.lundi + 7), semaine.proposition).length === semaine.proposition.length;
    });
    lundi = mesEquipes(depart).planDesChantiers.semaines[0].lundi;
  }, 120_000);
  const commences = (etat: EtatPartie, lignes: ChantierDuPlan[]) => lignes.filter((l) => !mesEquipes(etat).chantiers.some((c) => c.id === l.chantier && c.peutEtreDecale));

  it('le chantier proposé commence cette semaine-là ; hors du plan, il attend, puis commence après', () => {
    const { proposition } = mesEquipes(depart).planDesChantiers.semaines[0];
    const validee = planifier(depart, { type: 'planifier_les_chantiers', lundi, lignes: proposition });
    expect(commences(jusquA(validee, lundi + 7), proposition)).toEqual(proposition);
    const retenue = planifier(depart, { type: 'planifier_les_chantiers', lundi, lignes: [] });
    expect(mesEquipes(retenue).planDesChantiers.niveau).toBe('manuel');
    // La prévision connaît le plan : ces chantiers ne s'annoncent plus avant la fin de la semaine.
    expect(mesEquipes(retenue).chantiers.filter((c) => proposition.some((l) => l.chantier === c.id)).every((c) => c.debutPrevuLe! > lundi + 7)).toBe(true);
    expect(commences(jusquA(retenue, lundi + 7), proposition)).toEqual([]);
    expect(commences(jusquA(retenue, lundi + 60), proposition)).toEqual(proposition);
  }, 60_000);

  it('un chantier inconnu se refuse', () => {
    expect(partie.refusDePlan(depart, { type: 'planifier_les_chantiers', lundi, lignes: [{ chantier: 999_999, equipe: null }] })).toBe('chantier_inconnu');
  });
});

describe('les semaines de camions', () => {
  let depart: EtatPartie;
  let lundi: number;
  let proposition: VoyagePlanifie[];
  const auBord = (etat: EtatPartie) => (etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route').map((l) => l.id);
  const fixer = (lignes: VoyagePlanifie[] | null): OrdreDePlan => ({ type: 'planifier_les_camions', lundi, lignes });
  beforeAll(() => {
    // Le bois qui arrive au bord de la route le vendredi y est encore le lundi si le parc ou les camions manquent.
    // Une panne de la ligne peut laisser le parc plein : on prend une semaine où le plan tient.
    depart = chercher(scieur, (etat) => {
      const [semaine] = voyages(etat).plan.semaines;
      return semaine.proposition.length > 0 && repartisVides(jusquA(planifier(etat, { type: 'planifier_les_camions', lundi: semaine.lundi, lignes: semaine.proposition }), semaine.lundi + 7), semaine.lundi) === 0;
    });
    ({ lundi, proposition } = voyages(depart).plan.semaines[0]);
  }, 120_000);
  const repartisVides = (etat: EtatPartie, depuis: number) => partie.journalDuJoueur(etat).evenements.filter((e) => e.nom === 'camion_reparti_vide' && e.jour >= depuis).length;

  it('les camions que le jeu propose repartent rarement vides, même avec des pannes', () => {
    let reserves = 0;
    let vides = 0;
    for (let etat = scieur, semaine = 0; semaine < 25; semaine++, etat = attendre(etat, 7)) {
      const [{ lundi: duPlan, proposition: lignes }] = voyages(etat).plan.semaines;
      if (lignes.length === 0) continue;
      reserves += lignes.length;
      vides += repartisVides(jusquA(planifier(etat, { type: 'planifier_les_camions', lundi: duPlan, lignes }), duPlan + 7), duPlan);
    }
    expect(reserves).toBeGreaterThan(20);
    expect(vides / reserves).toBeLessThan(0.3);
  }, 120_000);

  it('valider la proposition réserve ses camions, et le bois part', () => {
    const validee = planifier(depart, fixer(proposition));
    expect(voyages(validee).reservations.map(({ unite, jour, voyages: n }) => ({ unite, jour, voyages: n }))).toEqual(proposition);
    expect(voyages(validee).plan).toMatchObject({ niveau: 'manuel', semaines: [{ lignes: proposition }, { lignes: null }, { lignes: null }] });
    const unites = new Set(proposition.map((v) => v.unite));
    // En volume : un camion peut n'emporter qu'une partie d'un lot.
    const auBordM3 = (etat: EtatPartie) => (etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route' && unites.has(l.unite) && auBord(validee).includes(l.id)).reduce((s, l) => s + l.volume, 0);
    expect(auBordM3(jusquA(validee, lundi + 7))).toBeLessThan(auBordM3(validee) * 0.99); // un peu de bois s'abîme aussi sur place
  }, 60_000);

  it('une semaine sans camion laisse le bois au bord de la route ; il part après', () => {
    const fixee = planifier(depart, fixer([]));
    const lundiMatin = jusquA(fixee, lundi);
    const restent = auBord(lundiMatin);
    expect(restent.length).toBeGreaterThan(0);
    expect(auBord(jusquA(lundiMatin, lundi + 7))).toEqual(expect.arrayContaining(restent));
    expect(auBord(jusquA(lundiMatin, lundi + 40)).filter((id) => restent.includes(id)).length).toBeLessThan(restent.length);
  }, 60_000);

  it('corriger sa semaine ne garde que les camions du nouveau plan, et l\'annulation se retient', () => {
    const corrigee = planifier(planifier(depart, fixer(proposition)), fixer([]));
    expect(voyages(corrigee)).toMatchObject({ reservations: [], annulations: proposition.length });
    const identique = planifier(planifier(depart, fixer(proposition)), fixer(proposition));
    expect(voyages(identique).annulations).toBe(0);
  }, 60_000);

  it('trop de camions, un jour hors de la semaine ou un bois inconnu se refusent', () => {
    const [une] = proposition;
    const refus = (...lignes: VoyagePlanifie[]) => partie.refusDePlan(depart, fixer(lignes));
    expect(refus({ ...une, voyages: 100_000 })).toBe('camions_pas_assez');
    expect(refus({ ...une, jour: lundi + 7 })).toBe('date_de_voyage_impossible');
    expect(refus({ ...une, unite: 999_999 })).toBe('aucun_bois_a_transporter');
    expect(refus(une, une)).toBe('commande_refusee');
  });
});

describe('lire une demande', () => {
  const lire = (recu: unknown) => lireOrdreDePlan(recu, partie.boisDuBassin());

  it('une demande illisible se rejette à la réception', () => {
    expect(lire({ type: 'choisir_le_niveau_des_camions', niveau: 'manuel', enTrop: 1 })).toEqual({ type: 'choisir_le_niveau_des_camions', niveau: 'manuel' });
    expect(lire({ type: 'planifier_les_camions', lundi: 7, lignes: null })).toEqual({ type: 'planifier_les_camions', lundi: 7, lignes: null });
    for (const recu of [
      null,
      { type: 'choisir_le_niveau_des_chantiers', niveau: 'parfait' },
      { type: 'choisir_le_niveau_des_achats', niveau: 'manuel' },
      { type: 'planifier_les_achats', scierie: 0, lundi: 7, lignes: [{ essence: 'toString' }] },
      { type: 'planifier_les_achats', scierie: 0, lundi: 7 },
      { type: 'planifier_les_chantiers', lundi: 7, lignes: [-1] },
      { type: 'planifier_les_camions', lundi: 7, lignes: [{ unite: 1, jour: 8, voyages: 0 }] },
    ]) expect(lire(recu)).toBeNull();
  });
});
