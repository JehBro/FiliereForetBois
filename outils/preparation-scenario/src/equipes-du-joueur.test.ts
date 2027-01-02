// Le joueur monte une équipe de chantier et lui confie les coupes de sa scierie (D-0092, D-0235
// E4, D-0247, D-0258, D-0272). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeChantier, type EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import { lireCommandeDEquipe, type MontageDEquipe } from '../../../noyau/src/partie-assemblee/equipes-du-joueur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { jourDeLaSemaine } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

// Le 2 du mois : les charges du premier sont déjà payées.
const ARRIVEE = 366;
const RICHE = 10_000_000_000;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const caisse = (etat: EtatPartie) => partie.situationDuJoueur(etat).tresorerieCentimes;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const monter = (chaine: MontageDEquipe['chaine'], pret: MontageDEquipe['pret'] = null): MontageDEquipe => ({ type: 'monter_une_equipe', chaine, pret });
const modele = (etat: EtatPartie, chaine: MontageDEquipe['chaine']) => partie.vueDesEquipes(etat).modeles.find((m) => m.chaine === chaine)!;
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}
function completer(depart: EtatPartie, equipe = 1): EtatPartie {
  let etat = depart;
  for (let mois = 0; mois < 60; mois++) {
    if (partie.vueDesEquipes(etat).equipes[equipe - 1].etat !== 'incomplete') return etat;
    etat = attendre(etat, 30);
  }
  throw new Error('équipe jamais au complet en cinq ans');
}

let arrivee: EtatPartie;
beforeAll(() => {
  arrivee = attendre(partie.nouvellePartie(1), ARRIVEE);
}, 60_000);

