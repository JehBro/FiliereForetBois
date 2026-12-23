// Station et exploitabilité d'une unité de gestion (D-0284 P3 et P4).
//
// Les seuils et les points sont des PARAMÈTRES, lus dans le fichier. Les relevés bruts de
// l'unité (profondeur, hydromorphie, distance, pente) viennent du paquet de bassin.

import { lireNombre, lireValeur, type Parametres } from '../parametres';

export type ClasseDExploitabilite = 'facile' | 'moyenne' | 'difficile' | 'tres_difficile';

interface PointsDExploitabilite {
  distance_m: Record<string, number>;
  pente_pct: Record<string, number>;
  impraticable: number;
}

// Chaque clé est la borne basse de sa classe, incluse (D-0284, précision du 2026-12-23).
function pointsDeLaClasse(table: Record<string, number>, valeur: number, grandeur: string): number {
  if (!Number.isFinite(valeur) || valeur < 0) throw new RangeError(`${grandeur} refusée : ${valeur}`);
  const atteintes = Object.entries(table)
    .map(([borne, points]) => ({ borne: Number(borne), points }))
    .filter((classe) => classe.borne <= valeur)
    .sort((a, b) => a.borne - b.borne);
  const classe = atteintes.pop();
  if (classe === undefined) throw new Error(`paramètre « points_exploitabilite » : aucune classe de ${grandeur} pour ${valeur}`);
  return classe.points;
}

export function creerStation(parametres: Parametres) {
  const seuilSuperficielCm = lireNombre(parametres, 'seuil_sol_superficiel_cm');
  const seuilEngorgementCm = lireNombre(parametres, 'seuil_engorgement_cm');
  const points = lireValeur(parametres, 'points_exploitabilite') as PointsDExploitabilite;
  const classes = lireValeur(parametres, 'classes_exploitabilite_points') as Record<ClasseDExploitabilite, [number, number]>;

  return {
    solSuperficiel(profondeurCm: number): boolean {
      return profondeurCm < seuilSuperficielCm;
    },

    // null : aucune trace d'hydromorphie relevée.
    solEngorge(profondeurHydromorphieCm: number | null): boolean {
      return profondeurHydromorphieCm !== null && profondeurHydromorphieCm < seuilEngorgementCm;
    },

    pointsDExploitabilite(distanceDebardageM: number, pentePct: number, impraticable: boolean): number {
      return (
        pointsDeLaClasse(points.distance_m, distanceDebardageM, 'distance de débardage') +
        pointsDeLaClasse(points.pente_pct, pentePct, 'pente de débusquage') +
        (impraticable ? points.impraticable : 0)
      );
    },

    classeDExploitabilite(total: number, itineraireImpossible: boolean): ClasseDExploitabilite {
      if (itineraireImpossible) return 'tres_difficile';
      const trouvee = Object.entries(classes).find(([, [min, max]]) => total >= min && total <= max);
      if (trouvee === undefined) throw new RangeError(`points d'exploitabilité refusés : ${total}`);
      return trouvee[0] as ClasseDExploitabilite;
    },

    // D-0301 P5 : trop escarpée, la forêt pousse et vieillit sans coupe.
    peutEtreMiseEnVente: (classe: ClasseDExploitabilite): boolean => classe !== 'tres_difficile',
  };
}
