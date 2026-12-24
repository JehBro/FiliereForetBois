// Module « journal » : les totaux de la partie, relevés chaque premier du mois. Ils
// serviront aux courbes du joueur et aux bancs.

import type { Centimes } from '../argent/argent';
import type { Volume } from '../foret/grandeurs';
import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { tresorerie } from './ordres';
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
  // Les derniers premiers du mois du joueur, pour sa courbe (D-0270 point 2).
  joueur: { jour: number; tresorerieCentimes: Centimes; valeurNetteCentimes: Centimes }[];
}

const MOIS_DE_LA_COURBE = 12; // constante : D-0270 point 2

export function creerJournalDuMois(monde: () => Monde, valeurNette: (lire: LireModule, jour: number) => Centimes): ModuleDuNoyau {
  return {
    nom: 'journal',
    rythme: 'jour',
    etape: 'journal',
    etatInitial: (): EtatDuJournal => ({ releves: [], joueur: [] }),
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
      const { releves, joueur } = etat as EtatDuJournal;
      const point = {
        jour: contexte.jourDeJeu,
        tresorerieCentimes: tresorerie(contexte, monde(), monde().joueur),
        valeurNetteCentimes: valeurNette(contexte.lire, contexte.jourDeJeu),
      };
      return { releves: [...releves, releve], joueur: [...joueur, point].slice(-MOIS_DE_LA_COURBE) };
    },
  };
}
