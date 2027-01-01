// Le prix du dehors pendant un scénario daté (D-0324 P2, D-0370 P1) : celui qu'a vraiment eu l'essence du
// scénario, année par année, sur pied et en euros de l'année.

import { depuisEuros, type Centimes } from '../argent/argent';
import { prixDuDehorsParAnnee } from '../marche/exterieur';
import { lireTable, type Parametres } from '../parametres';
import { premiereAnnee, type FichierDePartie } from '../scenarios/scenarios';
import type { DepartApresKlaus, DepartDesScolytes } from './depart-du-scenario';
import type { Monde } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
type ScenarioDate = DepartApresKlaus | DepartDesScolytes;

const SERIES: Record<ScenarioDate['nom'], string> = { klaus: 'serie_prix_pin_maritime_sc1', scolytes: 'serie_prix_epicea_sc2' };

// `tempete` : celle d'« Après Klaus ».
type Serie = { nom: ScenarioDate['nom']; fichier: Pick<FichierDePartie, 'ouverture'>; tempete?: Pick<DepartApresKlaus['tempete'], 'le'> };

export function prixDeLaSerie({ nom, fichier, tempete }: Serie, jour: number, p: Parametres): number {
  // Une valeur par année, qui tient toute l'année (D-0370, D-0375 P1). Celle de l'année de la tempête attend
  // la tempête : dès le 1er janvier, elle l'annoncerait au joueur (D-0214 K3).
  const anneeDe = (j: number) => premiereAnnee(fichier) + Math.floor(j / JOURS_PAR_AN);
  const annee = tempete !== undefined && jour < tempete.le ? Math.min(anneeDe(jour), anneeDe(tempete.le) - 1) : anneeDe(jour);
  return prixDuDehorsParAnnee(lireTable(p, SERIES[nom]), annee);
}

// « Feu des Corbières », récent, garde les prix d'aujourd'hui.
const scenarioDate = ({ scenario }: Monde): ScenarioDate | null => (scenario === undefined || scenario.nom === 'corbieres' ? null : scenario);

export const suitLaSerie = (monde: Monde, produit: string): boolean => produit === scenarioDate(monde)?.fichier.essenceDeReference;

// Ce que vaut dehors, sur pied, un produit coté dans le bassin. Dans un scénario daté, l'essence de
// référence suit les prix réels de ses années (D-0370 P1).
export function creerPrixSurPiedDuDehors(monde: () => Monde, p: Parametres): (produit: string, jour: number) => Centimes {
  const reference = lireTable(p, 'prix_reference_sur_pied');
  return (produit, jour) => {
    return depuisEuros(suitLaSerie(monde(), produit) ? prixDeLaSerie(scenarioDate(monde())!, jour, p) : reference[produit]);
  };
}
