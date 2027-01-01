// Le parc à grumes d'une scierie (U-0028, D-0013, D-0243 P3) : un stock d'entrée, puis un box par classe de diamètre.
//
// Les camions du jour déchargent dans le stock d'entrée. Le soir, chaque grume rejoint son box ; ce qui n'y tient
// pas reste à l'entrée. Le tri se déduit des lots présents : il n'est pas gardé dans l'état de la partie.

import type { Volume } from '../foret/grandeurs';
import { lireNombre, type Parametres } from '../parametres';
import { raisonDeRefus, type EtatParc } from '../scierie/reception';
import { scieCetteEssence } from './exploitants';
import type { Monde, Scierie } from './monde';
import type { LotDeBois } from './stocks-et-transport';
import { classeDuLot } from './transferts-entre-parcs';

type Grumes = Pick<LotDeBois, 'volume' | 'diametreCm'>;
export type RefusDuParc = NonNullable<ReturnType<typeof raisonDeRefus>>;

export function creerParcAGrumes(monde: () => Monde, p: Parametres) {
  const rangDuBox = (lot: Grumes): number | null => {
    const classe = classeDuLot(lot, monde());
    return classe === null ? null : monde().classesDeDiametre.indexOf(classe);
  };

  // D-0243 P3 : les boxes se partagent selon les diamètres que la scierie peut trouver dans les forêts du bassin.
  const mixes = new WeakMap<Monde['volumesParDiametre'], Map<string, number[]>>();
  function mix(scierie: Scierie): number[] {
    const { volumesParDiametre, classesDeDiametre } = monde();
    const connus = mixes.get(volumesParDiametre) ?? new Map<string, number[]>();
    mixes.set(volumesParDiametre, connus);
    const essences = Object.keys(volumesParDiametre).filter((e) => scieCetteEssence(scierie, e, monde()));
    const cle = essences.join();
    const connu = connus.get(cle);
    if (connu !== undefined) return connu;
    const volumes = classesDeDiametre.map((_, rang) => essences.reduce((s, e) => s + volumesParDiametre[e][rang], 0));
    const total = volumes.reduce((s, v) => s + v, 0);
    const parts = volumes.map((v) => (total === 0 ? 1 / volumes.length : v / total));
    connus.set(cle, parts);
    return parts;
  }

  // Le parc un matin, ses grumes triées.
  function trier(scierie: Scierie, lots: Grumes[]): EtatParc {
    const joursALEntree = lireNombre(p, 'capacite_stock_entree_jours');
    const capaciteALEntree = Math.round((scierie.capaciteParc * joursALEntree) / (joursALEntree + lireNombre(p, 'capacite_boxes_jours')));
    const parts = mix(scierie);
    const volumes = parts.map(() => 0);
    for (const lot of lots) {
      const rang = rangDuBox(lot);
      if (rang !== null) volumes[rang] += lot.volume;
      // De diamètre inconnu (bois du premier jour et du dehors) : il suit le partage des boxes.
      else parts.forEach((part, classe) => (volumes[classe] += lot.volume * part));
    }
    const boxes = parts.map((part, classe) => {
      // Un diamètre absent des forêts du premier jour garde un box : un lot à la fois y passe.
      const capacite = Math.max(1, Math.round((scierie.capaciteParc - capaciteALEntree) * part));
      return { classe, capacite, occupe: Math.min(capacite, Math.round(volumes[classe])) };
    });
    const total = lots.reduce((s, l) => s + l.volume, 0);
    return { stockEntree: { capacite: capaciteALEntree, occupe: Math.max(0, total - boxes.reduce((s, b) => s + b.occupe, 0)) }, boxes };
  }

  const billons = (lot: Grumes) => {
    const classe = rangDuBox(lot);
    return [{ volume: lot.volume, ...(classe === null ? {} : { classe }) }];
  };

  return {
    trier,
    rangDuBox,
    placeALEntree: ({ stockEntree }: EtatParc): Volume => Math.max(0, stockEntree.capacite - stockEntree.occupe),
    // Un lot voyage entier : plus gros que l'entrée, il passe quand elle est vide.
    refus(lot: Grumes, parc: EtatParc): RefusDuParc | null {
      const refus = raisonDeRefus(billons(lot), parc) ?? null;
      return refus === 'stock_entree_plein' && parc.stockEntree.occupe === 0 ? null : refus;
    },
    decharger: (volume: Volume, parc: EtatParc): EtatParc => ({ ...parc, stockEntree: { ...parc.stockEntree, occupe: parc.stockEntree.occupe + volume } }),
  };
}
