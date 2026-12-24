// Les vues du noyau comptent en jours de jeu ; le joueur les lit dans son calendrier.

import type { VueDesFinances, VueDuJournal } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { anneeAffichee, joursParAnnee, positionDansLAnnee } from '../../../noyau/src/temps/calendrier';
import type { Parametres } from '../../../noyau/src/parametres/lecture';
import type { ForetAVendre, SituationDuJoueur, VueDeParcelle } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';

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

export function daterLaParcelle(vue: VueDeParcelle, dater: Dater): VueDeParcelle<DateDuJoueur> {
  const siConnu = (jour: number | null) => (jour === null ? null : dater(jour));
  const { expertise, negociation, achat } = vue;
  return {
    ...vue,
    expertise: expertise && { ...expertise, jour: dater(expertise.jour) },
    expertiseRendueLe: siConnu(vue.expertiseRendueLe),
    negociation: negociation && { ...negociation, relancePossibleLe: siConnu(negociation.relancePossibleLe) },
    achat: achat && { ...achat, signatureLe: dater(achat.signatureLe) },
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

export function daterLaForetAVendre(foret: ForetAVendre, dater: Dater): ForetAVendre<DateDuJoueur> {
  return { ...foret, depuis: dater(foret.depuis) };
}

export function daterLesFinances(vue: VueDesFinances, dater: Dater): VueDesFinances<DateDuJoueur> {
  return {
    ...vue,
    courbe: vue.courbe.map((c) => ({ ...c, jour: dater(c.jour) })),
    mois: vue.mois.map((m) => ({ ...m, mois: dater(m.mois) })),
    aVenir: vue.aVenir.map((a) => ({ ...a, jour: dater(a.jour) })),
    emprunts: {
      ...vue.emprunts,
      saisieLe: vue.emprunts.saisieLe === null ? null : dater(vue.emprunts.saisieLe),
      prets: vue.emprunts.prets.map((x) => ({ ...x, signeLe: dater(x.signeLe), prochaineEcheance: { ...x.prochaineEcheance, jour: dater(x.prochaineEcheance.jour) } })),
    },
    patrimoine: vue.patrimoine.map((f) => ({ ...f, acheteeLe: dater(f.acheteeLe) })),
  };
}

export function daterLeJournal(vue: VueDuJournal, dater: Dater): VueDuJournal<DateDuJoueur> {
  return {
    evenements: vue.evenements.map((e) => ({ ...e, jour: dater(e.jour) })),
    // Le noyau compte les années de la partie à partir de 1.
    bilans: vue.bilans.map((b) => ({ ...b, annee: dater((b.annee - 1) * joursParAnnee()).annee })),
  };
}
