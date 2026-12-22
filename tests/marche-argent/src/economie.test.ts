/**
 * Argent du joueur : valeur nette, emprunt, saisie, filet de relance, délais de paiement.
 * D-0026 : valeur nette = trésorerie + valeur des actifs.
 * D-0063 : chaque actif vaut la moyenne longue des transactions de sa catégorie, hors transactions
 * du joueur avec lui-même ; D-0131 (point 13) : au départ, sa valeur de référence réelle.
 * D-0064 : emprunt plafonné par la valeur des actifs ; saisie jusqu'à couvrir l'impayé ;
 * pas de relance tant qu'une dette court. U-0041 : relance plafonnée, un nombre limité de fois.
 * D-0091 : les paiements arrivent avec un délai qui dépend du type de vente (sciages : 60 jours au plus).
 */
import { describe, expect, it } from 'vitest';
import { Economie } from './branchement';
import type { Actif, TransactionDActif } from './contrat';
import { euros, verifierRefus } from './fixtures';

const CATEGORIE = 'chene_jeune_mecanisable'; // type × classe d'âge × exploitabilité (D-0131)
const REFERENCE = { [CATEGORIE]: euros(9_000), scierie_petite: euros(800_000) };
const DUREE = 365;
const JOUR = 1_000;

function vente(jour: number, prixEuros: number, modif: Partial<TransactionDActif> = {}): TransactionDActif {
  return { categorie: CATEGORIE, jour, prixCentimes: euros(prixEuros), vendeur: 10, acheteur: 20, ...modif };
}

const foret: Actif = { id: 1, categorie: CATEGORIE };
const valeur = (transactions: TransactionDActif[]) => Economie.valeurDUnActif(foret, transactions, JOUR, DUREE, REFERENCE);

describe('valeur d\'un actif [D-0063, D-0131]', () => {
  it('moyenne des transactions de sa catégorie sur la durée de la moyenne', () => {
    expect(valeur([vente(800, 10_000), vente(900, 14_000)])).toBe(euros(12_000));
  });

  it('une transaction où le vendeur est aussi l\'acheteur ne compte pas', () => {
    expect(valeur([vente(800, 10_000), vente(900, 50_000, { vendeur: 30, acheteur: 30 })])).toBe(euros(10_000));
  });

  it('une transaction pile au bord de la fenêtre est comptée [D-0207 M7]', () => {
    expect(valeur([vente(JOUR - DUREE, 10_000), vente(900, 14_000)])).toBe(euros(12_000));
  });

  it('une transaction plus ancienne que la durée de la moyenne ne compte plus', () => {
    expect(valeur([vente(200, 50_000), vente(900, 10_000)])).toBe(euros(10_000));
  });

  it('les transactions d\'une autre catégorie ne comptent pas', () => {
    expect(valeur([vente(900, 10_000), vente(900, 700_000, { categorie: 'scierie_petite' })])).toBe(euros(10_000));
  });

  it('sans transaction, l\'actif vaut sa valeur de référence réelle', () => {
    expect(valeur([])).toBe(euros(9_000));
  });
});

describe('valeur nette = trésorerie + valeur des actifs [D-0026]', () => {
  it('additionne la trésorerie et chaque actif à sa valeur', () => {
    const actifs: Actif[] = [foret, { id: 2, categorie: CATEGORIE }, { id: 3, categorie: 'scierie_petite' }];
    const transactions = [vente(900, 12_000)];
    expect(Economie.valeurNette(euros(5_000), actifs, transactions, JOUR, DUREE, REFERENCE)).toBe(
      euros(5_000 + 12_000 + 12_000 + 800_000),
    );
  });
});

describe('emprunt adossé aux actifs [D-0064]', () => {
  // Actifs : 100 000 € ; plafond 0,5 : la dette ne dépasse pas 50 000 €.
  it('un emprunt sous le plafond augmente la dette', () => {
    expect(Economie.emprunter(euros(20_000), euros(25_000), euros(100_000), 0.5)).toBe(euros(45_000));
  });

  it('un emprunt qui porterait la dette au-delà du plafond est refusé', () => {
    verifierRefus(() => Economie.emprunter(euros(20_000), euros(40_000), euros(100_000), 0.5));
  });
});

describe('saisie en cas de défaut [D-0064]', () => {
  const actifs = [
    { id: 1, valeurCentimes: euros(50_000) },
    { id: 2, valeurCentimes: euros(40_000) },
    { id: 3, valeurCentimes: euros(30_000) },
  ];

  // L'ordre et la décote de saisie sont des PARAMÈTRES « à proposer » : les tests les fournissent.
  it('saisit dans l\'ordre donné jusqu\'à couvrir l\'impayé, et pas au-delà', () => {
    // décote 0,2 : 40 000 € puis 32 000 € ; 72 000 € couvrent 60 000 €.
    const r = Economie.saisir(actifs, euros(60_000), 0.2, [1, 2, 3]);
    expect(r.saisis).toEqual([1, 2]);
    expect(r.produitCentimes).toBe(euros(72_000));
  });

  it('suit l\'ordre de saisie', () => {
    const r = Economie.saisir(actifs, euros(20_000), 0.2, [3, 1, 2]);
    expect(r.saisis).toEqual([3]);
  });

  it('si tout ne suffit pas, tout est saisi', () => {
    const r = Economie.saisir(actifs, euros(500_000), 0.2, [1, 2, 3]);
    expect([...r.saisis].sort()).toEqual([1, 2, 3]);
  });
});

describe('filet de relance [D-0064, U-0041]', () => {
  const parametres = { seuilRelanceCentimes: euros(1_000), nbRelancesMax: 2 };
  const enDetresse = { tresorerieCentimes: euros(200), detteCentimes: 0, actifsVendables: 0, relancesDejaRecues: 0 };

  it('possible quand la trésorerie est sous le seuil et qu\'il ne reste rien à vendre', () => {
    expect(Economie.relancePossible(enDetresse, parametres)).toBe(true);
  });

  it('impossible tant qu\'une dette court', () => {
    expect(Economie.relancePossible({ ...enDetresse, detteCentimes: euros(10) }, parametres)).toBe(false);
  });

  it('impossible s\'il reste un actif vendable', () => {
    expect(Economie.relancePossible({ ...enDetresse, actifsVendables: 1 }, parametres)).toBe(false);
  });

  it('impossible au-dessus du seuil de trésorerie', () => {
    expect(Economie.relancePossible({ ...enDetresse, tresorerieCentimes: euros(5_000) }, parametres)).toBe(false);
  });

  it('un nombre limité de fois', () => {
    expect(Economie.relancePossible({ ...enDetresse, relancesDejaRecues: 2 }, parametres)).toBe(false);
  });
});

describe('délais de paiement [D-0091, R08-09]', () => {
  const delais = { sciages: 60, sur_pied_bloc: 180 };

  it('une vente de sciages est payée au délai de son type', () => {
    expect(Economie.jourDePaiement(500, 'sciages', delais)).toBe(560);
  });

  it('le délai dépend du type de vente', () => {
    expect(Economie.jourDePaiement(500, 'sur_pied_bloc', delais)).toBeGreaterThan(
      Economie.jourDePaiement(500, 'sciages', delais),
    );
  });
});
