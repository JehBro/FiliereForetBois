// Lois de la forêt lues dans le fichier de paramètres : une seule lecture pour la
// croissance de la partie et pour la projection affichée au joueur.

import { cleDuJeu, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { CourbeParAge, LoisDuType, TauxParCapital, TrancheDeRepartition } from './croissance';

export type TypeDePeuplement = '1' | '2' | '3' | '4' | '5' | '6' | '7';
export type GroupeDEssences = 'feuillus' | 'resineux';

// Le fichier ne nomme pas toujours un type de la même façon d'une table à l'autre.
interface NomsDuType {
  courbes: string;
  mortalite: string;
  repartition: string;
  fertilite: string;
}

const PEUPLEMENTS_PAR_AGE: Partial<Record<TypeDePeuplement, NomsDuType>> = {
  '1': noms('1 Chênes réguliers'),
  '2': noms('2 Autres feuillus réguliers'),
  '4': { ...noms('4 Résineux plantation'), repartition: '4 Résineux de plantation' },
  '5': { ...noms('5 Résineux montagne'), repartition: '5 Résineux de montagne', fertilite: '5 Résineux montagne réguliers' },
  '6': noms('6 Taillis'),
  '7': noms('7 Peupleraie'),
};
const PEUPLEMENTS_IRREGULIERS: Partial<Record<TypeDePeuplement, NomsDuType & { groupe: GroupeDEssences }>> = {
  '3': { ...noms('3 Feuillus irréguliers'), groupe: 'feuillus' },
  '5': { ...noms('5 Résineux montagne irréguliers'), repartition: '5 Résineux de montagne (irrégulier)', groupe: 'resineux' },
};
const CLE_DU_GROUPE: Record<GroupeDEssences, string> = { feuillus: 'feuillus', resineux: 'résineux' };

const RESINEUX = ['pin_maritime', 'pin_sylvestre', 'pin_laricio', 'autres_pins', 'sapin', 'epicea', 'meleze', 'douglas', 'autres_resineux'];

function noms(nom: string): NomsDuType {
  return { courbes: nom, mortalite: nom, repartition: nom, fertilite: nom };
}

export function groupeDeLEssence(essence: string): GroupeDEssences {
  return RESINEUX.includes(essence) ? 'resineux' : 'feuillus';
}

// Tout ce qu'il faut pour faire pousser un peuplement pendant une année.
export type LoisDePeuplement = { tauxDeMortalite: number; exposantDeFertilite: number } & (
  | { traitement: 'par_age'; lois: LoisDuType }
  | { traitement: 'irregulier'; groupe: GroupeDEssences; taux: TauxParCapital[]; tranches: TrancheDeRepartition[] }
);

export function lireLoisDePeuplement(parametres: Parametres, type: TypeDePeuplement, irregulier: boolean): LoisDePeuplement {
  const mortalites = lireTable(parametres, 'taux_mortalite_fond');
  if (irregulier) {
    const nomsDuType = PEUPLEMENTS_IRREGULIERS[type];
    if (nomsDuType === undefined) throw new RangeError(`le type ${type} ne se conduit pas en irrégulier (R03-09)`);
    return {
      traitement: 'irregulier',
      groupe: nomsDuType.groupe,
      tauxDeMortalite: valeurDeLaTable(mortalites, nomsDuType.mortalite, 'taux_mortalite_fond'),
      exposantDeFertilite: lireExposant(parametres, type, nomsDuType.fertilite),
      taux: lireTauxParCapital(parametres, CLE_DU_GROUPE[nomsDuType.groupe]),
      tranches: lireTranches(parametres, nomsDuType.repartition),
    };
  }
  const nomsDuType = PEUPLEMENTS_PAR_AGE[type];
  if (nomsDuType === undefined) throw new RangeError(`le type ${type} n'a pas d'âge (R03-09)`);
  return {
    traitement: 'par_age',
    tauxDeMortalite: valeurDeLaTable(mortalites, nomsDuType.mortalite, 'taux_mortalite_fond'),
    exposantDeFertilite: lireExposant(parametres, type, nomsDuType.fertilite),
    lois: {
      courbeSurPied: lireCourbe(parametres, 'courbe_sur_pied', nomsDuType.courbes),
      courbeProductionTotale: lireCourbe(parametres, 'courbe_production_totale', nomsDuType.courbes),
      facteurDensiteMax: valeurDeLaTable(lireTable(parametres, 'facteur_densite_max'), nomsDuType.courbes, 'facteur_densite_max'),
      seuilSousDensite: lireNombre(parametres, 'seuil_sous_densite'),
      densiteOptimale: lireNombre(parametres, 'densite_optimale'),
      gainDensiteOptimale: lireNombre(parametres, 'gain_densite_optimale'),
      repartitionCroissance: lireTranches(parametres, nomsDuType.repartition),
    },
  };
}

// D-0285 P1 : la peupleraie, non mesurable sur l'inventaire, a son propre paramètre.
function lireExposant(parametres: Parametres, type: TypeDePeuplement, nom: string): number {
  if (type === '7') return lireNombre(parametres, 'exposant_fertilite_peupleraie');
  return valeurDeLaTable(lireTable(parametres, 'exposant_fertilite'), nom, 'exposant_fertilite');
}

function lireCourbe(parametres: Parametres, nomDuParametre: string, type: string): CourbeParAge {
  return entreeDe<CourbeParAge>(parametres, nomDuParametre, type);
}

// Clés du fichier : « 0-49 », « 400-plus » ; la borne basse est avant le tiret.
function lireTauxParCapital(parametres: Parametres, groupe: string): TauxParCapital[] {
  const table = entreeDe<Record<string, number>>(parametres, 'taux_accroissement_annuel', groupe);
  return Object.entries(table).map(([tranche, taux]) => ({ capitalMin: Number(tranche.split('-')[0]), taux }));
}

// Clés du fichier : « âge 20+ » ou « capital 100+ », puis le diamètre au centre de la classe.
function lireTranches(parametres: Parametres, type: string): TrancheDeRepartition[] {
  const tranches = entreeDe<Record<string, Record<string, number>>>(parametres, 'repartition_diametres', type);
  return Object.entries(tranches)
    .map(([cle, parClasse]) => ({
      reference: Number(/\d+/.exec(cle)?.[0]),
      parts: Object.keys(parClasse).map(Number).sort((a, b) => a - b).map((diametre) => parClasse[diametre]),
    }))
    .sort((a, b) => a.reference - b.reference);
}

function entreeDe<T>(parametres: Parametres, nomDuParametre: string, cle: string): T {
  const entree = (lireValeur(parametres, nomDuParametre) as Record<string, T>)[cle];
  if (entree === undefined) throw new Error(`paramètre « ${nomDuParametre} » : pas de valeur pour « ${cle} »`);
  return entree;
}

// D-0152, D-0285 P3 : sensibilité au climat de chaque essence.
export function lireSensibilites(parametres: Parametres): Record<string, number> {
  const parEssence: Record<string, number> = {};
  for (const nom of ['sensibilite_climat', 'sensibilite_climat_complements']) {
    for (const [essence, valeur] of Object.entries(lireTable(parametres, nom))) parEssence[cleDuJeu(essence)] = valeur;
  }
  // L'inventaire distingue les autres pins ; le fichier les range dans les autres résineux.
  return { ...parEssence, autres_pins: parEssence.autres_resineux };
}

// D-0285 P3 : écart-type de l'effet année, par région administrative et groupe d'essences.
export function lireEcartsDeLEffetAnnee(parametres: Parametres, region: string): Record<GroupeDEssences, number> {
  const table = entreeDe<Record<string, number>>(parametres, 'ecart_effet_annee_region', region);
  const ecart = (groupe: GroupeDEssences) => valeurDeLaTable(table, CLE_DU_GROUPE[groupe], 'ecart_effet_annee_region');
  return { feuillus: ecart('feuillus'), resineux: ecart('resineux') };
}

// D-0227 F2 : k de décomposition. Le fichier groupe les pins, les chênes et les autres feuillus.
export function lireDecomposition(parametres: Parametres, essence: string): number {
  const nom = Object.keys(lireTable(parametres, 'taux_decomposition')).find((cle) => cle.split(/, | et /).some((e) => cleDuJeu(e) === familleDeDecomposition(essence)));
  if (nom === undefined) throw new Error(`paramètre « taux_decomposition » : pas de valeur pour « ${essence} »`);
  return lireTable(parametres, 'taux_decomposition')[nom];
}

function familleDeDecomposition(essence: string): string {
  if (essence.startsWith('pin_') || essence === 'autres_pins') return 'pin';
  if (essence.startsWith('chene_')) return 'chenes';
  if (['hetre', 'epicea', 'chataignier', 'douglas', 'sapin', 'meleze'].includes(essence)) return essence;
  // Pas de valeur pour les « autres résineux » : celle du groupe douglas, sapin, mélèze.
  return groupeDeLEssence(essence) === 'resineux' ? 'sapin' : 'autres_feuillus';
}
