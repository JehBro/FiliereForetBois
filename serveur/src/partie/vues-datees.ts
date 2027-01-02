// Les vues du noyau comptent en jours de jeu ; le joueur les lit dans son calendrier.

import type { VueDesFinances, VueDuJournal } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { anneeAffichee, joursParAnnee, positionDansLAnnee } from '../../../noyau/src/temps/calendrier';
import type { Parametres } from '../../../noyau/src/parametres/lecture';
import type { VueDuDepot } from '../../../noyau/src/partie-assemblee/vue-du-depot';
import type { ChaineDeLaScierie } from '../../../noyau/src/partie-assemblee/chaine-de-la-scierie';
import type { PlanAFixer } from '../../../noyau/src/partie-assemblee/programme';
import type { PlanDeMaScierie } from '../../../noyau/src/partie-assemblee/vue-du-plan-de-production';
import type { VueDesPrevisions } from '../../../noyau/src/partie-assemblee/vue-des-previsions';
import type { CoupeDuCalendrier } from '../../../noyau/src/partie-assemblee/propositions-de-coupes';
import type { VueDeLaFlotte } from '../../../noyau/src/partie-assemblee/vue-de-la-flotte';
import type { VueDuScenario } from '../../../noyau/src/partie-assemblee/suivi-du-scenario';
import type { VueDuMarche } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import type { VueDesEquipes } from '../../../noyau/src/partie-assemblee/vue-des-equipes';
import type { DepotDePlan, ForetAGerer, ForetAVendre, SituationDuJoueur, VueDeParcelle } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import type { CommandeDuJoueur, MaScierie, ScierieDuBassin } from '../../../noyau/src/partie-assemblee/vue-des-scieries';

export interface DateDuJoueur {
  annee: number;
  mois: number;
  jourDuMois: number;
}

// L'année des bots seuls est « l'année 0 » : le joueur arrive pendant l'année 1.
export function dateDuJoueur(jour: number, parametres: Parametres): DateDuJoueur {
  return { annee: anneeAffichee(jour, parametres) - 1, ...positionDansLAnnee(jour) };
}

type Dater = (jour: number) => DateDuJoueur;

export function daterLeScenario(vue: VueDuScenario | null, dater: Dater): VueDuScenario<DateDuJoueur> | null {
  if (vue === null) return null;
  if (vue.id === 'scolytes') {
    const { epidemie } = vue;
    return { ...vue, finLe: dater(vue.finLe), epidemie: epidemie && { ...epidemie, depuisLe: dater(epidemie.depuisLe), aidesLe: dater(epidemie.aidesLe) } };
  }
  if (vue.id === 'corbieres') return { ...vue, feu: vue.feu && { ...vue.feu, le: dater(vue.feu.le), finLe: dater(vue.feu.finLe) } };
  return { ...vue, tempete: vue.tempete && { ...vue.tempete, le: dater(vue.tempete.le), aidesLe: dater(vue.tempete.aidesLe), finLe: dater(vue.tempete.finLe) } };
}

