// Projection du volume sur pied d'une unité (D-0265, ARCHITECTURE §5.5 [PROPOSITION]).
//
// Fonction pure : elle ne lit que la vue de l'acteur, ne tire aucun aléa (effet année
// neutre, mortalité de fond moyenne) et n'écrit rien. Ce n'est qu'un affichage : elle
// n'a aucune valeur de règle et peut donc tourner dans le navigateur.
//
// La fertilité vraie de la parcelle n'est pas dans la vue : la projection prend la
// fertilité médiane du type (1). Le volume total ne dépend pas de la répartition par
// diamètre, donc la projection porte le volume en une seule classe.

import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { longueurDuMois } from '../temps';
import {
  mortaliteDeFond,
  pasMensuelIrregulier,
  pasMensuelRegulier,
  volumeSurPied,
  type CourbeParAge,
  type EtatParcelleIrreguliere,
  type EtatParcelleReguliere,
  type LoisDuType,
  type MoisDeCroissance,
  type TauxParCapital,
  type TrancheDeRepartition,
} from './croissance';
import { depuisM3ParHa, versM3ParHa } from './grandeurs';

export type TypeDePeuplement = '1' | '2' | '3' | '4' | '5' | '6' | '7';

export interface ParcelleProjetee {
  id: string;
  type: TypeDePeuplement;
  // Âge total en années ; absent en futaie irrégulière, qui n'a pas d'âge (R03-09).
  age?: number;
  volumeM3ParHa: number;
}

export interface VuePourProjection {
  parcelles: ParcelleProjetee[];
}

// Une éclaircie projetée est faite tout de suite, avant la première année.
export interface HypothesesDeProjection {
  eclaircie: 'aucune' | { preleveM3ParHa: number };
}

const NOM_DU_TYPE_PAR_AGE: Partial<Record<TypeDePeuplement, string>> = {
  '1': '1 Chênes réguliers',
  '2': '2 Autres feuillus réguliers',
  '4': '4 Résineux plantation',
  '5': '5 Résineux montagne',
  '6': '6 Taillis',
  '7': '7 Peupleraie',
};
const NOM_DU_TYPE_IRREGULIER: Partial<Record<TypeDePeuplement, { nom: string; groupe: 'feuillus' | 'resineux'; cle: string }>> = {
  '3': { nom: '3 Feuillus irréguliers', groupe: 'feuillus', cle: 'feuillus' },
  '5': { nom: '5 Résineux montagne irréguliers', groupe: 'resineux', cle: 'résineux' },
};
const UNE_SEULE_CLASSE: TrancheDeRepartition[] = [{ reference: 0, parts: [1] }];
const JOURS_PAR_AN = 365; // constante : année de jeu de 365 jours, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const LES_MOIS: MoisDeCroissance[] = Array.from({ length: MOIS_PAR_AN }, (_, mois) => ({ joursDuMois: longueurDuMois(mois + 1), effetAnnee: 1 }));

