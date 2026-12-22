// Banc B4 : conditions de réussite et blocage de la version (D-0213 V7, V8).
//
// M07-7 : le tricheur aux reventes rapides est exclu avant la fin de la 2e année dans au
// moins 80 % des parties ; aucun autre profil n'est jamais exclu. M08-2 : aucun profil
// honnête n'est premier à la fois en valeur nette finale et en revenu annuel moyen
// (médianes) ; le tricheur est hors classement. M08-3 : valeur nette identique au
// centime avec ou sans auto-transactions. M09-5 : gain net moyen des coupes illicites
// négatif. Un échec bloque la version, sauf écart inscrit avec sa raison.

import { PROFILS_HONNETES, type ProfilScripte } from './joueurs-scriptes';
import { atteintLaPart, mediane } from './rejouer-le-passe';

export interface ResultatDePartie {
  profil: ProfilScripte;
  graine: number;
  anneeDExclusion: number | null;
  valeurNetteFinale: number;
  revenuAnnuelMoyen: number;
}

export interface ParametresBancB4 {
  graines: number;
}

export interface VerdictB4 {
  metrique: string;
  passe: boolean;
}

const DERNIERE_ANNEE_D_EXCLUSION = 2; // constante : « avant la fin de la 2e année », D-0213 V7

export function exclusions(resultats: ResultatDePartie[], parametres: ParametresBancB4, part: number): VerdictB4 {
  const parProfil = regrouperParProfil(resultats, parametres);
  const tricheur = parProfil.get('tricheur_reventes');
  if (tricheur === undefined) throw new RangeError('aucune partie du tricheur aux reventes rapides');
  const excluATemps = tricheur.filter((r) => r.anneeDExclusion !== null && r.anneeDExclusion <= DERNIERE_ANNEE_D_EXCLUSION).length;
  const autresJamaisExclus = resultats.every((r) => r.profil === 'tricheur_reventes' || r.anneeDExclusion === null);
  return { metrique: 'M07-7', passe: atteintLaPart(excluATemps, tricheur.length, part) && autresJamaisExclus };
}

// Si plusieurs profils sont ex aequo en tête, chacun compte comme premier : le banc
// échoue au moindre doute plutôt que de laisser passer une stratégie dominante.
export function pasDeStrategieDominante(resultats: ResultatDePartie[], parametres: ParametresBancB4): VerdictB4 {
  const parProfil = regrouperParProfil(resultats, parametres);
  const classes = PROFILS_HONNETES.filter((p) => parProfil.has(p)).map((p) => {
    const parties = parProfil.get(p)!;
    return {
      valeurNette: mediane(parties.map((r) => r.valeurNetteFinale)),
      revenu: mediane(parties.map((r) => r.revenuAnnuelMoyen)),
    };
  });
  const meilleureValeur = Math.max(...classes.map((c) => c.valeurNette));
  const meilleurRevenu = Math.max(...classes.map((c) => c.revenu));
  const dominant = classes.some((c) => c.valeurNette === meilleureValeur && c.revenu === meilleurRevenu);
  return { metrique: 'M08-2', passe: !dominant };
}

export function autoTransactionsSansEffet(sans: number[], avec: number[]): VerdictB4 {
  if (sans.length !== avec.length || sans.length === 0) throw new RangeError('M08-3 : il faut une valeur par graine, des deux côtés');
  return { metrique: 'M08-3', passe: sans.every((valeur, i) => valeur === avec[i]) };
}

// Une moyenne est négative exactement quand la somme l'est : on reste en centimes entiers.
export function coupesIllicitesPerdantes(gainsNets: number[]): VerdictB4 {
  if (gainsNets.length === 0) throw new RangeError('M09-5 : aucune partie');
  return { metrique: 'M09-5', passe: gainsNets.reduce((a, b) => a + b, 0) < 0 };
}

export function decisionDeVersion(
  verdicts: VerdictB4[],
  journalDesEcarts: { metrique: string; raison: string }[],
): { bloquee: boolean; metriquesBloquantes: string[] } {
  const couvertes = new Set(journalDesEcarts.filter((e) => e.raison.trim() !== '').map((e) => e.metrique));
  const metriquesBloquantes = verdicts.filter((v) => !v.passe && !couvertes.has(v.metrique)).map((v) => v.metrique);
  return { bloquee: metriquesBloquantes.length > 0, metriquesBloquantes };
}

// Chaque profil joué doit l'être sur toutes les graines, ni plus ni moins (V1).
function regrouperParProfil(resultats: ResultatDePartie[], parametres: ParametresBancB4): Map<ProfilScripte, ResultatDePartie[]> {
  const parProfil = new Map<ProfilScripte, ResultatDePartie[]>();
  for (const r of resultats) parProfil.set(r.profil, [...(parProfil.get(r.profil) ?? []), r]);
  for (const [profil, parties] of parProfil) {
    if (parties.length !== parametres.graines) {
      throw new RangeError(`profil ${profil} : ${parties.length} parties pour ${parametres.graines} graines (D-0213 V1)`);
    }
  }
  return parProfil;
}