export function daterLaParcelle(vue: VueDeParcelle, dater: Dater): VueDeParcelle<DateDuJoueur> {
  const siConnu = (jour: number | null) => (jour === null ? null : dater(jour));
  const { expertise, negociation, achat, degagement, aide, jardinage, assurance, debroussaillement, certification, gestion, gestionnaire, plan, venteDeMaForet: vente } = vue;
  const daterLeDepot = (depot: DepotDePlan | null) => depot && { ...depot, annees: depot.annees.map(({ annee, debutLe }) => ({ annee, debutLe: dater(debutLe) })) };
  return {
    ...vue,
    expertise: expertise && { ...expertise, jour: dater(expertise.jour) },
    expertiseRendueLe: siConnu(vue.expertiseRendueLe),
    negociation: negociation && { ...negociation, relancePossibleLe: siConnu(negociation.relancePossibleLe) },
    achat: achat && { ...achat, signatureLe: dater(achat.signatureLe) },
    jardinage: jardinage && { ...jardinage, prochainPassageLe: dater(jardinage.prochainPassageLe) },
    assurance: assurance && { ...assurance, echeanceLe: dater(assurance.echeanceLe) },
    debroussaillement: debroussaillement && { ...debroussaillement, entretien: debroussaillement.entretien && { ...debroussaillement.entretien, echeanceLe: dater(debroussaillement.entretien.echeanceLe) } },
    certification: certification && {
      ...certification,
      engagement: certification.engagement && { ...certification.engagement, echeanceLe: dater(certification.engagement.echeanceLe), suspendueJusquAu: siConnu(certification.engagement.suspendueJusquAu) },
    },
    coupes: vue.coupes.map((c) => ({ ...c, prevueAuPlanPour: siConnu(c.prevueAuPlanPour) })),
    plan: plan && {
      ...plan,
      enVigueur: plan.enVigueur && { agreeLe: dater(plan.enVigueur.agreeLe), finLe: dater(plan.enVigueur.finLe) },
      enInstruction: plan.enInstruction && { ...plan.enInstruction, reponseLe: dater(plan.enInstruction.reponseLe) },
      nouveau: daterLeDepot(plan.nouveau),
      avenant: daterLeDepot(plan.avenant),
    },
    gestion: gestion && { ...gestion, contrat: gestion.contrat && { ...gestion.contrat, debutLe: dater(gestion.contrat.debutLe), finLe: siConnu(gestion.contrat.finLe) } },
    gestionnaire: gestionnaire && { ...gestionnaire, contrat: gestionnaire.contrat && { ...gestionnaire.contrat, debutLe: dater(gestionnaire.contrat.debutLe), finLe: siConnu(gestionnaire.contrat.finLe) } },
    venteDeMaForet: vente && {
      ...vente,
      annonce: vente.annonce && { ...vente.annonce, depuis: dater(vente.annonce.depuis) },
      promesse: vente.promesse && { ...vente.promesse, signatureLe: dater(vente.promesse.signatureLe) },
    },
    aide: aide && { ...aide, jusquAu: dater(aide.jusquAu), travauxFinisLe: dater(aide.travauxFinisLe) },
    degagement: degagement && { ...degagement, jusquAu: dater(degagement.jusquAu) },
    ventes: vue.ventes.map((v) => ({ jour: dater(v.jour) })),
    nouvelles: vue.nouvelles.map((n) => ({ ...n, jour: dater(n.jour) })),
  };
}

export function daterLaSituation(situation: SituationDuJoueur, dater: Dater): SituationDuJoueur<DateDuJoueur> {
  const { retardDePret: retard } = situation;
  return {
    ...situation,
    achats: situation.achats.map((a) => ({ ...a, signatureLe: dater(a.signatureLe) })),
    retardDePret: retard === null ? null : { ...retard, saisieLe: retard.saisieLe === null ? null : dater(retard.saisieLe) },
  };
}

export function daterLaForetAGerer(foret: ForetAGerer, dater: Dater): ForetAGerer<DateDuJoueur> {
  return { ...foret, depuis: dater(foret.depuis) };
}

export function daterLaForetAVendre(foret: ForetAVendre, dater: Dater): ForetAVendre<DateDuJoueur> {
  return { ...foret, depuis: dater(foret.depuis) };
}

export function daterLaScierieDuBassin(scierie: ScierieDuBassin, dater: Dater): ScierieDuBassin<DateDuJoueur> {
  const { aVendre, encheres } = scierie;
  return { ...scierie, encheres: encheres && { ...encheres, clotureLe: dater(encheres.clotureLe) }, aVendre: aVendre && { ...aVendre, negociation: aVendre.negociation && { ...aVendre.negociation, jour: dater(aVendre.negociation.jour) } } };
}

function daterLaChaine(chaine: ChaineDeLaScierie, dater: Dater): ChaineDeLaScierie<DateDuJoueur> {
  const { camions, livraisons, semaines, ruptureLe } = chaine;
  return {
    ...chaine,
    camions: { ...camions, reserves: camions.reserves.map((r) => ({ ...r, jour: dater(r.jour) })) },
    livraisons: livraisons.map((l) => ({ ...l, du: dater(l.du) })),
    semaines: semaines.map((s) => ({ ...s, du: dater(s.du) })),
    ruptureLe: ruptureLe && { ...ruptureLe, du: dater(ruptureLe.du) },
  };
}

