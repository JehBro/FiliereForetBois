// Débroussailler ses forêts pour qu'elles résistent mieux au feu (U-0078, D-0232 I1 ter et I4) : un
// premier passage, puis un entretien chaque année, forêt par forêt.
//
// Le registre compte un entretien par an (D-0248 P5) : sans lui, l'effet s'arrête au bout de l'année.

import { depuisEuros, type Centimes } from '../argent/argent';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireTable, type Parametres } from '../parametres';
import type { Monde } from './monde';
import { EXTERIEUR, payer, tresorerie } from './ordres';
import type { EtatDesForets, Nouvelle } from './proprietes';

export interface ForetDebroussaillee {
  unite: number;
  // Jour du prochain entretien.
  echeanceLe: number;
  // Le joueur ne veut plus l'entretenir : elle reste propre jusque-là.
  arretee: boolean;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerDebroussaillement(monde: () => Monde, p: Parametres) {
  const { premiere_fois_m2: premiereFoisM2, entretien_annuel_m2: entretienM2 } = lireTable(p, 'cout_debroussaillement');
  const coutDe = (unite: number, parM2: number): Centimes => depuisEuros(parM2 * monde().unites[unite].surfaceM2);
  const coutDuPremierPassage = (unite: number): Centimes => coutDe(unite, premiereFoisM2);
  const coutDeLEntretien = (unite: number): Centimes => coutDe(unite, entretienM2);

  function payerLesTravaux(unite: number, montant: Centimes, contexte: ContexteDePas): void {
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'debroussaillement', unite } });
  }

  function commencer(unite: number, contexte: ContexteDePas): ForetDebroussaillee {
    payerLesTravaux(unite, coutDuPremierPassage(unite), contexte);
    return { unite, echeanceLe: contexte.jourDeJeu + JOURS_PAR_AN, arretee: false };
  }

  // L'entretien repart pour un an, sauf si le joueur l'arrête, ne peut plus payer ou n'a plus la forêt.
  function entretenir({ debroussaillees, acquises }: EtatDesForets, contexte: ContexteDePas): { debroussaillees: ForetDebroussaillee[]; nouvelles: Nouvelle[] } {
    const { jourDeJeu: jour } = contexte;
    const nouvelles: Nouvelle[] = [];
    let reste = tresorerie(contexte, monde(), monde().joueur);
    const gardees = debroussaillees.flatMap((foret): ForetDebroussaillee[] => {
      const { unite, echeanceLe, arretee } = foret;
      if (acquises[unite] !== monde().joueur) return [];
      if (echeanceLe > jour) return [foret];
      const montant = coutDeLEntretien(unite);
      if (arretee || montant > reste) {
        nouvelles.push({ jour, unite, nom: arretee ? 'debroussaillement_termine' : 'debroussaillement_impaye', montant });
        return [];
      }
      reste -= montant;
      payerLesTravaux(unite, montant, contexte);
      return [{ ...foret, echeanceLe: jour + JOURS_PAR_AN }];
    });
    return { debroussaillees: gardees, nouvelles };
  }

  return { coutDuPremierPassage, coutDeLEntretien, commencer, entretenir };
}
