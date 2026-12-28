// Ce qui menace les biens du joueur s'il s'en va (V11, U-0095, D-0113, D-0274 point 1) : ses bois
// qui attendent, et ce qu'il reste à scier. L'aléa lui-même n'est jamais annoncé.

import { chablisAVendre } from '../foret/chablis';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { depotDuLot, depotsDuJoueur } from './depot-du-joueur';
import { delaiAvantPerte } from '../supply/delai-avant-perte';
import { positionDansLAnnee } from '../temps/calendrier';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { degradationDuMonde, type EtatDesStocks, type LotDeBois } from './stocks-et-transport';

export interface BoisExpose {
  essence: string;
  lieu: 'bord_de_route' | 'parc' | 'depot';
  volumeM3: number;
  // Déjà passé dans une classe inférieure.
  declasseM3: number;
  // Avant que le lot le plus pressé perde une classe, au pire (D-0299 P5) ; null si tout est déjà déclassé.
  joursAvantPerte: number | null;
  // Ce qui attend sur une piste, où aucun camion ne passe en période humide (D-0332 P2).
  surPisteM3: number;
  // Où se trouve ce lot, s'il est au bord d'une route.
  unite: number | null;
}

// Ses parcelles où des arbres tombés ou morts attendent d'être vendus (D-0327).
export function parcellesAvecDuBoisAuSol(etat: EtatPartie, sesForets: number[]): number[] {
  const { unites } = etat.modules.croissance as EtatDeLaForet;
  const enVente = new Set((etat.modules.marche as EtatDuMarche).lots.filter((l) => l.chablis).map((l) => l.unite));
  return sesForets.filter((unite) => !enVente.has(unite) && chablisAVendre(unites[unite]).length > 0);
}

const LIEUX = { bord_de_route: 'bord_de_route', depot: 'depot', stock_entree: 'parc' } as const;

export function creerVueDesBoisExposes(monde: () => Monde, p: Parametres) {
  return function boisExposes(etat: EtatPartie): BoisExpose[] {
    const lois = degradationDuMonde(monde(), p);
    const { lots } = etat.modules.stocks as EtatDesStocks;
    const groupes = new Map<string, LotDeBois[]>();
    for (const lot of lots) {
      if (lot.proprietaire !== monde().joueur) continue;
      const cle = `${lot.essence}:${lot.emplacement.type}`;
      groupes.set(cle, [...(groupes.get(cle) ?? []), lot]);
    }
    // Tenu mouillé, le bois du dépôt ne perd rien (D-0105).
    const arroses = new Set(depotsDuJoueur((module) => etat.modules[module] as never).filter((d) => d.sorte === 'arrose').map((d) => d.id));
    const joursRestants = (lot: LotDeBois) =>
      Math.max(0, lot.jourAbattage + delaiAvantPerte(lot.essence, positionDansLAnnee(lot.jourAbattage).mois, lois) - etat.jourCourant);
    const total = (choisis: LotDeBois[]) => versM3(choisis.reduce((s, l) => s + l.volume, 0));

    const exposes = [...groupes.values()].map((groupe): BoisExpose => {
      const estDeclasse = (l: LotDeBois) => l.qualite !== l.qualiteALAbattage;
      const intacts = groupe.filter((l) => !estDeclasse(l) && !arroses.has(depotDuLot(l)!)).map((lot) => ({ lot, jours: joursRestants(lot) })).sort((a, b) => a.jours - b.jours || a.lot.id - b.lot.id);
      const [presse] = intacts;
      const auBord = groupe[0].emplacement.type === 'bord_de_route';
      return {
        essence: groupe[0].essence,
        lieu: LIEUX[groupe[0].emplacement.type as keyof typeof LIEUX],
        volumeM3: total(groupe),
        declasseM3: total(groupe.filter(estDeclasse)),
        surPisteM3: total(groupe.filter((l) => l.surPiste === true)),
        joursAvantPerte: presse?.jours ?? null,
        unite: auBord && presse !== undefined ? presse.lot.unite : null,
      };
    });
    const urgence = (b: BoisExpose) => b.joursAvantPerte ?? Infinity;
    return exposes.sort((a, b) => (urgence(a) === urgence(b) ? b.volumeM3 - a.volumeM3 : urgence(a) - urgence(b)));
  };
}
