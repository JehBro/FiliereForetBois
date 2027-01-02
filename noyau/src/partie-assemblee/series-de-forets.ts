// Les séries de forêts (U-0167, D-0198 K4, D-0384 P2) : des forêts éloignées, que le joueur gère
// ensemble. Un même ordre va à toutes celles qui peuvent le suivre ; les autres restent comme elles sont.

import type { Centimes } from '../argent/argent';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { executerLOrdreDeSerie, ordreALaSerie, peutEntrerDansLaSerie } from '../marche/forets';
import { prixMinimumParDefaut } from '../marche/invendus';
import { lireNombre, type Parametres } from '../parametres';
import { creerAssurances, type Garantie } from './assurances-des-forets';
import type { CommandeDeForet, LireModule, RefusDeForet } from './commandes-de-foret';
import { boisDeLaCoupe } from './coupes';
import { coupeDuJoueur, SORTES_DE_COUPE, type SorteDeCoupe } from './coupes-du-joueur';
import { creerDebroussaillement } from './debroussaillement-des-forets';
import { uniteExpertisee } from './expertises';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { creerValeurDesForets } from './valeur-des-forets';

export type OrdreDeSerie =
  | { ordre: 'coupe'; coupe: SorteDeCoupe; enSeance: boolean }
  | { ordre: 'assurance'; garantie: Garantie }
  | { ordre: 'debroussaillement' };

export type Serie = number[];

export interface VueDeLaSerie {
  unites: Serie;
  // Pour chaque ordre, le nombre de forêts qui le suivraient et la somme de leurs montants.
  coupes: { sorte: SorteDeCoupe; forets: number; prixMinimumCentimes: Centimes }[];
  garanties: { garantie: Garantie; forets: number; primeCentimes: Centimes }[];
  debroussaillement: { forets: number; premierPassageCentimes: Centimes } | null;
}

export const serieDe = ({ series }: Pick<EtatDesForets, 'series'>, unite: number): Serie | null => series.find((s) => s.includes(unite)) ?? null;

// Une forêt vendue sort de sa série ; seule, la dernière n'en est plus une.
export function seriesEncoreAuJoueur({ series, acquises }: Pick<EtatDesForets, 'series' | 'acquises'>, joueur: string): Serie[] {
  if (series.every((s) => s.every((unite) => acquises[unite] === joueur))) return series;
  return series.map((s) => s.filter((unite) => acquises[unite] === joueur)).filter((s) => s.length > 1);
}

export function creerSeriesDeForets(
  monde: () => Monde,
  p: Parametres,
  valeurs: ReturnType<typeof creerValeurDesForets>,
  refusPourUneForet: (commande: CommandeDeForet, jour: number, lire: LireModule) => RefusDeForet | null,
) {
  const assurances = creerAssurances(monde, p);
  const debroussaillement = creerDebroussaillement(monde, p);

  // D-0308 P9 : le prix minimum proposé au joueur ; null sans expertise, car il ne connaît pas son bois.
  function prixMinimumPropose(unite: number, sorte: SorteDeCoupe, lire: LireModule): Centimes | null {
    const connue = uniteExpertisee(lire<EtatDeLaForet>('croissance').unites[unite], lire<EtatDesForets>('forets'), unite);
    const coupe = connue === null ? null : coupeDuJoueur(sorte, connue, monde(), p);
    if (connue === null || coupe === null) return null;
    const valeur = valeurs.valeurDesComposants(boisDeLaCoupe(coupe, connue, monde()), unite, lire<EtatDuMarche>('marche').indices);
    return prixMinimumParDefaut(Math.max(0, valeur), lireNombre(p, 'prix_minimum_defaut'));
  }

  // L'ordre de la série pour une seule de ses forêts, et ce qu'il coûte aujourd'hui.
  function pourUneForet(unite: number, demande: OrdreDeSerie, lire: LireModule): { commande: CommandeDeForet; cout: Centimes } | null {
    switch (demande.ordre) {
      case 'coupe': {
        const prixMinimum = prixMinimumPropose(unite, demande.coupe, lire);
        return prixMinimum === null ? null : { commande: { type: 'vendre_une_coupe', unite, coupe: demande.coupe, enSeance: demande.enSeance, prixMinimum }, cout: 0 };
      }
      case 'assurance':
        return { commande: { type: 'assurer_une_foret', unite, garantie: demande.garantie }, cout: assurances.prime(unite, demande.garantie) };
      case 'debroussaillement':
        return { commande: { type: 'debroussailler_une_foret', unite }, cout: debroussaillement.coutDuPremierPassage(unite) };
    }
  }

  // Ce que l'ordre fait vraiment : les forêts déjà servies ou empêchées n'en sont pas.
  function commandesDeLaSerie(serie: Serie, demande: OrdreDeSerie, jour: number, lire: LireModule): { commande: CommandeDeForet; cout: Centimes }[] {
    return ordreALaSerie(serie, demande.ordre).flatMap(({ foret }) => {
      const sienne = pourUneForet(foret, demande, lire);
      return sienne === null || refusPourUneForet(sienne.commande, jour, lire) !== null ? [] : [sienne];
    });
  }
  const total = (commandes: { cout: Centimes }[]): Centimes => commandes.reduce((s, { cout }) => s + cout, 0);

  return {
    commandesDeLaSerie,
    prixMinimumPropose,

    refusDeFormer(unites: number[], lire: LireModule): RefusDeForet | null {
      const forets = lire<EtatDesForets>('forets');
      if (unites.some((unite) => monde().unites[unite] === undefined)) return 'parcelle_inconnue';
      const { de } = proprietesActuelles(monde(), forets);
      if (unites.some((unite) => de(unite).id !== monde().joueur)) return 'pas_a_vous';
      return unites.every((unite) => peutEntrerDansLaSerie(serieDe(forets, unite) !== null)) ? null : 'deja_en_serie';
    },

    refusDOrdonner(serie: Serie, demande: OrdreDeSerie, disponible: Centimes, jour: number, lire: LireModule): RefusDeForet | null {
      const commandes = commandesDeLaSerie(serie, demande, jour, lire);
      if (commandes.length === 0) return 'serie_sans_foret_a_servir';
      return executerLOrdreDeSerie(commandes.map(({ cout }) => cout), disponible).fait ? null : 'tresorerie_insuffisante';
    },

    vue(unites: Serie, jour: number, lire: LireModule): VueDeLaSerie {
      const pour = (demande: OrdreDeSerie) => commandesDeLaSerie(unites, demande, jour, lire);
      const aDebroussailler = pour({ ordre: 'debroussaillement' });
      return {
        unites,
        coupes: SORTES_DE_COUPE.flatMap((sorte) => {
          const ventes = pour({ ordre: 'coupe', coupe: sorte, enSeance: true });
          const prixMinimumCentimes = ventes.reduce((s, { commande }) => s + (commande.type === 'vendre_une_coupe' ? commande.prixMinimum : 0), 0);
          return ventes.length === 0 ? [] : [{ sorte, forets: ventes.length, prixMinimumCentimes }];
        }),
        garanties: assurances.garanties.flatMap((garantie) => {
          const contrats = pour({ ordre: 'assurance', garantie });
          return contrats.length === 0 ? [] : [{ garantie, forets: contrats.length, primeCentimes: total(contrats) }];
        }),
        debroussaillement: aDebroussailler.length === 0 ? null : { forets: aDebroussailler.length, premierPassageCentimes: total(aDebroussailler) },
      };
    },
  };
}
