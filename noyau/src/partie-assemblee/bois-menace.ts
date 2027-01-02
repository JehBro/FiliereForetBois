// Les arbres au sol ou morts perdent leur valeur en forêt : leur vendeur ne peut pas attendre un
// meilleur prix (D-0337 P2).

import type { Centimes } from '../argent/argent';
import { limiteDuBoisMenace } from '../bots/limites';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { prixPourLaValeurDuBoisMenace } from '../marche/exterieur';
import type { Parametres } from '../parametres';
import { positionDansLAnnee } from '../temps/calendrier';
import { joursDeFile } from './chantiers';
import { composerLesChablis, estimer, qualitesSurPied, volumeTotal, type Composant } from './coupes';
import { estJourDeSeance, estPublic, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { creerPrixSurPiedDuDehors } from './prix-du-dehors';

export function creerBoisMenace(monde: () => Monde, p: Parametres) {
  const prixDuDehors = creerPrixSurPiedDuDehors(monde, p);

  function prochaineSeance(lot: LotSurPied, jour: number): number {
    const publicSeulement = estPublic(lot, monde());
    let suivant = jour + 1;
    while (!estJourDeSeance(suivant, monde(), p) || (publicSeulement && !monde().ventes.lotPublicAdmis(positionDansLAnnee(suivant).mois))) suivant += 1;
    return suivant;
  }

  const plusBonARien = ({ essence, mortLe, attaque }: Composant, jour: number) => monde().attente.plusBonARien(essence, mortLe!, jour, attaque === true);

  function vieilli(composant: Composant, jour: number): Composant {
    const { essence, usage, mortLe, attaque } = composant;
    if (usage !== 'sciage') return composant;
    return { ...composant, qualites: monde().attente.qualitesApres(qualitesSurPied(composant, monde()), essence, mortLe!, jour, attaque === true) };
  }

  return {
    // Ce que vaudrait ce bois s'il fallait le garder jusqu'à la prochaine séance où il peut passer,
    // puis attendre qu'une équipe le sorte. Au prix du dehors s'il est plus bas : après une tempête, le
    // prix affiché est encore celui d'avant (D-0374 P2).
    limite(lot: LotSurPied, { lire, jourDeJeu }: Pick<ContexteDePas, 'lire' | 'jourDeJeu'>): Centimes {
      const sortie = prochaineSeance(lot, jourDeJeu) + joursDeFile(lire, p);
      const plusTard = { ...lot, composants: lot.composants.map((c) => vieilli(c, sortie)) };
      const prix = Object.fromEntries(Object.entries(lire<EtatDuMarche>('marche').indices).map(([produit, affiche]) => [produit, prixPourLaValeurDuBoisMenace(affiche, prixDuDehors(produit, jourDeJeu))]));
      return limiteDuBoisMenace(estimer(plusTard, prix, monde()), lot.composants.every((c) => plusBonARien(c, sortie)));
    },

    // Un lot qui revient à chaque séance a vieilli depuis la précédente ; null quand il n'en reste rien.
    rafraichir(lot: LotSurPied, lotsDeLaCoupe: number, { lire, jourDeJeu }: ContexteDePas): LotSurPied | null {
      const unite = lire<EtatDeLaForet>('croissance').unites[lot.unite];
      const composants = composerLesChablis(unite, monde(), 1 / lotsDeLaCoupe, jourDeJeu + joursDeFile(lire, p));
      if (composants.length === 0) return null;
      const reste = volumeTotal(composants) / volumeTotal(lot.composants);
      return { ...lot, composants, volumeAnnonce: Math.max(1, Math.round(lot.volumeAnnonce * reste)) };
    },
  };
}