const daterLePlan = ({ commandes, semaines, realise, ...plan }: PlanDeMaScierie, dater: Dater): PlanDeMaScierie<DateDuJoueur> => ({
  ...plan,
  commandes: commandes.map((c) => ({ ...c, echeanceLe: dater(c.echeanceLe) })),
  semaines: semaines.map((s) => ({ ...s, du: dater(s.du) })),
  realise: realise.map((s) => ({ ...s, du: dater(s.du) })),
});

const daterLePlanAFixer = <Ligne>({ niveau, semaines }: PlanAFixer<Ligne>, dater: Dater): PlanAFixer<Ligne, DateDuJoueur> => ({ niveau, semaines: semaines.map((s) => ({ ...s, du: dater(s.du) })) });

export function daterMaScierie(scierie: MaScierie, dater: Dater): MaScierie<DateDuJoueur> {
  const { flux, carnet, chantier } = scierie;
  const daterLaCommande = (c: CommandeDuJoueur): CommandeDuJoueur<DateDuJoueur> => ({ ...c, echeanceLe: dater(c.echeanceLe) });
  return {
    ...scierie,
    acheteeLe: dater(scierie.acheteeLe),
    saisieVendueLe: scierie.saisieVendueLe === null ? null : dater(scierie.saisieVendueLe),
    chantier: chantier && { ...chantier, finDuDelaiLe: dater(chantier.finDuDelaiLe), enServiceLe: dater(chantier.enServiceLe) },
    flux: { ...flux, sciage: flux.sciage && { ...flux.sciage, jour: dater(flux.sciage.jour) } },
    carnet: { ...carnet, propositions: carnet.propositions.map(daterLaCommande), acceptees: carnet.acceptees.map(daterLaCommande) },
    mois: scierie.mois.map((m) => ({ ...m, mois: dater(m.mois) })),
    chaine: daterLaChaine(scierie.chaine, dater),
    plan: daterLePlan(scierie.plan, dater),
    planDAchats: daterLePlanAFixer(scierie.planDAchats, dater),
  };
}

export function daterLesEquipes(vue: VueDesEquipes, dater: Dater): VueDesEquipes<DateDuJoueur> {
  const siConnu = (jour: number | null) => (jour === null ? null : dater(jour));
  return {
    ...vue,
    equipes: vue.equipes.map((e) => ({ ...e, materiel: e.materiel.map((m) => ({ ...m, acheteLe: dater(m.acheteLe) })) })),
    chantiers: vue.chantiers.map((c) => ({ ...c, debutPrevuLe: siConnu(c.debutPrevuLe), finPrevueLe: siConnu(c.finPrevueLe), avance: c.avance && { ...c.avance, debut: dater(c.avance.debut) }, limite: c.limite && { ...c.limite, le: dater(c.limite.le) } })),
    planDesChantiers: { ...vue.planDesChantiers, semaines: vue.planDesChantiers.semaines.map((s) => ({ ...s, du: dater(s.du) })) },
  };
}

export function daterLeDepot(vue: VueDuDepot, dater: Dater): VueDuDepot<DateDuJoueur> {
  const { voyages } = vue;
  const daterLesJours = <J extends { jour: number }>(jours: J[]) => jours.map((j) => ({ ...j, jour: dater(j.jour) }));
  const plan = { ...voyages.plan, semaines: voyages.plan.semaines.map((s) => ({ ...s, du: dater(s.du), jours: daterLesJours(s.jours) })) };
  return {
    ...vue,
    depots: vue.depots.map((d) => ({ ...d, aOuvrir: d.aOuvrir.map(({ capaciteM3, le }) => ({ capaciteM3, le: dater(le) })) })),
    voyages: { ...voyages, plan, jours: daterLesJours(voyages.jours), reservations: daterLesJours(voyages.reservations) },
  };
}

export function daterLaFlotte(vue: VueDeLaFlotte, dater: Dater): VueDeLaFlotte<DateDuJoueur> {
  return {
    ...vue,
    jour: dater(vue.jour),
    camions: vue.camions.map((c) => ({ ...c, acheteLe: dater(c.acheteLe) })),
    semaines: vue.semaines.map((s) => ({ lundi: dater(s.lundi), jours: s.jours.map((j) => ({ ...j, jour: dater(j.jour) })) })),
    clients: vue.clients.map((c) => ({ ...c, dernierLe: dater(c.dernierLe) })),
    bilans: vue.bilans.map((b) => ({ ...b, mois: dater(b.mois) })),
  };
}