export function creerProjection(parametres: Parametres) {
  const mortalites = lireTable(parametres, 'taux_mortalite_fond');

  function courbe(nomDuParametre: string, type: string): CourbeParAge {
    const trouvee = (lireValeur(parametres, nomDuParametre) as Record<string, CourbeParAge>)[type];
    if (trouvee === undefined) throw new Error(`paramètre « ${nomDuParametre} » : pas de courbe pour « ${type} »`);
    return trouvee;
  }

  function loisParAge(type: string): LoisDuType {
    return {
      courbeSurPied: courbe('courbe_sur_pied', type),
      courbeProductionTotale: courbe('courbe_production_totale', type),
      facteurDensiteMax: valeurDeLaTable(lireTable(parametres, 'facteur_densite_max'), type, 'facteur_densite_max'),
      seuilSousDensite: lireNombre(parametres, 'seuil_sous_densite'),
      densiteOptimale: lireNombre(parametres, 'densite_optimale'),
      gainDensiteOptimale: lireNombre(parametres, 'gain_densite_optimale'),
      repartitionCroissance: UNE_SEULE_CLASSE,
    };
  }

  // Clés du fichier : « 0-49 », « 400-plus » ; la borne basse est avant le tiret.
  function tauxParCapital(groupe: string): TauxParCapital[] {
    const table = (lireValeur(parametres, 'taux_accroissement_annuel') as Record<string, Record<string, number>>)[groupe];
    if (table === undefined) throw new Error(`paramètre « taux_accroissement_annuel » : pas de groupe « ${groupe} »`);
    return Object.entries(table).map(([tranche, taux]) => ({ capitalMin: Number(tranche.split('-')[0]), taux }));
  }

  // Volume de départ puis volume à la fin de chaque année ; `unAn` fait pousser douze mois.
  function derouler<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
    depart: E,
    type: string,
    horizonAnnees: number,
    unMois: (etat: E, mois: MoisDeCroissance) => E,
  ): number[] {
    const taux = valeurDeLaTable(mortalites, type, 'taux_mortalite_fond');
    const serie = [versM3ParHa(volumeSurPied(depart))];
    let etat = depart;
    for (let annee = 0; annee < horizonAnnees; annee++) {
      for (const mois of LES_MOIS) etat = unMois(etat, mois);
      etat = mortaliteDeFond(etat, taux).etat;
      serie.push(versM3ParHa(volumeSurPied(etat)));
    }
    return serie;
  }

  return {
    // Volume sur pied en m³/ha : aujourd'hui, puis à la fin de chaque année de l'horizon.
    projeter(vue: VuePourProjection, idDeLUnite: string, horizonAnnees: number, hypotheses: HypothesesDeProjection): number[] {
      if (!Number.isSafeInteger(horizonAnnees) || horizonAnnees < 0) throw new RangeError(`horizon refusé : ${horizonAnnees}`);
      const parcelle = vue.parcelles.find((p) => p.id === idDeLUnite);
      if (parcelle === undefined) throw new RangeError(`unité absente de la vue : ${idDeLUnite}`);
      const preleve = hypotheses.eclaircie === 'aucune' ? 0 : hypotheses.eclaircie.preleveM3ParHa;
      if (!(preleve >= 0 && preleve <= parcelle.volumeM3ParHa)) throw new RangeError(`prélèvement refusé : ${preleve} m³/ha`);
      const volumeParClasse = [depuisM3ParHa(parcelle.volumeM3ParHa - preleve)];

      if (parcelle.age === undefined) {
        const irregulier = NOM_DU_TYPE_IRREGULIER[parcelle.type];
        if (irregulier === undefined) throw new RangeError(`le type ${parcelle.type} se projette par l'âge, absent de la vue`);
        const taux = tauxParCapital(irregulier.cle);
        const depart: EtatParcelleIrreguliere = { traitement: 'irregulier', groupe: irregulier.groupe, volumeParClasse, fertilite: 1 };
        return derouler(depart, irregulier.nom, horizonAnnees, (etat, mois) => pasMensuelIrregulier(etat, taux, UNE_SEULE_CLASSE, mois).etat);
      }

      const nom = NOM_DU_TYPE_PAR_AGE[parcelle.type];
      if (nom === undefined) throw new RangeError(`le type ${parcelle.type} n'a pas d'âge (R03-09)`);
      const lois = loisParAge(nom);
      const depart: EtatParcelleReguliere = {
        traitement: parcelle.type === '6' ? 'taillis' : 'regulier',
        ageJours: Math.round(parcelle.age * JOURS_PAR_AN),
        productionTotale: 0,
        volumeParClasse,
        fertilite: 1,
      };
      return derouler(depart, nom, horizonAnnees, (etat, mois) => pasMensuelRegulier(etat, lois, mois).etat);
    },
  };
}
