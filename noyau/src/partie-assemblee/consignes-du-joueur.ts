// Module « consignes » : les consignes de chaque joueur (D-0037), telles qu'il les a réglées.
// Tant qu'il n'a rien touché, ce sont celles qui le protègent en son absence (D-0122).

import type { ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { consignesParDefaut, reglerUneConsigneDeScierie, type Consigne } from '../supply/consignes';
import type { Scierie } from './monde';

// Par joueur, toutes ses consignes ; par rang de scierie, celles qu'il a réglées pour elle seule.
export type EtatDesConsignes = Record<string, Consigne[]>;

export const COMMANDE_DE_CONSIGNE = { type: 'regler_consigne', module: 'consignes' } as const;

export function consignesDuJoueur(etat: EtatDesConsignes, joueur: string, p: Parametres): Consigne[] {
  return etat[joueur] ?? consignesParDefaut(p);
}

export function regler(consignes: Consigne[], reglee: Consigne): Consigne[] {
  return consignes.map((c) => (c.code === reglee.code ? reglee : c));
}

// D-0329 P5 : ce qu'il a réglé pour cette scierie l'emporte.
export function consignesDeLaScierie(etat: EtatDesConsignes, joueur: string, { rang }: Pick<Scierie, 'rang'>, p: Parametres): Consigne[] {
  return (etat[rang] ?? []).reduce(regler, consignesDuJoueur(etat, joueur, p));
}

export function creerConsignes(p: Parametres): ModuleDuNoyau {
  return {
    nom: 'consignes',
    rythme: 'jour',
    // Les consignes décident pour le joueur au même moment que les bots pour eux-mêmes.
    etape: 'bots',
    etatInitial: (): EtatDesConsignes => ({}),
    agir: (etat) => etat,
    // Le contenu a été vérifié à la réception (lireConsigne).
    appliquerCommande(etat, commande) {
      const consignes = etat as EtatDesConsignes;
      const joueur = commande.acteur as string;
      if (commande.scierie !== undefined) return reglerUneConsigneDeScierie(consignes, String(commande.scierie), commande.consigne as Consigne);
      return { ...consignes, [joueur]: regler(consignesDuJoueur(consignes, joueur, p), commande.consigne as Consigne) };
    },
  };
}
