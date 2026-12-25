// Des arbres abattus ou tués d'un coup : la forêt les couche, le marché retire ce qui n'est
// plus à vendre tel quel, et le joueur l'apprend pour ses forêts.

import type { CauseDeChablis } from '../foret/chablis';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Monde } from './monde';
import { annoncer } from './ordres';
import { proprietesActuelles, type EtatDesForets, type NomDeNouvelle } from './proprietes';

export interface Coup {
  unite: number;
  // Part de chaque essence qui tombe ou meurt.
  parts: Record<string, number>;
}

const NOUVELLE: Record<CauseDeChablis, NomDeNouvelle> = { tempete: 'tempete', scolytes: 'scolytes', feu: 'incendie' };

export function abattreDesArbres(cause: CauseDeChablis, coups: Coup[], monde: Monde, contexte: ContexteDePas): void {
  if (coups.length === 0) return;
  contexte.ordonner('croissance', { type: 'abattre', cause, coups });
  contexte.ordonner('marche', { type: 'retirer_apres_un_sinistre', unites: coups.map((c) => c.unite) });
  const { de } = proprietesActuelles(monde, contexte.lire<EtatDesForets>('forets'));
  for (const { unite } of coups) if (de(unite).id === monde.joueur) annoncer(contexte, { unite, nom: NOUVELLE[cause] });
}
