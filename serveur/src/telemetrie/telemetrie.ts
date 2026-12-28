// Télémétrie agrégée (D-0118, D-0120, D-0170 M11).
//
// D-0118 : des métriques de décision (retours, décisions après un retour, consignes
// laissées avant départ) et des métriques usuelles (sessions).
// D-0120 et M11 : aucune mesure ne porte d'identifiant ; seul l'éditeur (les
// administrateurs) lit les statistiques ; rien n'est gardé plus de 25 mois. C'est ce
// qui exempte le jeu de bandeau de cookies.

import type { Role } from '../comptes/comptes';

export type SorteDeMesure = 'retour_du_joueur' | 'decision_apres_retour' | 'consignes_avant_depart' | 'session';

export interface Mesure {
  sorte: SorteDeMesure;
  instant: number;
  valeur?: number;
}

export interface StatistiqueDeMesure {
  nombre: number;
  moyenne?: number;
}

const CONSERVATION_MAX_MOIS = 25; // constante : plafond légal de l'exemption (D-0170 M11)

export function mesurer(mesures: Mesure[], sorte: SorteDeMesure, instant: number, valeur?: number): Mesure[] {
  const mesure: Mesure = valeur === undefined ? { sorte, instant } : { sorte, instant, valeur };
  return [...mesures, mesure];
}

export function statistiques(mesures: Mesure[], role: Role): Partial<Record<SorteDeMesure, StatistiqueDeMesure>> {
  if (role !== 'administrateur') throw new Error('statistiques réservées à l\'éditeur (D-0120)');
  const resultat: Partial<Record<SorteDeMesure, StatistiqueDeMesure>> = {};
  for (const sorte of new Set(mesures.map((m) => m.sorte))) {
    const deLaSorte = mesures.filter((m) => m.sorte === sorte);
    const valeurs = deLaSorte.flatMap((m) => (m.valeur === undefined ? [] : [m.valeur]));
    resultat[sorte] =
      valeurs.length === 0 ? { nombre: deLaSorte.length } : { nombre: deLaSorte.length, moyenne: valeurs.reduce((a, b) => a + b, 0) / valeurs.length };
  }
  return resultat;
}

// Mois calendaires, en temps universel : on garde ce qui date d'il y a au plus N mois.
export function purger(mesures: Mesure[], maintenant: number, dureeConservationMois: number): Mesure[] {
  if (!(dureeConservationMois >= 0 && dureeConservationMois <= CONSERVATION_MAX_MOIS)) {
    throw new RangeError(`durée de conservation refusée : ${dureeConservationMois} mois (25 au plus, D-0170 M11)`);
  }
  const d = new Date(maintenant);
  const limite = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth() - dureeConservationMois,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds(),
  );
  return mesures.filter((m) => m.instant >= limite);
}

// D-0312 : où s'arrêtent les joueurs dans la boutique, ce qu'ils auraient pris et comment ils
// auraient payé. Un joueur ne compte qu'une fois par étape ; rien ne le désigne dans le résultat.
export interface PassageEnBoutique {
  joueur: string;
  etape: string;
  formule?: string;
  moyen?: string;
}

export interface ParcoursDAchat {
  joueursParEtape: Record<string, number>;
  formules: Record<string, number>;
  moyens: Record<string, number>;
}

export const AUCUN_PASSAGE: ParcoursDAchat = { joueursParEtape: {}, formules: {}, moyens: {} };

// Le serveur ne garde que ces nombres : c'est le navigateur du joueur qui ne l'annonce qu'une fois.
export function compterUnPassage(total: ParcoursDAchat, { etape, formule, moyen }: Omit<PassageEnBoutique, 'joueur'>): ParcoursDAchat {
  const un = (nombres: Record<string, number>, cle?: string) => (cle === undefined ? nombres : { ...nombres, [cle]: (nombres[cle] ?? 0) + 1 });
  return { joueursParEtape: un(total.joueursParEtape, etape), formules: un(total.formules, formule), moyens: un(total.moyens, moyen) };
}

export function parcoursDAchat(passages: PassageEnBoutique[]): ParcoursDAchat {
  const joueursPar = (choix: (passage: PassageEnBoutique) => string | undefined): Record<string, number> => {
    const joueurs = new Map<string, Set<string>>();
    for (const passage of passages) {
      const valeur = choix(passage);
      if (valeur !== undefined) joueurs.set(valeur, (joueurs.get(valeur) ?? new Set()).add(passage.joueur));
    }
    return Object.fromEntries([...joueurs].map(([valeur, qui]) => [valeur, qui.size]));
  };
  return { joueursParEtape: joueursPar((x) => x.etape), formules: joueursPar((x) => x.formule), moyens: joueursPar((x) => x.moyen) };
}