describe('monter une équipe', () => {
  it('le devis suit D-0258 : machines, aide de 20 ou 40 %, salariés, capacité', () => {
    expect(modele(arrivee, 'mecanisee')).toMatchObject({ prixCentimes: 83_000_000, aideCentimes: 16_600_000, salaries: 2, capaciteM3ParMois: 1_500, salairesMensuelsCentimes: 540_000 });
    expect(modele(arrivee, 'cable')).toMatchObject({ prixCentimes: 32_600_000, aideCentimes: 12_800_000, salaries: 3 });
    expect(modele(arrivee, 'cheval')).toMatchObject({ prixCentimes: 1_300_000, aideCentimes: 400_000, salaries: 2 });
    // 3 000 € par an pour le cheval, 10 % de 3 000 € pour l'équipement.
    expect(modele(arrivee, 'cheval').entretienMensuelCentimes).toBe(25_000 + 2_500);
  });

  it('le joueur paie le prix moins l\'aide ; les machines entrent dans ses biens', () => {
    const achetee = demander(arrivee, 'materiel_du_joueur', monter('cheval'));
    expect(caisse(arrivee) - caisse(achetee)).toBe(900_000);
    // À un jour d'amortissement près.
    expect(Math.abs(partie.valeurNette(achetee) - partie.valeurNette(arrivee) - 400_000)).toBeLessThan(1_000);
    expect(partie.vueDesEquipes(achetee).equipes).toMatchObject([{ id: 1, chaine: 'cheval', etat: 'incomplete', salaries: 0, salariesVoulus: 2 }]);
    rienNeSePerd(achetee);
  });

  it('sans argent ni prêt, c\'est refusé ; la banque prête 60 % du prix, gagés sur les machines', () => {
    const { pretMaximumCentimes: montant } = modele(arrivee, 'mecanisee');
    expect(montant).toBe(0.6 * 83_000_000);
    expect(partie.refusDEquipe(arrivee, monter('mecanisee'))).toBe('tresorerie_insuffisante');
    expect(partie.refusDEquipe(arrivee, monter('mecanisee', { montant: montant + 100, dureeAnnees: 7 }))).toBe('plafond_emprunt_depasse');
    expect(partie.refusDEquipe(arrivee, monter('mecanisee', { montant, dureeAnnees: 7 }))).toBeNull();
    const achetee = demander(arrivee, 'materiel_du_joueur', monter('mecanisee', { montant, dureeAnnees: 7 }));
    expect(caisse(achetee)).toBe(caisse(arrivee) - (83_000_000 - 16_600_000) + montant);
  });

  it('les salariés arrivent un premier du mois, avec trois chances sur dix par poste ; le salaire suit l\'embauche', () => {
    const equipes = 40;
    let etat = enCaisse(arrivee, RICHE);
    for (let i = 0; i < equipes; i++) etat = demander(etat, 'materiel_du_joueur', monter('manuelle'));
    const recrutes = (e: EtatPartie) => partie.vueDesEquipes(e).equipes.reduce((s, x) => s + x.salaries, 0);
    const avant = recrutes(etat);
    const ouverts = 3 * equipes - avant;
    const plusTard = attendre(etat, 30);
    const part = (recrutes(plusTard) - avant) / ouverts;
    expect(part).toBeGreaterThan(0.15);
    expect(part).toBeLessThan(0.45);
    rienNeSePerd(plusTard);
  }, 60_000);

  it('une équipe au complet coûte chaque mois ses salaires et son entretien, même sans chantier', () => {
    const etat = completer(demander(enCaisse(arrivee, RICHE), 'materiel_du_joueur', monter('mecanisee')));
    expect(noms(etat)).toContain('equipe_complete');
    expect(partie.situationDuJoueur(etat).objectifsAtteints).toContain('monter_son_equipe');
    const [{ entretienMensuelCentimes, salairesMensuelsCentimes, etat: situation }] = partie.vueDesEquipes(etat).equipes;
    expect(situation).toBe('libre');
    const apres = attendre(etat, 31);
    // Un premier du mois est passé, deux au plus tard à cheval sur février.
    const mois = Math.round((caisse(etat) - caisse(apres)) / (entretienMensuelCentimes + salairesMensuelsCentimes));
    expect([1, 2]).toContain(mois);
    expect(caisse(etat) - caisse(apres)).toBe(mois * (entretienMensuelCentimes + salairesMensuelsCentimes));
  }, 60_000);

  it('revendue, elle rapporte la moitié de sa valeur comptable et coûte ses licenciements (D-0326 P5)', () => {
    const etat = completer(demander(enCaisse(arrivee, RICHE), 'materiel_du_joueur', monter('mecanisee')));
    // Vue la veille : la vente se compte le lendemain, à un jour d'usure près.
    const [{ id, materiel, reventeCentimes, licenciementsCentimes, salaries }] = partie.vueDesEquipes(etat).equipes;
    expect(Math.abs(reventeCentimes - materiel.reduce((s, m) => s + m.valeurComptableCentimes, 0) / 2)).toBeLessThanOrEqual(2);
    // Un mois de préavis chacun ; l'indemnité ne vient qu'après huit mois.
    expect(licenciementsCentimes).toBeGreaterThanOrEqual(salaries * 270_000);
    const revendue = demander(etat, 'materiel_du_joueur', { type: 'revendre_une_equipe', equipe: id });
    expect(partie.vueDesEquipes(revendue).equipes).toEqual([]);
    expect(noms(revendue)).toContain('equipe_revendue');
    expect(Math.abs(caisse(revendue) - caisse(attendre(etat, 1)) - reventeCentimes + licenciementsCentimes)).toBeLessThan(20_000);
    expect(partie.refusDEquipe(revendue, { type: 'revendre_une_equipe', equipe: id })).toBe('equipe_inconnue');
    // Son numéro ne resservira pas.
    expect(partie.vueDesEquipes(demander(revendue, 'materiel_du_joueur', monter('cheval'))).equipes[0].id).toBe(id + 1);
    rienNeSePerd(revendue);
  }, 60_000);

  it('la banque saisit les machines avant le reste et les vend le jour même (D-0326 P5)', () => {
    const { pretMaximumCentimes: montant } = modele(arrivee, 'mecanisee');
    const achetee = demander(arrivee, 'materiel_du_joueur', monter('mecanisee', { montant, dureeAnnees: 5 }));
    let etat = enCaisse(achetee, 0);
    for (let jour = 0; jour < 100 && !noms(etat).includes('equipe_saisie'); jour++) etat = attendre(etat, 1);
    expect(noms(etat)).toContain('equipe_saisie');
    expect(partie.vueDesEquipes(etat).equipes).toEqual([]);
    // Le prix rembourse le prêt.
    expect(partie.finances(etat).emprunts.prets.reduce((s, x) => s + x.restantDuCentimes, 0)).toBeLessThan(montant * 0.5);
    rienNeSePerd(etat);
  }, 60_000);

  it('une demande illisible n\'atteint jamais la partie', () => {
    for (const recu of [null, {}, { type: 'monter_une_equipe' }, { type: 'monter_une_equipe', chaine: 'fusee' }, { type: 'monter_une_equipe', chaine: 'cheval', pret: {} }]) expect(lireCommandeDEquipe(recu)).toBeNull();
    for (const recu of [null, { type: 'confier_un_chantier', chantier: 1 }, { type: 'confier_un_chantier', chantier: 'a', aMesEquipes: true }]) expect(lireCommandeDeChantier(recu)).toBeNull();
  });
});

