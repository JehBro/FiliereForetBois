// D'où part un scénario daté dans la partie complète (U-0088, D-0174) : ses dates, ce que le joueur
// possède et l'événement. Tout découle du fichier du scénario et du bassin, jamais du hasard de la
// partie : la même situation pour tous les joueurs.

import type { Centimes } from '../argent/argent';
import { foretDeDepart } from '../foret/module-croissance';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import { saisonDesScolytes, sc1, sc2, sc3, type FichierCorbieres, type FichierDePartie, type FichierDeScenario, type FichierScolytes } from '../scenarios/scenarios';
import type { AxeDeTempete } from './couloir-de-tempete';
import { creerDepartApresKlaus, tresorerieApresKlaus } from './depart-apres-klaus';
import { creerDepartDesCorbieres } from './depart-des-corbieres';
import { creerDepartDesScolytes, type ScierieDuScenario } from './depart-des-scolytes';
import { creerMonde, type BassinDeLaPartie, type Monde } from './monde';

interface DepartCommun {
  // `valeur` : au premier jour, elle tient lieu de prix d'achat.
  foretsDuJoueur: { unite: number; valeur: Centimes }[];
  // Le joueur arrive ce jour-là, après l'année des bots seuls (D-0290 P4).
  ouvertureLe: number;
  finLe: number;
}

export interface DepartApresKlaus extends DepartCommun {
  nom: 'klaus';
  fichier: FichierDeScenario;
  tempete: AxeDeTempete & { le: number };
  // Les aides de l'État au bois de la crise.
  aidesLe: number;
}

// Les foyers d'un mois : la part de l'épicéa encore vivant qu'ils tuent ce jour-là. `annee` : 1 la première
// année de l'épidémie.
export interface VagueDeFoyers {
  le: number;
  annee: number;
  part: number;
}

export interface DepartDesScolytes extends DepartCommun {
  nom: 'scolytes';
  fichier: FichierScolytes;
  vagues: VagueDeFoyers[];
  scierie: ScierieDuScenario;
  aidesLe: number;
}

export interface DepartDesCorbieres extends DepartCommun {
  nom: 'corbieres';
  fichier: FichierCorbieres;
  feuLe: number;
  // Les forêts sur le passage du feu. `resistance`, de 0 à 1 : il détruit celles qui en ont moins que la
  // part détruite.
  traversees: { unite: number; resistance: number }[];
}

export type DepartDuScenario = DepartApresKlaus | DepartDesScolytes | DepartDesCorbieres;

// Les scénarios jouables, la région dont ils suivent les paramètres et le vrai territoire où ils
// se jouent (D-0173, D-0196).
export type NomDeScenario = DepartDuScenario['nom'];
export const REGION_DU_SCENARIO: Record<NomDeScenario, string> = { klaus: 'nouvelle_aquitaine', scolytes: 'grand_est', corbieres: 'occitanie' };
export const TERRITOIRE_DU_SCENARIO: Record<NomDeScenario, string> = { klaus: 'landes', scolytes: 'vosges', corbieres: 'corbieres' };
// Tant que le fichier de paramètres n'a pas tout cela, le scénario ne se joue pas.
const PARAMETRES_ATTENDUS: Record<NomDeScenario, string[]> = { klaus: ['surface_joueur_sc1'], scolytes: ['serie_prix_epicea_sc2', 'saison_scolytes', 'catalogue_lignes'], corbieres: ['surface_joueur_sc3', 'surface_parcourue_feu_sc3'] };
const FICHIERS: Record<NomDeScenario, (p: Parametres) => FichierDePartie> = {
  klaus: (p) => sc1(lireNombre(p, 'surface_joueur_sc1')),
  scolytes: (p) => sc2(consommationDeLaLigneMoyenneM3(p), saisonDesScolytes(p)),
  corbieres: (p) => sc3(lireNombre(p, 'surface_joueur_sc3'), lireNombre(p, 'part_detruite_sans_preparation')),
};

// D-0375 P3 : ce que la ligne moyenne du jeu scie dans l'année.
function consommationDeLaLigneMoyenneM3(p: Parametres): number {
  const { moyenne } = lireValeur(p, 'catalogue_lignes') as { moyenne: { debit_ligne_m3_jour: number } };
  return moyenne.debit_ligne_m3_jour * lireNombre(p, 'jours_travailles_an');
}

export const fichierDuScenario = (nom: NomDeScenario, p: Parametres): FichierDePartie | null =>
  (PARAMETRES_ATTENDUS[nom].every((attendu) => attendu in p.valeurs) ? FICHIERS[nom](p) : null);

export const scenariosJouables = (p: Parametres): NomDeScenario[] =>
  (Object.keys(FICHIERS) as NomDeScenario[]).filter((nom) => fichierDuScenario(nom, p) !== null);

export function mondeDuScenario(fichier: FichierDePartie, bassin: BassinDeLaPartie, p: Parametres): Monde {
  const monde = creerMonde(bassin, p);
  const { unites } = foretDeDepart(bassin.paquet, bassin.region, p);
  if (fichier.id === 'klaus') {
    const depart = creerDepartApresKlaus(fichier, monde, unites, p);
    monde.scenario = depart;
    monde.tresoreriesDeDepart[monde.joueur] = tresorerieApresKlaus(depart, monde, unites, p);
    return monde;
  }
  if (fichier.id === 'corbieres') {
    const { depart, tresorerie } = creerDepartDesCorbieres(fichier, monde, unites, p);
    monde.scenario = depart;
    monde.tresoreriesDeDepart[monde.joueur] = tresorerie;
    return monde;
  }
  const { depart, scierie } = creerDepartDesScolytes(fichier, monde, unites, p);
  monde.scenario = depart;
  monde.scieries[scierie.rang] = scierie;
  monde.tresoreriesDeDepart[monde.joueur] = depart.scierie.tresorerie;
  return monde;
}
