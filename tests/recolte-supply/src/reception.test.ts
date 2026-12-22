/**
 * Réception d'un lot au parc à grumes.
 * D-0005, D-0006 : au-delà du seuil de diamètre (fin bout sous écorce), la scierie garde le bois sans le payer.
 * D-0068 : le seuil est une caractéristique du type de ligne, non réglable.
 * D-0013 : stock d'entrée et un box par classe ; un camion ne décharge pas si un box qu'il doit alimenter est plein.
 * D-0093, D-0179 : le volume d'une autre essence n'est pas payé au prix du lot ; son sort dépend des équipements.
 */
import { describe, expect, it } from 'vitest';
import { Scierie } from './branchement';
import type { EtatParc, LotLivre, Scierie as ScierieT, TypeDeLigne } from './contrat';
import { m3, v } from './fixtures';

const CATALOGUE: TypeDeLigne[] = [
  { nom: 'canter', seuilDiametreCm: 62 },
  { nom: 'ruban', seuilDiametreCm: 80 },
];

function lot(): LotLivre {
  return {
    id: 1,
    essence: 'douglas',
    billons: [
      { essence: 'douglas', volume: v(10), diametreFinBoutSousEcorceCm: 40, classe: 3 },
      { essence: 'douglas', volume: v(5), diametreFinBoutSousEcorceCm: 70, classe: 6 },
      { essence: 'epicea', volume: v(2), diametreFinBoutSousEcorceCm: 30, classe: 2 },
    ],
  };
}

function parcVide(): EtatParc {
  return {
    stockEntree: { capacite: v(1000), occupe: v(0) },
    boxes: [0, 1, 2, 3, 4, 5, 6].map((classe) => ({ classe, capacite: v(100), occupe: v(0) })),
  };
}

function scierie(modif: Partial<ScierieT> = {}): ScierieT {
  return { typeDeLigne: 'canter', traitementAutreEssence: 'non_paye', parc: parcVide(), ...modif };
}

describe('seuil de diamètre [D-0005, D-0006, D-0068]', () => {
  it('le volume au-delà du seuil de la ligne est gardé et n\'est pas payé', () => {
    const r = Scierie.receptionner(lot(), scierie(), CATALOGUE);
    expect(r.decharge).toBe(true);
    expect(m3(r.volumeHorsSeuilGardeNonPaye)).toBeCloseTo(5, 6);
    expect(m3(r.volumePayeAuPrixDuLot)).toBeCloseTo(10, 6);
  });

  it('le seuil vient du type de ligne : une ligne à ruban (80 cm) accepte le billon de 70 cm', () => {
    const r = Scierie.receptionner(lot(), scierie({ typeDeLigne: 'ruban' }), CATALOGUE);
    expect(m3(r.volumeHorsSeuilGardeNonPaye)).toBeCloseTo(0, 6);
    expect(m3(r.volumePayeAuPrixDuLot)).toBeCloseTo(15, 6);
  });

  it('le seuil se lit au fin bout sous écorce du billon', () => {
    const gros = lot();
    gros.billons[0].diametreFinBoutSousEcorceCm = 63;
    const r = Scierie.receptionner(gros, scierie(), CATALOGUE);
    expect(m3(r.volumeHorsSeuilGardeNonPaye)).toBeCloseTo(15, 6);
  });
});

describe('volume d\'une autre essence [D-0093, D-0179]', () => {
  it('n\'est pas payé au prix du lot', () => {
    const r = Scierie.receptionner(lot(), scierie(), CATALOGUE);
    expect(m3(r.volumeAutreEssence)).toBeCloseTo(2, 6);
  });

  for (const traitement of ['non_paye', 'paye_en_Q3', 'matiere_a_granuler'] as const) {
    it(`suit l'équipement de la scierie : ${traitement}`, () => {
      const r = Scierie.receptionner(lot(), scierie({ traitementAutreEssence: traitement }), CATALOGUE);
      expect(r.traitementAutreEssence).toBe(traitement);
    });
  }

  it('un lot pur n\'a aucun volume d\'une autre essence', () => {
    const pur = lot();
    pur.billons = pur.billons.filter((b) => b.essence === 'douglas');
    const r = Scierie.receptionner(pur, scierie(), CATALOGUE);
    expect(m3(r.volumeAutreEssence)).toBeCloseTo(0, 6);
  });

  it('payé + hors seuil + autre essence = volume livré', () => {
    const r = Scierie.receptionner(lot(), scierie(), CATALOGUE);
    const total = m3(r.volumePayeAuPrixDuLot) + m3(r.volumeHorsSeuilGardeNonPaye) + m3(r.volumeAutreEssence);
    expect(total).toBeCloseTo(17, 6);
  });
});

describe('parc à grumes : box plein [D-0013]', () => {
  it('le camion ne décharge pas si un box qu\'il doit alimenter est plein', () => {
    const parc = parcVide();
    parc.boxes[3].occupe = parc.boxes[3].capacite;
    const r = Scierie.receptionner(lot(), scierie({ parc }), CATALOGUE);
    expect(r.decharge).toBe(false);
    expect(r.raison).toBe('box_plein');
  });

  it('sans déchargement, rien n\'est payé et le parc ne change pas', () => {
    const parc = parcVide();
    parc.boxes[3].occupe = parc.boxes[3].capacite;
    const r = Scierie.receptionner(lot(), scierie({ parc }), CATALOGUE);
    expect(m3(r.volumePayeAuPrixDuLot)).toBe(0);
    expect(r.parc).toEqual(parc);
  });

  it('un box plein que le lot n\'alimente pas ne bloque pas le camion', () => {
    const parc = parcVide();
    parc.boxes[0].occupe = parc.boxes[0].capacite;
    const r = Scierie.receptionner(lot(), scierie({ parc }), CATALOGUE);
    expect(r.decharge).toBe(true);
  });

  // D-0013 donne une capacité au stock d'entrée ; le refus quand il est plein est [CONTRAT PROPOSÉ].
  it('le camion ne décharge pas si le stock d\'entrée est plein', () => {
    const parc = parcVide();
    parc.stockEntree.occupe = parc.stockEntree.capacite;
    const r = Scierie.receptionner(lot(), scierie({ parc }), CATALOGUE);
    expect(r.decharge).toBe(false);
    expect(r.raison).toBe('stock_entree_plein');
  });

  // D-0013 : le stock d'entrée est sur écorce, non trié. Que tout y entre d'abord est [CONTRAT PROPOSÉ].
  it('le lot déchargé entre dans le stock d\'entrée', () => {
    const r = Scierie.receptionner(lot(), scierie(), CATALOGUE);
    expect(m3(r.parc.stockEntree.occupe)).toBeCloseTo(17, 6);
  });
});