describe('les chantiers du joueur', () => {
  let scieur: EtatPartie;
  beforeAll(() => {
    const riche = enCaisse(arrivee, RICHE);
    const { rang, aVendre } = partie.scieriesDuBassin(riche)[0];
    scieur = demander(riche, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: rang, prix: aVendre!.prixDemandeCentimes, pret: null, credit: false, scieurDeDepart: false });
  }, 60_000);
  const jusquA = (depart: EtatPartie, vrai: (etat: EtatPartie) => boolean, jours = 400) => {
    let etat = depart;
    for (let jour = 0; jour < jours; jour++) {
      if (vrai(etat)) return etat;
      etat = attendre(etat, 1);
    }
    throw new Error('jamais arrivé');
  };
  const chantiers = (etat: EtatPartie) => partie.vueDesEquipes(etat).chantiers;

  it('sans équipe, les ETF font tout, et un chantier ne peut pas être repris', () => {
    const etat = jusquA(scieur, (e) => chantiers(e).length > 0);
    expect(chantiers(etat).every((c) => !c.aMesEquipes && !c.peutChangerDeMains)).toBe(true);
    expect(partie.refusDeChantier(etat, { type: 'confier_un_chantier', chantier: chantiers(etat)[0].id, aMesEquipes: true })).toMatch(/pas_d_equipe|chantier_commence/);
    expect(partie.refusDeChantier(etat, { type: 'confier_un_chantier', chantier: 999_999, aMesEquipes: true })).toBe('chantier_inconnu');
  }, 60_000);

  it('avec une équipe, ses chantiers lui reviennent et ne coûtent plus que les frais annexes', () => {
    let etat = completer(demander(scieur, 'materiel_du_joueur', monter('mecanisee')));
    etat = jusquA(etat, (e) => partie.vueDesEquipes(e).equipes[0].etat === 'au_travail');
    const [equipe] = partie.vueDesEquipes(etat).equipes;
    const chantier = chantiers(etat).find((c) => c.etat === 'au_travail' && c.aMesEquipes)!;
    expect(equipe.unite).toBe(chantier.unite);
    // Elle ne fait qu'un chantier à la fois, à son rythme.
    const cours = chantiers(etat).filter((c) => c.aMesEquipes && c.etat === 'au_travail');
    expect(cours).toHaveLength(1);
    const demain = attendre(etat, 1);
    const reste = chantiers(demain).find((c) => c.id === chantier.id)?.volumeM3 ?? 0;
    expect(chantier.volumeM3 - reste).toBeLessThanOrEqual((1_500 * 12) / 365 + 0.001);
    rienNeSePerd(attendre(etat, 60));
  }, 100_000);

  it('une équipe au travail ne se revend pas ; saisie, son chantier passe aux ETF', () => {
    let etat = completer(demander(scieur, 'materiel_du_joueur', monter('mecanisee')));
    etat = jusquA(etat, (e) => partie.vueDesEquipes(e).equipes[0].etat === 'au_travail');
    const [{ id }] = partie.vueDesEquipes(etat).equipes;
    expect(partie.refusDEquipe(etat, { type: 'revendre_une_equipe', equipe: id })).toBe('equipe_au_travail');
    const materiel = etat.modules.materiel_du_joueur as { equipes: object[] };
    const sansEquipe = attendre({ ...etat, modules: { ...etat.modules, materiel_du_joueur: { ...materiel, equipes: [] } } }, 1);
    expect(chantiers(sansEquipe).some((c) => c.aMesEquipes)).toBe(false);
    rienNeSePerd(attendre(sansEquipe, 60));
  }, 100_000);

  it('un chantier en attente se rend aux ETF, puis se reprend', () => {
    let etat = completer(demander(scieur, 'materiel_du_joueur', monter('cheval')));
    etat = jusquA(etat, (e) => chantiers(e).some((c) => c.aMesEquipes && c.peutChangerDeMains));
    const { id } = chantiers(etat).find((c) => c.aMesEquipes && c.peutChangerDeMains)!;
    const rendu = demander(etat, 'exploitation', { type: 'confier_un_chantier', chantier: id, aMesEquipes: false });
    expect((rendu.modules.exploitation as EtatDeLExploitation).bois.find((b) => b.id === id)?.enPropre).toBeUndefined();
  }, 100_000);

  it('un chantier en attente se décale d\'un mois, autant de fois qu\'on veut (D-0160, R05-16)', () => {
    const suivre = (e: EtatPartie, id: number) => chantiers(e).find((c) => c.id === id)!;
    const etat = jusquA(scieur, (e) => chantiers(e).some((c) => c.peutEtreDecale));
    const { id } = chantiers(etat).find((c) => c.peutEtreDecale)!;
    const commande = { type: 'decaler_un_chantier' as const, chantier: id };
    const deuxFois = demander(demander(etat, 'exploitation', commande), 'exploitation', commande);
    expect(suivre(attendre(deuxFois, 55), id).etat).toBe('en_attente');
    expect(suivre(deuxFois, id).debutPrevuLe ?? Infinity).toBeGreaterThanOrEqual(etat.jourCourant + 60);
    expect(partie.refusDeChantier(etat, { ...commande, chantier: 999_999 })).toBe('chantier_inconnu');
    const commence = jusquA(deuxFois, (e) => suivre(e, id)?.etat === 'au_travail');
    expect(partie.refusDeChantier(commence, commande)).toBe('chantier_commence');
  }, 100_000);

  describe('le carnet de chantiers (U-0149)', () => {
    const vue = (etat: EtatPartie) => partie.vueDesEquipes(etat);
    const equipeDuChantier = (etat: EtatPartie, id: number) => (etat.modules.exploitation as EtatDeLExploitation).chantiers.chantiers.find((c) => c.id === id)?.equipe;
    let vendredi: EtatPartie;
    let lundi: number;
    let chantier: number;
    beforeAll(() => {
      const montees = demander(demander(scieur, 'materiel_du_joueur', monter('manuelle')), 'materiel_du_joueur', monter('cheval'));
      const prete = completer(completer(montees, 1), 2);
      // Une semaine où l'équipe 1 commencerait ce chantier, alors que la 2 sait aussi le faire.
      const propose = (e: EtatPartie) => vue(e).planDesChantiers.semaines[0].proposition.find((l) => l.equipe === 1 && vue(e).chantiers.find((c) => c.id === l.chantier)!.equipesPossibles.length === 2);
      vendredi = jusquA(prete, (e) => jourDeLaSemaine(e.jourCourant, P) === 4 && propose(e) !== undefined, 1_500);
      lundi = vue(vendredi).planDesChantiers.semaines[0].lundi;
      chantier = propose(vendredi)!.chantier;
    }, 300_000);
    const affecter = (equipe: number | null) => {
      const ordre = { type: 'planifier_les_chantiers' as const, lundi, lignes: [{ chantier, equipe }] };
      expect(partie.refusDePlan(vendredi, ordre)).toBeNull();
      return demander(vendredi, 'plans', ordre);
    };
    const finDeSemaine = (etat: EtatPartie) => attendre(etat, lundi + 7 - etat.jourCourant);

    it('donné à une équipe, le chantier est fait par elle ou l\'attend', () => {
      const affecte = affecter(2);
      expect(vue(affecte).planDesChantiers.semaines[0].lignes).toEqual([{ chantier, equipe: 2 }]);
      // Une autre équipe libre ne le prend pas cette semaine-là.
      for (let etat = affecte; etat.jourCourant < lundi + 7; etat = attendre(etat, 1)) expect([undefined, -2]).toContain(equipeDuChantier(etat, chantier));
      expect(vue(affecte).planDesChantiers.semaines[0].travaux.filter((t) => t.equipe === 1 && t.unite === vue(vendredi).chantiers.find((c) => c.id === chantier)!.unite)).toEqual([]);
      rienNeSePerd(finDeSemaine(affecte));
    }, 60_000);

    it('le carnet annonce ce que chaque équipe fera dans la semaine', () => {
      const { unite } = vue(vendredi).chantiers.find((c) => c.id === chantier)!;
      const prevu = vue(vendredi).planDesChantiers.semaines[0].travaux.find((t) => t.equipe === 1 && t.unite === unite)!;
      expect(prevu.jours >= 1 && prevu.jours <= 7).toBe(true);
      const reste = (etat: EtatPartie) => vue(etat).chantiers.find((c) => c.id === chantier)?.volumeM3 ?? 0;
      const sansArret = finDeSemaine(vendredi);
      if (vue(sansArret).arret === null) expect(reste(vendredi) - reste(sansArret)).toBeCloseTo(prevu.volumeM3, 3);
    }, 60_000);

    it('la durée est le volume divisé par le rendement journalier (D-0154)', () => {
      const { volumeM3, equipesPossibles } = vue(vendredi).chantiers.find((c) => c.id === chantier)!;
      for (const { equipe, jours } of equipesPossibles) {
        const parJour = (vue(vendredi).equipes[equipe - 1].capaciteM3ParMois * 12) / 365;
        expect(jours).toBe(Math.ceil(volumeM3 / parJour));
      }
    });

    it('une équipe inconnue se refuse ; la date limite suit le délai d\'exploitation (D-0293 P7)', () => {
      expect(partie.refusDePlan(vendredi, { type: 'planifier_les_chantiers', lundi, lignes: [{ chantier, equipe: 9 }] })).toBe('pas_d_equipe');
      const { vente } = (vendredi.modules.exploitation as EtatDeLExploitation).bois.find((b) => b.id === chantier)!;
      const delai = P.valeurs.delai_exploitation_mois as number;
      expect(vue(vendredi).chantiers.find((c) => c.id === chantier)!.limite).toEqual({ le: vente.jour + Math.floor((delai * 365) / 12), ensuite: 'penalite' });
    });
  });

  it('un chantier avancé commence après le délai des renforts, plus cher, sans retarder les autres (D-0385)', () => {
    const suivre = (e: EtatPartie, id: number) => chantiers(e).find((c) => c.id === id)!;
    const etat = jusquA(scieur, (e) => chantiers(e).some((c) => c.avance !== null && c.debutPrevuLe !== null));
    const { id, avance } = chantiers(etat).find((c) => c.avance !== null && c.debutPrevuLe !== null)!;
    const surcout = P.valeurs.surcout_renfort_etf as number;
    expect(avance!.prixCentimes / avance!.auLieuDeCentimes).toBeCloseTo(1 + surcout, 3);
    const commande = { type: 'avancer_un_chantier' as const, chantier: id };
    const avancee = demander(etat, 'exploitation', commande);
    expect(suivre(avancee, id)).toMatchObject({ dejaAvance: true, avance: null, peutEtreDecale: false, debutPrevuLe: etat.jourCourant + (P.valeurs.delai_renfort_etf_jours as number) });
    expect(partie.refusDeChantier(avancee, commande)).toBe('chantier_deja_avance');
    for (const autre of chantiers(attendre(etat, 1))) {
      if (autre.id !== id && autre.debutPrevuLe !== null) expect(suivre(avancee, autre.id).debutPrevuLe).toBeLessThanOrEqual(autre.debutPrevuLe);
    }
    rienNeSePerd(attendre(avancee, 60));
  }, 100_000);

  it('une prévision tient : le chantier démarre le jour annoncé la veille', () => {
    const suivre = (e: EtatPartie, id: number) => chantiers(e).find((c) => c.id === id)!;
    const equipes = (e: EtatPartie) => (e.modules.exploitation as EtatDeLExploitation).chantiers.equipes.length;
    let etat = scieur;
    let veille: EtatPartie;
    let id: number;
    // Une équipe venue d'une autre région ce jour-là (D-0297) avance le début : on suit alors un autre chantier.
    do {
      etat = jusquA(etat, (e) => chantiers(e).some((c) => c.etat === 'en_attente' && c.debutPrevuLe !== null && c.debutPrevuLe > e.jourCourant + 1));
      ({ id } = chantiers(etat).find((c) => c.etat === 'en_attente' && c.debutPrevuLe !== null)!);
      // Une revente ou un arrêt déplacent les dates en route : seule l'annonce de la veille compte.
      veille = etat;
      while (suivre(etat, id).etat === 'en_attente') {
        veille = etat;
        etat = attendre(etat, 1);
      }
    } while (equipes(etat) > equipes(veille));
    expect(etat.jourCourant).toBe(suivre(veille, id).debutPrevuLe);
  }, 100_000);
});
