// Module « journal » : les totaux de la partie, relevés chaque premier du mois. Ils
// serviront aux courbes du joueur et aux bancs.

import type { Centimes } from '../argent/argent';
import type { Volume } from '../foret/grandeurs';
import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { estPremierJourDuMois } from '../temps/calendrier';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDuMarche } from './marche-du-bois';
import type { ParFamille } from './marche-des-sciages';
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
  // Les prix de chaque premier du mois, pour les courbes du marché (D-0273 point 6) : le bois sur
  // pied en centimes par m³, les sciages rapportés à leur prix de départ.
  prix: { jour: number; surPied: Record<string, Centimes>; sciages: ParFamille }[];
  // Les derniers premiers du mois du joueur, pour sa courbe (D-0270 point 2).
  joueur: { jour: number; tresorerieCentimes: Centimes; valeurNetteCentimes: Centimes }[];
}

const MOIS_DE_LA_COURBE = 12; // constante : D-0270 point 2
const MOIS_DES_COURBES_DE_PRIX = 36; // constante : technique, trois ans tiennent sur un écran

export function creerJournalDuMois(monde: () => Monde, valeurNette: (lire: LireModule, jour: number) => Centimes): ModuleDuNoyau {
  return {
    nom: 'journal',
    rythme: 'jour',
    etape: 'journal',
    etatInitial: (): EtatDuJournal => ({ releves: [], prix: [], joueur: [] }),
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
      const { releves, prix, joueur } = etat as EtatDuJournal;
      const point = {
        jour: contexte.jourDeJeu,
        tresorerieCentimes: tresorerie(contexte, monde(), monde().joueur),
        valeurNetteCentimes: valeurNette(contexte.lire, contexte.jourDeJeu),
      };
      const prixDuJour = { jour: contexte.jourDeJeu, surPied: contexte.lire<EtatDuMarche>('marche').indices, sciages: contexte.lire<EtatDesScieries>('scierie').sciages.indices };
      return { releves: [...releves, releve], prix: [...prix, prixDuJour].slice(-MOIS_DES_COURBES_DE_PRIX), joueur: [...joueur, point].slice(-MOIS_DE_LA_COURBE) };
    },
  };
}