export function daterLeMarche(vue: VueDuMarche, dater: Dater): VueDuMarche<DateDuJoueur> {
  const siConnu = (jour: number | null) => (jour === null ? null : dater(jour));
  return {
    ...vue,
    jour: dater(vue.jour),
    releves: vue.releves.map((r) => ({ ...r, jour: dater(r.jour) })),
    seances: vue.seances.map((s) => ({ ...s, jour: dater(s.jour) })),
    coupes: vue.coupes.map((c) => ({
      ...c,
      seanceLe: siConnu(c.seanceLe),
      mortsLe: siConnu(c.mortsLe),
      negociation: c.negociation && { ...c.negociation, jour: dater(c.negociation.jour), relancePossibleLe: siConnu(c.negociation.relancePossibleLe) },
    })),
    contrats: vue.contrats.map((c) => ({ ...c, finDeLAnneeLe: dater(c.finDeLAnneeLe), finitLe: dater(c.finitLe) })),
    derniereSeance: vue.derniereSeance && { ...vue.derniereSeance, jour: dater(vue.derniereSeance.jour) },
  };
}

export function daterLesPrevisions(vue: VueDesPrevisions, dater: Dater): VueDesPrevisions<DateDuJoueur> {
  const { ventes, transports, scieries, calendrier } = vue;
  const daterLeMois = ({ numero, le }: { numero: number; le: number }) => ({ numero, le: dater(le) });
  const daterLaCoupe = (c: CoupeDuCalendrier): CoupeDuCalendrier<DateDuJoueur> => ({ ...c, mois: daterLeMois(c.mois) });
  return {
    ...vue,
    calendrier: { ...calendrier, coupes: calendrier.coupes.map(daterLaCoupe), proposees: calendrier.proposees.map(daterLaCoupe), moisPossibles: calendrier.moisPossibles.map(daterLeMois) },
    ventes: { ...ventes, mois: ventes.mois.map(dater), mesCoupes: ventes.mesCoupes.map((c) => ({ ...c, le: c.le === null ? null : dater(c.le) })) },
    transports: { ...transports, mois: transports.mois.map(dater) },
    scieries: scieries.map((s) => ({ ...s, abattu: s.abattu.map((b) => ({ ...b, coupeEn: dater(b.coupeEn) })) })),
  };
}

export function daterLesFinances(vue: VueDesFinances, dater: Dater): VueDesFinances<DateDuJoueur> {
  return {
    ...vue,
    courbe: vue.courbe.map((c) => ({ ...c, jour: dater(c.jour) })),
    mois: vue.mois.map((m) => ({ ...m, mois: dater(m.mois) })),
    aVenir: vue.aVenir.map((a) => ({ ...a, jour: dater(a.jour), jusquAu: a.jusquAu === null ? null : dater(a.jusquAu) })),
    emprunts: {
      ...vue.emprunts,
      saisieLe: vue.emprunts.saisieLe === null ? null : dater(vue.emprunts.saisieLe),
      prets: vue.emprunts.prets.map((x) => ({ ...x, signeLe: dater(x.signeLe), prochaineEcheance: { ...x.prochaineEcheance, jour: dater(x.prochaineEcheance.jour) } })),
    },
    patrimoine: vue.patrimoine.map((f) => ({ ...f, acheteeLe: dater(f.acheteeLe) })),
    scieries: vue.scieries.map((s) => ({ ...s, acheteeLe: dater(s.acheteeLe) })),
  };
}

export function daterLeJournal(vue: VueDuJournal, dater: Dater): VueDuJournal<DateDuJoueur> {
  return {
    evenements: vue.evenements.map((e) => ({ ...e, jour: dater(e.jour) })),
    // Le noyau compte les années de la partie à partir de 1.
    bilans: vue.bilans.map((b) => ({ ...b, annee: dater((b.annee - 1) * joursParAnnee()).annee })),
  };
}
