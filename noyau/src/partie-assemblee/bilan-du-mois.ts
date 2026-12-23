// Module « journal » : les totaux de la partie, relevés chaque premier du mois. Ils
// serviront aux courbes du joueur et aux bancs.

import type { Volume } from '../foret/grandeurs';
import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { EtatDeLExploitation } from './chantiers';
import type { EtatDuMarche } from './marche-du-bois';
import type { EtatDesScieries } from './sciage';
import type { EtatDesStocks } from './stocks-et-transport';

export interface Releve {
  jour: number;
  abattu: Volume;
  scie: Volume;
  industrie: Volume;
  perdu: Volume;
  enStock: Volume;
  lotsEnVente: number;
}

export interface EtatDuJournal {
  releves: Releve[];
}

export function creerJournalDuMois(): ModuleDuNoyau {
  return {
    nom: 'journal',
    rythme: 'jour',
    etape: 'journal',
    etatInitial: (): EtatDuJournal => ({ releves: [] }),
    agir(etat, contexte) {
      if (!estPremierJourDuMois(contexte.jourDeJeu)) return etat;
      const exploitation = contexte.lire<EtatDeLExploitation>('exploitation');
      const stocks = contexte.lire<EtatDesStocks>('stocks');
      const releve: Releve = {
        jour: contexte.jourDeJeu,
        abattu: exploitation.abattu,
        scie: contexte.lire<EtatDesScieries>('scierie').consomme,
        industrie: exploitation.consommeParLIndustrie,
        perdu: stocks.perdu,
        enStock: stocks.lots.reduce((s, l) => s + l.volume, 0),
        lotsEnVente: contexte.lire<EtatDuMarche>('marche').lots.length,
      };
      return { releves: [...(etat as EtatDuJournal).releves, releve] };
    },
  };
}
