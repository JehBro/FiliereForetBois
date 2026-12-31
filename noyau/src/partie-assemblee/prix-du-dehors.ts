// Le prix du dehors pendant un scénario daté (D-0324 P2, D-0370 P1) : celui qu'a vraiment eu l'essence du
// scénario, année par année, sur pied et en euros de l'année.

import { depuisEuros, type Centimes } from '../argent/argent';
import { prixDuDehorsParAnnee } from '../marche/exterieur';
import { lireTable, type Parametres } from '../parametres';
import { premiereAnnee } from '../scenarios/scenarios';
import type { DepartDuScenario, NomDeScenario } from './depart-du-scenario';
import type { Monde } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const SERIES: Record<NomDeScenario, string> = { klaus: 'serie_prix_pin_maritime_sc1' };

export function prixDeLaSerie({ nom, fichier, tempete }: Pick<DepartDuScenario, 'nom' | 'fichier'> & { tempete: { le: number } }, jour: number, p: Parametres): number {
  // Une valeur par année, qui tient toute l'année (D-0370, précision). Celle de l'année de la tempête attend la tempête : dès le 1er janvier, elle
  // l'annoncerait au joueur (D-0214 K3).
  const annee = premiereAnnee(fichier) + Math.floor(jour / JOURS_PAR_AN);
  return prixDuDehorsParAnnee(lireTable(p, SERIES[nom]), jour < tempete.le ? Math.min(annee, fichier.evenement.date.annee - 1) : annee);
}

// Ce que vaut dehors, sur pied, un produit coté dans le bassin. Dans un scénario daté, l'essence de
// référence suit les prix réels de ses années (D-0370 P1).
export function creerPrixSurPiedDuDehors(monde: () => Monde, p: Parametres): (produit: string, jour: number) => Centimes {
  const reference = lireTable(p, 'prix_reference_sur_pied');
  return (produit, jour) => {
    const { scenario } = monde();
    return depuisEuros(scenario !== undefined && produit === scenario.fichier.essenceDeReference ? prixDeLaSerie(scenario, jour, p) : reference[produit]);
  };
}
