// Réception d'un lot au parc à grumes de la scierie.
//
// D-0005, D-0006 : au-delà du seuil de diamètre (fin bout sous écorce), la
// scierie garde le bois sans le payer et le met en revente.
// D-0068 : le seuil est celui du type de ligne, lu dans le catalogue.
// D-0093, D-0179 : le volume d'une autre essence n'est pas payé au prix du lot ;
// son sort dépend des équipements de la scierie.
// D-0013 : stock d'entrée et un box par classe de diamètre, chacun avec sa capacité.

import type { Volume } from '../foret/grandeurs';

export interface BillonLivre {
  essence: string;
  volume: Volume;
  diametreFinBoutSousEcorceCm: number;
  // Classe de diamètre, donc box qu'il alimente.
  classe: number;
}

export interface LotLivre {
  id: number;
  essence: string;
  billons: BillonLivre[];
}

export interface TypeDeLigne {
  nom: string;
  seuilDiametreCm: number;
}

export type TraitementAutreEssence = 'non_paye' | 'paye_en_Q3' | 'matiere_a_granuler';

export interface Box {
  classe: number;
  capacite: Volume;
  occupe: Volume;
}

export interface EtatParc {
  stockEntree: { capacite: Volume; occupe: Volume };
  boxes: Box[];
}

export interface Scierie {
  typeDeLigne: string;
  traitementAutreEssence: TraitementAutreEssence;
  parc: EtatParc;
}

export interface ResultatDeReception {
  decharge: boolean;
  raison?: 'box_plein' | 'stock_entree_plein';
  volumePayeAuPrixDuLot: Volume;
  volumeHorsSeuilGardeNonPaye: Volume;
  volumeAutreEssence: Volume;
  traitementAutreEssence: TraitementAutreEssence;
  parc: EtatParc;
}

export function receptionner(lot: LotLivre, scierie: Scierie, catalogue: TypeDeLigne[]): ResultatDeReception {
  const seuil = seuilDeLaLigne(scierie.typeDeLigne, catalogue);
  const refus = raisonDeRefus(lot.billons, scierie.parc);
  if (refus !== undefined) {
    return {
      decharge: false,
      raison: refus,
      volumePayeAuPrixDuLot: 0,
      volumeHorsSeuilGardeNonPaye: 0,
      volumeAutreEssence: 0,
      traitementAutreEssence: scierie.traitementAutreEssence,
      parc: scierie.parc,
    };
  }
  let paye = 0;
  let horsSeuil = 0;
  let autreEssence = 0;
  for (const billon of lot.billons) {
    if (billon.essence !== lot.essence) autreEssence += billon.volume;
    // « Au-delà » du seuil : un billon exactement au seuil est payé.
    else if (billon.diametreFinBoutSousEcorceCm > seuil) horsSeuil += billon.volume;
    else paye += billon.volume;
  }
  const parc = scierie.parc;
  return {
    decharge: true,
    volumePayeAuPrixDuLot: paye,
    volumeHorsSeuilGardeNonPaye: horsSeuil,
    volumeAutreEssence: autreEssence,
    traitementAutreEssence: scierie.traitementAutreEssence,
    // [CONTRAT PROPOSÉ] Le stock d'entrée est sur écorce et non trié (D-0013) : tout le lot y entre d'abord.
    parc: { ...parc, stockEntree: { ...parc.stockEntree, occupe: parc.stockEntree.occupe + volumeTotal(lot.billons) } },
  };
}

function seuilDeLaLigne(typeDeLigne: string, catalogue: TypeDeLigne[]): number {
  const ligne = catalogue.find((l) => l.nom === typeDeLigne);
  if (ligne === undefined) throw new RangeError(`type de ligne absent du catalogue : ${typeDeLigne}`);
  return ligne.seuilDiametreCm;
}

// D-0013 : le camion ne décharge pas si un box qu'il doit alimenter est plein.
// [CONTRAT PROPOSÉ] Il ne décharge pas non plus si le lot ne tient pas dans le stock d'entrée.
// Un billon sans classe ne vise aucun box : son diamètre est inconnu.
export function raisonDeRefus(billons: (Pick<BillonLivre, 'volume'> & { classe?: number })[], parc: EtatParc): ResultatDeReception['raison'] {
  const classesAlimentees = new Set(billons.map((b) => b.classe));
  const boxPlein = parc.boxes.some((box) => classesAlimentees.has(box.classe) && box.occupe >= box.capacite);
  if (boxPlein) return 'box_plein';
  if (parc.stockEntree.occupe + volumeTotal(billons) > parc.stockEntree.capacite) return 'stock_entree_plein';
  return undefined;
}

function volumeTotal(billons: Pick<BillonLivre, 'volume'>[]): Volume {
  return billons.reduce((somme, b) => somme + b.volume, 0);
}
