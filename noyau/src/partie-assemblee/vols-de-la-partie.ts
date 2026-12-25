// Les vols de bois (D-0238, D-0241 R8) : sur pied, et au bord des routes.
//
// Le dépassement de contrat (V2) n'y est pas : rien ne dit combien d'acheteurs sont malhonnêtes (R-44).

import { creerRegleDeLEtat } from '../etat/valeurs';
import { volumeDUnVolSurPied } from '../etat/vol';
import { depuisM3ParHa, type VolumeParHa } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import type { Monde } from './monde';
import { annoncer, prelever, uniformePour } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { EtatDesStocks } from './stocks-et-transport';

export interface VolCache {
  unite: number;
  jour: number;
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface

export function creerVols(monde: () => Monde, p: Parametres) {
  const regles = creerRegleDeLEtat(p);

  // D-0070 : A1 est le propriétaire absent. Le joueur visite sa forêt par une expertise.
  function moisSansVisite(unite: number, contexte: ContexteDePas): number {
    const { achetees, expertises, ...forets } = contexte.lire<EtatDesForets>('forets');
    const { archetype } = proprietesActuelles(monde(), forets).de(unite);
    if (archetype === 'A1') return Infinity;
    if (archetype !== 'joueur') return 0;
    const derniereVisite = Math.max(achetees[unite]?.jour ?? 0, expertises[unite]?.jour ?? 0);
    return ((contexte.jourDeJeu - derniereVisite) * MOIS_PAR_AN) / JOURS_PAR_AN;
  }

  // Les plus gros arbres d'abord, parmi ceux qu'une scierie prendrait.
  function plusGrosBois({ peuplement, essences }: UniteForestiere, aVoler: VolumeParHa): VolumeParHa[] {
    const { partsSciables } = monde();
    const seScie = (classe: number) => essences.some(({ essence }) => partsSciables[essence][classe] > 0);
    let reste = aVoler;
    const vole = peuplement.volumeParClasse.map(() => 0);
    for (let classe = vole.length - 1; classe >= 0 && reste > 0; classe--) {
      if (!seScie(classe)) continue;
      vole[classe] = Math.min(reste, peuplement.volumeParClasse[classe]);
      reste -= vole[classe];
    }
    return vole;
  }

  return {
    // Rend les vols chez le joueur, qui ne les voit pas tout de suite.
    volerSurPied(contexte: ContexteDePas): VolCache[] {
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const proprietes = proprietesActuelles(monde(), contexte.lire<EtatDesForets>('forets'));
      return monde().unites.flatMap(({ distanceARouteM, surfaceM2, exploitable }, unite): VolCache[] => {
        if (!exploitable) return [];
        const chance = regles.chanceAnnuelleDeVolSurPied({ distanceRouteM: distanceARouteM, moisDepuisLaDerniereVisite: moisSansVisite(unite, contexte) }) / MOIS_PAR_AN;
        if (uniformePour(contexte, `vol:${unite}`) >= chance) return [];
        const { essence } = unites[unite].essences.reduce((plus, e) => (e.dixMilliemes > plus.dixMilliemes ? e : plus));
        const m3 = volumeDUnVolSurPied(uniformePour(contexte, `vol:${unite}:camions`), monde().essences[essence].chargeCamionM3);
        const prelevement = plusGrosBois(unites[unite], depuisM3ParHa(m3 / (surfaceM2 / M2_PAR_HA)));
        if (prelevement.every((v) => v === 0)) return [];
        prelever(contexte, { unite, prelevement, repartDeZero: false });
        return proprietes.de(unite).id === monde().joueur ? [{ unite, jour: contexte.jourDeJeu }] : [];
      });
    },

    // D-0238 V3 : chaque lot, chaque semaine d'attente.
    volerAuBordDesRoutes(contexte: ContexteDePas): void {
      const attendent = contexte.lire<EtatDesStocks>('stocks').lots.filter((l) => l.emplacement.type === 'bord_de_route');
      const voles = attendent.filter((l) => uniformePour(contexte, `vol:lot:${l.id}`) < regles.chanceDeVolParSemaineEnBordDeRoute(monde().unites[l.unite].distanceAuBatiM, false));
      if (voles.length === 0) return;
      contexte.ordonner('stocks', { type: 'voler', lots: voles.map((l) => l.id) });
      for (const { proprietaire, unite } of voles) if (proprietaire === monde().joueur) annoncer(contexte, { unite, nom: 'vol_au_bord_de_la_route' });
    },

    // D-0238 V4 : le joueur le découvre à sa visite suivante. Une forêt vendue garde son secret.
    decouvrir(caches: VolCache[], contexte: ContexteDePas): VolCache[] {
      if (caches.length === 0) return caches;
      const { expertises, ...forets } = contexte.lire<EtatDesForets>('forets');
      const siens = caches.filter(({ unite }) => proprietesActuelles(monde(), forets).de(unite).id === monde().joueur);
      const vus = siens.filter(({ unite, jour }) => (expertises[unite]?.jour ?? -1) >= jour);
      for (const { unite } of vus) annoncer(contexte, { unite, nom: 'vol_decouvert' });
      return siens.filter((v) => !vus.includes(v));
    },
  };
}
