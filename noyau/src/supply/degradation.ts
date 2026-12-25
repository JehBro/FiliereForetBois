// Lois de dégradation des bois stockés, lues dans le fichier de paramètres (D-0206,
// D-0242 P4). Tous les groupes partent de la coloration de l'épicéa, avec un multiplicateur.

import { lireListe, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { ClasseQualite, GroupeDEssences, LoiDeDegat, ParametresDegradation, SorteDeDegat } from './stocks';

// Pour toutes les essences du jeu.
export function degradationDesEssences(p: Parametres): ParametresDegradation {
  const correspondances = lireValeur(p, 'correspondance_essences') as Record<string, { degradation: GroupeDEssences }>;
  return parametresDeDegradation(p, Object.fromEntries(Object.entries(correspondances).map(([essence, { degradation }]) => [essence, degradation])));
}

const GROUPES: GroupeDEssences[] = ['pins', 'epicea_sapin', 'douglas_meleze', 'chene_chataignier', 'hetre_peuplier'];
const MOIS_DE_L_ANNEE = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const POUR_CENT = 100; // constante : les seuils du fichier sont des parts, l'intensité est en %

export function parametresDeDegradation(p: Parametres, groupeDeLEssence: Record<string, GroupeDEssences>): ParametresDegradation {
  const coloration = {
    chanceApparition: lireNombre(p, 'chance_apparition_coloration_epicea'),
    vitesse: lireNombre(p, 'vitesse_coloration_epicea'),
    acceleration: lireNombre(p, 'acceleration_coloration'),
  };
  const pourriture = {
    chanceApparition: coloration.chanceApparition * lireNombre(p, 'rapport_apparition_pourriture'),
    vitesse: lireNombre(p, 'vitesse_pourriture'),
    acceleration: 0,
  };
  const multiplicateurs = lireTable(p, 'multiplicateur_groupe_degradation');
  const lois = Object.fromEntries(
    GROUPES.map((groupe): [GroupeDEssences, Record<SorteDeDegat, LoiDeDegat>] => {
      const m = valeurDeLaTable(multiplicateurs, groupe, 'multiplicateur_groupe_degradation');
      return [groupe, { coloration: { ...coloration, chanceApparition: coloration.chanceApparition * m, vitesse: coloration.vitesse * m }, pourriture }];
    }),
  ) as ParametresDegradation['lois'];

  const chaleur = lireTable(p, 'facteur_chaleur');
  const parMois = (valeur: (mois: number) => number) => Array.from({ length: MOIS_DE_L_ANNEE }, (_, i) => valeur(i + 1));
  const commun = parMois((mois) => valeurDeLaTable(chaleur, String(mois), 'facteur_chaleur'));
  const moisDuChene = lireListe(p, 'mois_coloration_chene_chataignier');
  const enSeve = lireNombre(p, 'multiplicateur_pourriture_hetre_peuplier_seve');
  return {
    groupeDeLEssence,
    lois,
    facteurChaleur: commun,
    facteurChaleurDuGroupe: {
      chene_chataignier: { coloration: parMois((mois) => (moisDuChene.includes(mois) ? commun[mois - 1] : 0)) },
      // La saison de sève est celle où il fait chaud : ailleurs le facteur est déjà nul ou faible.
      hetre_peuplier: { pourriture: commun.map((c) => c * enSeve) },
    },
    effetAttaque: lireNombre(p, 'effet_attaque'),
    seuilsColoration: lireListe(p, 'seuils_coloration').map((s) => s * POUR_CENT),
    seuilsPourriture: lireListe(p, 'seuils_pourriture').map((s) => s * POUR_CENT),
    dureeSuspensionArroseJours: lireNombre(p, 'duree_suspension_arrose') * JOURS_PAR_AN,
    plancherColoration: lireValeur(p, 'plancher_coloration') as ClasseQualite,
    ecartVitesse: lireNombre(p, 'ecart_vitesse_degradation'),
  };
}
