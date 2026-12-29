// Le journal du joueur et ses filtres (V9, D-0268 points 3 à 5, D-0269).

import type { VueDuJournal } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import type { DateDeJeu } from './bassin';
import { categorieDe, type Categorie, type Evenement, type NomDEvenement } from './evenements';
import { montantExact } from './montants';

export type Journal = VueDuJournal<DateDeJeu> & { absence: { depuis: DateDeJeu; nombreDEvenements: number } | null };
export type Bilan = Journal['bilans'][number];

export interface FiltreDuJournal {
  categorie: Categorie | null;
  unite: number | null;
  // Une année de jeu, ou tout ce qui est arrivé depuis la dernière visite.
  periode: number | 'absence' | null;
}

export const SANS_FILTRE: FiltreDuJournal = { categorie: null, unite: null, periode: null };

export function filtrer({ evenements, absence }: Journal, { categorie, unite, periode }: FiltreDuJournal): Evenement[] {
  // Les plus récents sont en tête : l'absence est le début de la liste.
  const dansLaPeriode = periode === 'absence' ? evenements.slice(0, absence?.nombreDEvenements ?? 0) : evenements.filter((e) => periode === null || e.jour.annee === periode);
  return dansLaPeriode.filter((e) => (categorie === null || categorieDe(e.nom) === categorie) && (unite === null || e.unite === unite));
}

// Les filtres ne proposent que ce qui existe dans le journal.
export function choixPossibles({ evenements }: Journal): { categories: Categorie[]; unites: number[]; annees: number[] } {
  const uniques = <T>(valeurs: T[]) => [...new Set(valeurs)];
  return {
    categories: uniques(evenements.map((e) => categorieDe(e.nom))),
    unites: uniques(evenements.flatMap((e) => (e.unite === null ? [] : [e.unite]))).sort((a, b) => a - b),
    annees: uniques(evenements.map((e) => e.jour.annee)),
  };
}

const COMPTES: Partial<Record<NomDEvenement, [un: string, plusieurs: string]>> = {
  foret_achetee: ['forêt achetée', 'forêts achetées'],
  scierie_achetee: ['scierie achetée', 'scieries achetées'],
  bois_achete: ['coupe achetée pour la scierie', 'coupes achetées pour la scierie'],
  coupe_livree: ['coupe livrée à ma scierie', 'coupes livrées à mes scieries'],
  coupe_vendue: ['coupe vendue', 'coupes vendues'],
  coupe_invendue: ['coupe invendue', 'coupes invendues'],
  expertise_rendue: ['expertise', 'expertises'],
};

export function phraseDuBilan({ annee, entreesCentimes, sortiesCentimes, evenements }: Bilan): string {
  const faits = (Object.keys(COMPTES) as NomDEvenement[]).flatMap((nom) => {
    const nombre = evenements[nom] ?? 0;
    return nombre === 0 ? [] : [`${nombre} ${COMPTES[nom]![nombre > 1 ? 1 : 0]}`];
  });
  return `Année ${annee} : ${[...faits, `${montantExact(entreesCentimes)} encaissés`, `${montantExact(sortiesCentimes)} dépensés`].join(', ')}.`;
}
