// Les vols de bois au bord des routes (D-0238 V3, D-0241 R8). Le vol sur pied et le dépassement
// de contrat (V1, V2) viennent après janvier (D-0331 P3).

import { creerRegleDeLEtat } from '../etat/valeurs';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import type { Monde } from './monde';
import { annoncer, uniformePour } from './ordres';
import type { EtatDesStocks } from './stocks-et-transport';

export function creerVols(monde: () => Monde, p: Parametres) {
  const regles = creerRegleDeLEtat(p);

  return {
    // D-0238 V3 : chaque lot, chaque semaine d'attente.
    volerAuBordDesRoutes(contexte: ContexteDePas): void {
      const attendent = contexte.lire<EtatDesStocks>('stocks').lots.filter((l) => l.emplacement.type === 'bord_de_route');
      const voles = attendent.filter((l) => uniformePour(contexte, `vol:lot:${l.id}`) < regles.chanceDeVolParSemaineEnBordDeRoute(monde().unites[l.unite].distanceAuBatiM, false));
      if (voles.length === 0) return;
      contexte.ordonner('stocks', { type: 'voler', lots: voles.map((l) => l.id) });
      for (const { proprietaire, unite } of voles) if (proprietaire === monde().joueur) annoncer(contexte, { unite, nom: 'vol_au_bord_de_la_route' });
    },
  };
}
