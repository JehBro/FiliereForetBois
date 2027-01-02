// Des arbres abattus ou tués d'un coup : la forêt les couche, le marché retire ce qui n'est
// plus à vendre tel quel, et le joueur l'apprend pour ses forêts.

import { aRefaire, type CauseDeChablis } from '../foret/chablis';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import type { Monde } from './monde';
import { creerAssurances } from './assurances-des-forets';
import { annoncer } from './ordres';
import { proprietesActuelles, type EtatDesForets, type NomDeNouvelle } from './proprietes';
import { creerRenouvellement } from './renouvellement';

export interface Coup {
  unite: number;
  // Part de chaque essence qui tombe ou meurt.
  parts: Record<string, number>;
}

const NOUVELLE: Record<CauseDeChablis, NomDeNouvelle> = { tempete: 'tempete', scolytes: 'scolytes', feu: 'incendie' };

export function creerDegatsEnForet(monde: () => Monde, p: Parametres) {
  const renouvellement = creerRenouvellement(monde, p);
  const assurances = creerAssurances(monde, p);

  return function abattreDesArbres(cause: CauseDeChablis, touchees: Coup[], contexte: ContexteDePas): void {
    // Une forêt réunie à une autre n'existe plus.
    const coups = touchees.filter(({ unite }) => !monde().videes.includes(unite));
    if (coups.length === 0) return;
    const { de } = proprietesActuelles(monde(), contexte.lire<EtatDesForets>('forets'));
    const avant = contexte.lire<EtatDeLaForet>('croissance').unites;
    contexte.ordonner('croissance', { type: 'abattre', cause, coups: coups.map((c) => ({ ...c, ...renouvellement.reprise(de(c.unite), avant[c.unite], contexte.jourDeJeu, renouvellement.pinRessemeSeul(cause, c.unite, avant[c.unite], contexte)) })) });
    contexte.ordonner('marche', { type: 'retirer_apres_un_sinistre', unites: coups.map((c) => c.unite) });
    const apres = contexte.lire<EtatDeLaForet>('croissance').unites;
    for (const { unite, parts } of coups) {
      const proprietaire = de(unite);
      if (proprietaire.id === monde().joueur) {
        annoncer(contexte, { unite, nom: NOUVELLE[cause] });
        assurances.indemniser(cause, unite, avant[unite], parts, contexte);
      }
      // D-0331 P5 : ce qui est entièrement détruit se replante comme après une coupe finale.
      if (aRefaire(apres[unite]) && !aRefaire(avant[unite])) renouvellement.replanter(cause, proprietaire, unite, avant[unite], contexte);
    }
  };
}
