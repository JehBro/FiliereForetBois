// Ce que pense le vendeur d'une coupe de gré à gré, face à un bot ou au joueur (I-0061 §2, §6).

import type { Centimes } from '../argent/argent';
import { a1AccepteLaSollicitation } from '../bots/coupes';
import { limiteProprietaire, urgenceProprietaire, urgenceTresorerie } from '../bots/limites';
import { espoir, repondre, type Position, type Reponse } from '../bots/moule';
import { versM3 } from '../foret/grandeurs';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { estimer, volumeTotal } from './coupes';
import { prixDemande, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { caractere, tresorerie } from './ordres';

export type VueDUnVendeur = Pick<ContexteDePas, 'lire' | 'graine'>;

export function creerVendeursDeCoupes(monde: () => Monde, p: Parametres) {
  const nombre = (nom: string) => lireNombre(p, nom);

  const estimationM3 = (lot: LotSurPied, indices: Record<string, Centimes>) => estimer(lot, indices, monde()) / versM3(volumeTotal(lot.composants));

  // D-0184 (B15) : un propriétaire dont la trésorerie passe sous le seuil d'alerte est
  // pressé de vendre ; des arbres au sol ou morts, qui se dégradent, le pressent au maximum.
  function urgence(lot: LotSurPied, lire: VueDUnVendeur['lire']): number {
    const seuil = monde().chargesMensuelles[lot.vendeur] * nombre('plancher_tresorerie_bot_mois');
    const besoinArgent = seuil > 0 ? urgenceTresorerie(tresorerie({ lire }, monde(), lot.vendeur), seuil) : 0;
    return urgenceProprietaire({ besoinArgent, boisMenace: lot.chablis === true, degradation: 0 });
  }

  // Le joueur a fixé son prix d'avance : il n'en bouge pas.
  function positionDuJoueur(lot: LotSurPied): Position {
    const prixM3 = Math.ceil(lot.prixMinimum! / versM3(lot.volumeAnnonce)) + 1;
    return { espoir: prixM3, limite: prixM3, urgence: 0, caractere: 1 };
  }

  // Prix au m³ de bois annoncé.
  function position(lot: LotSurPied, { lire, graine }: VueDUnVendeur): Position {
    if (lot.prixMinimum !== undefined) return positionDuJoueur(lot);
    const estimation = Math.round(estimationM3(lot, lire<EtatDuMarche>('marche').indices));
    const presse = urgence(lot, lire);
    const demande = prixDemande(estimation, lot.seancesPassees, p);
    return {
      espoir: espoir('vendeur', demande, demande, nombre('ecart_espoir')),
      limite: Math.min(demande, limiteProprietaire(estimation, nombre('remise_max_proprietaire'), presse)),
      urgence: presse,
      caractere: caractere(lot.vendeur, graine, p),
    };
  }

  // Un petit propriétaire qui ne gère pas sa forêt n'a pas de prix en tête : il cède ou non à
  // une bonne offre, sans marchander.
  const neMarchandePas = (lot: LotSurPied): boolean =>
    lot.prixMinimum === undefined && lot.revente === undefined && monde().unites[lot.unite].proprietaire.archetype === 'A1';

  function reponse(lot: LotSurPied, vendeur: Position, offreM3: number): Reponse {
    if (!neMarchandePas(lot)) return repondre('vendeur', vendeur, offreM3);
    return a1AccepteLaSollicitation(offreM3, vendeur.limite, nombre('prime_sollicitation_A1')) ? { action: 'accepte' } : { action: 'refuse' };
  }

  return { estimationM3, position, neMarchandePas, reponse };
}
