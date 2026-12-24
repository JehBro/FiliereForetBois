// Ce qui se voit d'une forêt depuis le chemin (D-0302), et qui dit à quelles autres elle
// se compare.

import { volumeSurPied } from '../foret/croissance';
import { versM3ParHa } from '../foret/grandeurs';
import { lireLoisDePeuplement } from '../foret/lois-du-fichier';
import type { UniteForestiere } from '../foret/module-croissance';
import type { ClasseDExploitabilite } from '../geographie/station';
import type { Parametres } from '../parametres';

export interface ClasseDuPeuplement {
  // Années pour un âge, m³/ha pour un capital ; max null pour la dernière classe.
  sorte: 'age' | 'capital';
  min: number;
  max: number | null;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Les classes sont celles de repartition_diametres : 20 ans, ou 100 m³/ha en irrégulier.
export function classeDuPeuplement({ type, peuplement }: UniteForestiere, p: Parametres): ClasseDuPeuplement {
  const parCapital = peuplement.traitement === 'irregulier';
  const loi = lireLoisDePeuplement(p, type, parCapital);
  const bornes = (loi.traitement === 'irregulier' ? loi.tranches : loi.lois.repartitionCroissance).map((t) => t.reference);
  const valeur = parCapital ? versM3ParHa(volumeSurPied(peuplement)) : peuplement.ageJours / JOURS_PAR_AN;
  const min = Math.max(bornes[0], ...bornes.filter((b) => b <= valeur));
  return { sorte: parCapital ? 'capital' : 'age', min, max: bornes.find((b) => b > min) ?? null };
}

// D-0131 point 5 : type, classe d'âge et exploitabilité. Une forêt irrégulière n'a pas d'âge :
// sa classe est celle de son capital sur pied.
export function categorieDeForet(unite: UniteForestiere, exploitabilite: ClasseDExploitabilite, p: Parametres): string {
  const { sorte, min } = classeDuPeuplement(unite, p);
  return `${unite.type}|${sorte} ${min}|${exploitabilite}`;
}
