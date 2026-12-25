// Ce que les acheteurs d'industrie et d'énergie du bassin peuvent prendre chaque mois
// (D-0290 P1, D-0293 P4). Quand ils sont pleins, le bois attend au bord de la route.
//
// Le registre ne dit pas comment leur prix bouge (R-44) : ils paient le prix de référence.

import { creerDebouchesExterieurs } from '../bots/debouches-exterieurs';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { positionDansLAnnee } from '../temps/calendrier';
import type { Monde } from './monde';

export interface EtatDesDebouches {
  // Part de la récolte que l'industrie a prise pendant l'année des bots seuls ; null avant.
  partDeLIndustrie: number | null;
  // Par acheteur, ce qu'il peut encore prendre ce mois-ci.
  resteDuMois: Volume[];
}

export const AUCUNE_LIMITE: EtatDesDebouches = { partDeLIndustrie: null, resteDuMois: [] };

const MOIS_PAR_AN = 12; // constante : calendrier

export function creerDebouchesDeLIndustrie(monde: () => Monde, p: Parametres) {
  const debouches = creerDebouchesExterieurs(p);
  const marge = lireNombre(p, 'marge_capacite_acheteurs_industrie');
  // Dans l'ordre de monde.industriels : la trituration tourne toute l'année, l'énergie suit la chauffe.
  const enEnergie = Object.entries(lireTable(p, 'autres_acheteurs_par_bassin')).flatMap(([usage, nombre]) => Array.from({ length: nombre }, () => usage === 'bois_energie'));

  return {
    mesurer: (industrie: Volume, abattu: Volume): number | null => (abattu === 0 ? null : versM3(industrie) / versM3(abattu)),

    debutDuMois({ partDeLIndustrie }: EtatDesDebouches, jour: number): EtatDesDebouches {
      if (partDeLIndustrie === null) return AUCUNE_LIMITE;
      const parAnM3 = debouches.capaciteAcheteurIndustrie(monde().recolteDeReferenceM3 * partDeLIndustrie, marge);
      const saison = debouches.facteurSaisonEnergie(positionDansLAnnee(jour).mois);
      return { partDeLIndustrie, resteDuMois: enEnergie.map((energie) => depuisM3((parAnM3 / MOIS_PAR_AN) * (energie ? saison : 1))) };
    },

    // Le premier acheteur qui a encore de la place, en commençant par `prefere` ; null : tous
    // sont pleins. Un acheteur presque plein prend le dernier lot en entier.
    acheteur({ partDeLIndustrie, resteDuMois }: EtatDesDebouches, prefere: number): number | null {
      if (partDeLIndustrie === null) return prefere;
      const rangs = resteDuMois.map((_, i) => (prefere + i) % resteDuMois.length);
      return rangs.find((rang) => resteDuMois[rang] > 0) ?? null;
    },

    livrer: (etat: EtatDesDebouches, rang: number, volume: Volume): EtatDesDebouches =>
      (etat.partDeLIndustrie === null ? etat : { ...etat, resteDuMois: etat.resteDuMois.map((v, i) => (i === rang ? v - volume : v)) }),
  };
}
