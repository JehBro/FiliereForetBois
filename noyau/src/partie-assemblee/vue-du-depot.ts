// Ce que le joueur voit de son dépôt, ou de quoi en construire un (V5, D-0330).

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { disponibleDuJoueur, type LireModule } from './commandes-de-foret';
import { creerReglesDuDepot, depotDuJoueur, enlevementsDeLaConsigne, volumeAuDepot, type Enlevements, type SorteDeDepot } from './depot-du-joueur';
import { consignesDuJoueur, type EtatDesConsignes } from './consignes-du-joueur';
import { scierieDuJoueur } from './exploitants';
import { enKm, type Monde } from './monde';
import type { EtatDesStocks } from './stocks-et-transport';
import { creerVentesAuBordDeLaRoute, type BoisAuBordDeLaRoute } from './ventes-au-bord-de-la-route';

export interface CoutsDUnDepot {
  // Par m³ de place.
  constructionCentimesM3: Centimes;
  // Par m³ de bois : posé, gardé un an, repris.
  entreeCentimesM3: Centimes;
  gardeCentimesM3An: Centimes;
  sortieCentimesM3: Centimes;
}

export interface VueDuDepot<Date = number> {
  depot: {
    sorte: SorteDeDepot;
    capaciteM3: number;
    volumeM3: number;
    lieu: { x: number; y: number };
    // null une fois ouvert.
    ouvreLe: Date | null;
    prixPayeCentimes: Centimes;
    kmDeMaScierie: number | null;
    // Par essence et qualité (D-0326 P4).
    bois: BoisAuBordDeLaRoute[];
  } | null;
  // Où en construire un ; vide quand le joueur en a déjà un.
  emplacements: { x: number; y: number }[];
  couts: Record<SorteDeDepot, CoutsDUnDepot>;
  capaciteMaxM3: number;
  autorisation: { auDelaDeM3: number; mois: number };
  conservationArroseAns: number;
  disponibleCentimes: Centimes;
  // Ce que dit la consigne C4.
  enlevements: Enlevements;
  aUneScierie: boolean;
}

export function creerVueDuDepot(monde: () => Monde, p: Parametres) {
  const regles = creerReglesDuDepot(p);
  const ventes = creerVentesAuBordDeLaRoute(monde, p);
  const couts = (sorte: SorteDeDepot): CoutsDUnDepot => {
    const { entree, garde, sortie } = regles.parM3(sorte);
    return { constructionCentimesM3: regles.prix(sorte, 1), entreeCentimesM3: entree, gardeCentimesM3An: garde, sortieCentimesM3: sortie };
  };

  return function vueDuDepot(etat: EtatPartie): VueDuDepot {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const depot = depotDuJoueur(lire);
    const scierie = scierieDuJoueur(lire, monde());
    return {
      depot: depot === null ? null : {
        sorte: depot.sorte,
        capaciteM3: depot.capaciteM3,
        volumeM3: versM3(volumeAuDepot(lire<EtatDesStocks>('stocks').lots)),
        lieu: monde().sitesDeDepot[depot.site],
        ouvreLe: depot.ouvreLe > etat.jourCourant ? depot.ouvreLe : null,
        prixPayeCentimes: depot.achete.prix,
        kmDeMaScierie: scierie === null ? null : enKm(monde().distancesDuSite(depot.site).scieriesM[scierie.rang]),
        bois: ventes.aVendre('depot', lire),
      },
      emplacements: depot === null ? monde().sitesDeDepot : [],
      couts: { sec: couts('sec'), arrose: couts('arrose') },
      capaciteMaxM3: regles.capaciteMaxM3,
      autorisation: { auDelaDeM3: regles.seuilM3, mois: regles.delaiMois },
      conservationArroseAns: lireNombre(p, 'duree_suspension_arrose'),
      disponibleCentimes: disponibleDuJoueur(lire, monde()),
      enlevements: enlevementsDeLaConsigne(consignesDuJoueur(lire<EtatDesConsignes>('consignes'), monde().joueur, p)),
      aUneScierie: scierie !== null,
    };
  };
}
