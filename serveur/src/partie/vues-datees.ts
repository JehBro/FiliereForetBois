// Les vues du noyau comptent en jours de jeu ; le joueur les lit dans son calendrier.

import type { ForetAVendre, SituationDuJoueur, VueDeParcelle } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';

export interface DateDuJoueur {
  annee: number;
  mois: number;
  jourDuMois: number;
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
  return { ...situation, achats: situation.achats.map((a) => ({ ...a, signatureLe: dater(a.signatureLe) })) };
}

export function daterLaForetAVendre(foret: ForetAVendre, dater: Dater): ForetAVendre<DateDuJoueur> {
  return { ...foret, depuis: dater(foret.depuis) };
}
