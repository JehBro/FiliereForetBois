// Projection du volume sur pied d'une unité (D-0265, ARCHITECTURE §5.5 [PROPOSITION]).
//
// Fonction pure : elle ne lit que la vue de l'acteur, ne tire aucun aléa (effet année
// neutre, mortalité de fond moyenne) et n'écrit rien. Ce n'est qu'un affichage : elle
// n'a aucune valeur de règle et peut donc tourner dans le navigateur.
//
// La fertilité vraie de la parcelle n'est pas dans la vue : la projection prend la
// fertilité médiane du type (1). Le volume total ne dépend pas de la répartition par
// diamètre, donc la projection porte le volume en une seule classe.

import type { Parametres } from '../parametres';
import { longueurDuMois } from '../temps';
import {
  mortaliteDeFond,
  pasMensuelIrregulier,
  pasMensuelRegulier,
  volumeSurPied,
  type EtatParcelleIrreguliere,
  type EtatParcelleReguliere,
  type MoisDeCroissance,
  type ResultatDePas,
  type TrancheDeRepartition,
} from './croissance';
import { depuisM3ParHa, versM3ParHa } from './grandeurs';
import { lireLoisDePeuplement, type TypeDePeuplement } from './lois-du-fichier';

export type { TypeDePeuplement };

export interface ParcelleProjetee {
  id: string;
  type: TypeDePeuplement;
  // Âge total en années ; absent en futaie irrégulière, qui n'a pas d'âge (R03-09).
  age?: number;
  volumeM3ParHa: number;
}

export interface VuePourProjection {
  parcelles: ParcelleProjetee[];
}

// Une éclaircie projetée est faite tout de suite, avant la première année.
export interface HypothesesDeProjection {
  eclaircie: 'aucune' | { preleveM3ParHa: number };
}

const UNE_SEULE_CLASSE: TrancheDeRepartition[] = [{ reference: 0, parts: [1] }];
const JOURS_PAR_AN = 365; // constante : année de jeu de 365 jours, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const LES_MOIS: MoisDeCroissance[] = Array.from({ length: MOIS_PAR_AN }, (_, mois) => ({ joursDuMois: longueurDuMois(mois + 1), effetAnnee: 1 }));

export function creerProjection(parametres: Parametres) {
  // Volume de départ puis volume à la fin de chaque année ; `unAn` fait pousser douze mois.
  function derouler<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
    depart: E,
    tauxDeMortalite: number,
    horizonAnnees: number,
    unMois: (etat: E, mois: MoisDeCroissance) => ResultatDePas<E>,
  ): number[] {
    const serie = [versM3ParHa(volumeSurPied(depart))];
    let etat = depart;
    for (let annee = 0; annee < horizonAnnees; annee++) {
      let mortsAuPlafond = 0;
      for (const mois of LES_MOIS) {
        const pas = unMois(etat, mois);
        etat = pas.etat;
        mortsAuPlafond += pas.mortalite;
      }
      etat = mortaliteDeFond(etat, tauxDeMortalite, mortsAuPlafond).etat;
      serie.push(versM3ParHa(volumeSurPied(etat)));
    }
    return serie;
  }

  return {
    // Volume sur pied en m³/ha : aujourd'hui, puis à la fin de chaque année de l'horizon.
    projeter(vue: VuePourProjection, idDeLUnite: string, horizonAnnees: number, hypotheses: HypothesesDeProjection): number[] {
      if (!Number.isSafeInteger(horizonAnnees) || horizonAnnees < 0) throw new RangeError(`horizon refusé : ${horizonAnnees}`);
      const parcelle = vue.parcelles.find((p) => p.id === idDeLUnite);
      if (parcelle === undefined) throw new RangeError(`unité absente de la vue : ${idDeLUnite}`);
      const preleve = hypotheses.eclaircie === 'aucune' ? 0 : hypotheses.eclaircie.preleveM3ParHa;
      if (!(preleve >= 0 && preleve <= parcelle.volumeM3ParHa)) throw new RangeError(`prélèvement refusé : ${preleve} m³/ha`);
      const volumeParClasse = [depuisM3ParHa(parcelle.volumeM3ParHa - preleve)];

      const loi = lireLoisDePeuplement(parametres, parcelle.type, parcelle.age === undefined);
      if (loi.traitement === 'irregulier') {
        const depart: EtatParcelleIrreguliere = { traitement: 'irregulier', groupe: loi.groupe, volumeParClasse, fertilite: 1 };
        return derouler(depart, loi.tauxDeMortalite, horizonAnnees, (etat, mois) => pasMensuelIrregulier(etat, loi.taux, UNE_SEULE_CLASSE, mois));
      }

      const lois = { ...loi.lois, repartitionCroissance: UNE_SEULE_CLASSE };
      const depart: EtatParcelleReguliere = {
        traitement: parcelle.type === '6' ? 'taillis' : 'regulier',
        ageJours: Math.round(parcelle.age! * JOURS_PAR_AN),
        productionTotale: 0,
        volumeParClasse,
        fertilite: 1,
      };
      return derouler(depart, loi.tauxDeMortalite, horizonAnnees, (etat, mois) => pasMensuelRegulier(etat, lois, mois));
    },
  };
}
