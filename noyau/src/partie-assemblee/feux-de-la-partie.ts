// Les feux de forêt, mois par mois (D-0291 P2, D-0293 P5, D-0295 P4).
//
// Chaque unité brûle avec la part de forêt touchée par an dans sa région, le poids du mois et
// la combustibilité de son type. Ce que le registre ne chiffre pas encore (R-44) n'y est pas :
// l'effet d'une année sèche, la proximité des villes et des routes, le passage à l'unité voisine.

import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import type { TypeDePeuplement } from '../foret/lois-du-fichier';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { creerRisqueDeFeu, type TypeCombustible } from '../foret/risque-de-feu';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { positionDansLAnnee } from '../temps/calendrier';
import { abattreDesArbres, type Coup } from './degats-en-foret';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

const COMBUSTIBLE: Record<TypeDePeuplement, TypeCombustible> = {
  1: 'chenes', 2: 'autres_feuillus', 3: 'autres_feuillus', 4: 'resineux_plantation', 5: 'resineux_montagne', 6: 'taillis', 7: 'peupleraie', // constante : types de peuplement de D-0188
};
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerFeux(monde: () => Monde, p: Parametres) {
  const risque = creerRisqueDeFeu(p);
  const { partFaibleIntensite } = creerAleas(parametresAleasDepuis(p));
  const poidsDeLAnnee = Array.from({ length: MOIS_PAR_AN }, (_, i) => risque.poidsMensuelDuFeu(i + 1)).reduce((s, x) => s + x, 0);
  // Aucune unité n'est encore débroussaillée ni équipée.
  const partDetruite = 1 - partFaibleIntensite(0, 0);
  const combustibilite = (type: TypeDePeuplement) => risque.combustibilite(COMBUSTIBLE[type], { sousBoisDeLande: false, debroussaillee: false, anneesDepuisEclaircie: null });

  return {
    bruler(contexte: ContexteDePas): void {
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const { mois } = positionDansLAnnee(contexte.jourDeJeu);
      const chance = (risque.partDeForetBruleeParAn(monde().region) * risque.poidsMensuelDuFeu(mois)) / poidsDeLAnnee;
      const coups = unites.flatMap(({ type, essences }, unite): Coup[] =>
        (uniformePour(contexte, `feu:${unite}`) < chance * combustibilite(type) ? [{ unite, parts: Object.fromEntries(essences.map((e) => [e.essence, partDetruite])) }] : []));
      abattreDesArbres('feu', coups, monde(), contexte);
    },
  };
}
