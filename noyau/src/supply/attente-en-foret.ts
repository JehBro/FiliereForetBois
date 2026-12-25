// Ce que devient le bois d'arbres tombés ou morts qui attendent en forêt (D-0206, D-0331 P2).
//
// Un lot réel tire au sort le jour où son dégât commence, puis sa vitesse (stocks.ts). Avant de
// l'acheter, on ne peut que l'estimer : on suit ici le lot du milieu, celui dont le dégât commence
// le jour où la moitié des lots sont atteints, et progresse à la vitesse moyenne.

import { longueurDuMois, positionDansLAnnee } from '../temps/calendrier';
import { facteurChaleurDuMois, type ClasseQualite, type ParametresDegradation, type SorteDeDegat } from './stocks';

export interface ClassesPerdues {
  coloration: number;
  pourriture: number;
}

export type PartsDeQualite = Record<ClasseQualite, number>;

const SCIABLES = ['Q1', 'Q2', 'Q3'] as const;
const LA_MOITIE = 0.5; // constante : le lot du milieu

export function creerAttenteEnForet(lois: ParametresDegradation) {
  const connues = new Map<string, ClassesPerdues>();

  function classesPerduesPar(sorte: SorteDeDegat, essence: string, mortLe: number, jour: number, attaque: boolean): number {
    const groupe = lois.groupeDeLEssence[essence];
    if (groupe === undefined) throw new RangeError(`essence sans groupe de dégradation : ${essence}`);
    const { chanceApparition, vitesse, acceleration } = lois.lois[groupe][sorte];
    const seuils = sorte === 'coloration' ? lois.seuilsColoration : lois.seuilsPourriture;
    let encoreSains = 1;
    let intensite = 0;
    for (let j = mortLe; j < jour && intensite < seuils[seuils.length - 1];) {
      const { mois, jourDuMois } = positionDansLAnnee(j);
      const chaleur = facteurChaleurDuMois(groupe, sorte, mois - 1, lois);
      const finDuMois = Math.min(jour, j + longueurDuMois(mois) - jourDuMois + 1);
      // Rien ne bouge au froid.
      if (chaleur === 0) {
        j = finDuMois;
        continue;
      }
      for (; j < finDuMois; j++) {
        if (encoreSains > LA_MOITIE) encoreSains *= 1 - Math.min(1, chanceApparition * chaleur * (attaque ? lois.effetAttaque : 1));
        else intensite += vitesse * chaleur * (1 + acceleration * intensite);
      }
    }
    return seuils.filter((seuil) => intensite >= seuil).length;
  }

  function classesPerdues(essence: string, mortLe: number, jour: number, attaque: boolean): ClassesPerdues {
    const cle = `${essence}:${mortLe}:${jour}:${attaque}`;
    const connue = connues.get(cle);
    if (connue !== undefined) return connue;
    const perdues = {
      coloration: classesPerduesPar('coloration', essence, mortLe, jour, attaque),
      pourriture: classesPerduesPar('pourriture', essence, mortLe, jour, attaque),
    };
    connues.set(cle, perdues);
    return perdues;
  }

  return {
    classesPerdues,

    // Les qualités d'une essence après cette attente. Le bois pourri n'y est plus : le total est
    // alors inférieur à 1. Ce qui était du rebut dès l'abattage reste vendable à l'industrie.
    qualitesApres(qualites: PartsDeQualite, essence: string, mortLe: number, jour: number, attaque: boolean): PartsDeQualite {
      const { coloration, pourriture } = classesPerdues(essence, mortLe, jour, attaque);
      const plancher = SCIABLES.indexOf(lois.plancherColoration as (typeof SCIABLES)[number]);
      const apres: PartsDeQualite = { Q1: 0, Q2: 0, Q3: 0, rebut: qualites.rebut };
      SCIABLES.forEach((classe, rang) => {
        const arrivee = Math.max(rang + pourriture, Math.min(rang + coloration, Math.max(rang, plancher)));
        if (arrivee < SCIABLES.length) apres[SCIABLES[arrivee]] += qualites[classe];
      });
      return apres;
    },

    // Même le plus beau bois est devenu du rebut.
    plusBonARien: (essence: string, mortLe: number, jour: number, attaque: boolean): boolean => classesPerdues(essence, mortLe, jour, attaque).pourriture >= SCIABLES.length,
  };
}

export type AttenteEnForet = ReturnType<typeof creerAttenteEnForet>;
