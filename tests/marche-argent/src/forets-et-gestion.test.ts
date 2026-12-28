/**
 * Marché des forêts et joueur investisseur (D-0061, D-0163 J1, J2, J5), gestion déléguée (D-0065),
 * frais de garderie des forêts communales (D-0101). Frais, décote, taux de gestion : PARAMÈTRES
 * fournis par les tests ; taux de garderie repris de S-0116.
 */
import { describe, expect, it } from 'vitest';
import { Assurance, Forets, Gestion } from './branchement';
import { euros } from './fixtures';

describe('acheter une forêt [D-0061, D-0163 J1]', () => {
  it('prix de référence = sol nu (1 000 €/ha) + peuplement au plus grand de sa valeur de consommation et de sa valeur d’avenir (D-0303)', () => {
    // 20 ha × 1 000 € + max(60 000, 45 000)
    expect(Forets.prixDeReference(euros(1_000), 20, euros(60_000), euros(45_000))).toBe(euros(80_000));
    // la valeur d'avenir l'emporte
    expect(Forets.prixDeReference(euros(1_000), 20, euros(30_000), euros(45_000))).toBe(euros(65_000));
  });

  it('une jeune plantation se vend à sa valeur d’avenir, pas au prix du sol nu (D-0304 P6)', () => {
    expect(Forets.prixDeReference(euros(1_000), 20, 0, euros(25_000))).toBe(euros(45_000));
  });

  it('valeur de consommation : sciage pour les bois sciables, industrie ou énergie pour le reste (D-0303 P2)', () => {
    expect(
      Forets.valeurDeConsommation([
        { volumeM3: 100, sciable: true, prixSciageM3: euros(60), prixIndustrieOuEnergieM3: euros(20) },
        { volumeM3: 50, sciable: false, prixSciageM3: euros(60), prixIndustrieOuEnergieM3: euros(20) },
      ]),
    ).toBe(euros(7_000));
  });

  it('une annonce sans acheteur est retirée après 12 mois (D-0304 P7)', () => {
    expect(Forets.annonceRetiree(11, 12)).toBe(false);
    expect(Forets.annonceRetiree(12, 12)).toBe(true);
    expect(Forets.annonceRetiree(13, 12)).toBe(true);
  });

  it('le prix payé est majoré des frais d\'acquisition', () => {
    expect(Forets.prixDAchat(euros(125_000), 0.08)).toBe(euros(135_000));
  });

  it('le prix payé est arrondi au centime le plus proche [D-0204]', () => {
    expect(Forets.prixDAchat(1_001, 0.075)).toBe(1_076); // 1 076,075 → 1 076
  });
});

describe('droits de priorité sur une petite forêt [D-0163 J1, S-0205]', () => {
  it('sous 4 ha, voisins et commune ont 2 mois ; l\'État, 3 mois, passe avant tous s\'il jouxte une forêt domaniale', () => {
    expect(Forets.droitsDePriorite(2, true)).toEqual([
      { titulaire: 'etat', delaiMois: 3 },
      expect.objectContaining({ delaiMois: 2 }),
      expect.objectContaining({ delaiMois: 2 }),
    ]);
    expect(Forets.droitsDePriorite(2, true).map((d) => d.titulaire).slice(1).sort()).toEqual(['commune', 'voisins']);
  });

  it('l\'État n\'a de droit que si le bien jouxte une forêt domaniale', () => {
    expect(Forets.droitsDePriorite(2, false).map((d) => d.titulaire)).not.toContain('etat');
  });

  it('au-delà de 4 ha, aucun droit de priorité', () => {
    expect(Forets.droitsDePriorite(12, true)).toEqual([]);
  });

  it('le joueur peut perdre la vente : un titulaire qui exerce son droit l\'emporte', () => {
    const droits = Forets.droitsDePriorite(2, false);
    expect(Forets.emporteLaVente(droits, ['voisins'], 7)).toBe('voisins');
  });

  it('si l\'État exerce son droit, il passe avant les autres', () => {
    const droits = Forets.droitsDePriorite(2, true);
    expect(Forets.emporteLaVente(droits, ['voisins', 'etat'], 7)).toBe('etat');
  });

  it('si personne n\'exerce, l\'acheteur emporte la forêt', () => {
    expect(Forets.emporteLaVente(Forets.droitsDePriorite(2, true), [], 7)).toBe(7);
  });

  it('une forêt se revend sans décote [D-0353 P1]', () => {
    expect(Forets.valeurDeRevente(euros(125_000))).toBe(euros(125_000));
  });
});

describe('assurance forêt [D-0163 J2, S-0206]', () => {
  it('indemnité = capital par hectare × surface sinistrée', () => {
    expect(Assurance.indemnite('incendie', euros(3_000), 'incendie', 12.5, euros(1_000_000))).toBe(euros(37_500));
  });

  it('jamais plus que la valeur du peuplement détruit : le plus petit des deux [D-0347 P1]', () => {
    expect(Assurance.indemnite('incendie', euros(3_000), 'incendie', 12.5, euros(20_000))).toBe(euros(20_000));
  });

  it('valeur détruite = (forêt − sol nu) × part du bois tombé [D-0354 P6]', () => {
    expect(Assurance.valeurDuPeuplementDetruit(euros(100_000), euros(30_000), 0.4)).toBe(euros(28_000));
  });

  it('la formule « incendie » ne couvre pas la tempête', () => {
    expect(Assurance.indemnite('incendie', euros(3_000), 'tempete', 10, euros(1_000_000))).toBe(0);
  });

  it('la formule « incendie, tempête et neige » couvre les trois', () => {
    for (const n of ['incendie', 'tempete', 'neige'] as const) {
      expect(Assurance.indemnite('incendie_tempete_neige', euros(2_000), n, 1, euros(1_000_000))).toBe(euros(2_000));
    }
  });

  it('aucune formule ne couvre les scolytes ni la sécheresse', () => {
    expect(Assurance.indemnite('incendie_tempete_neige', euros(2_000), 'scolytes', 5, euros(1_000_000))).toBe(0);
    expect(Assurance.indemnite('incendie_tempete_neige', euros(2_000), 'secheresse', 5, euros(1_000_000))).toBe(0);
  });
});

describe('gestion déléguée et garderie [D-0065, D-0101]', () => {
  it('le gestionnaire touche un pourcentage des ventes de bois de la forêt gérée', () => {
    expect(Gestion.remunerationDuGestionnaire(euros(48_000), 0.09)).toBe(euros(4_320));
  });

  it('cette rémunération s\'arrondit au centime le plus proche [D-0204]', () => {
    expect(Gestion.remunerationDuGestionnaire(1_005, 0.09)).toBe(90); // 90,45 → 90
  });

  const GARDERIE = { taux: 0.12, tauxMontagne: 0.1, parHaCentimes: euros(2) }; // S-0116

  it('forêt communale : 12 % des ventes plus 2 € par hectare (S-0116)', () => {
    expect(Gestion.fraisDeGarderie(euros(100_000), 50, false, GARDERIE)).toBe(euros(12_100));
  });

  it('en montagne, le taux tombe à 10 %', () => {
    expect(Gestion.fraisDeGarderie(euros(100_000), 50, true, GARDERIE)).toBe(euros(10_100));
  });
});

describe('objectifs fixés par le propriétaire [D-0065]', () => {
  const objectifs = { traitement: 'futaie_reguliere', volumeMaxParPeriodeM3: 500 };

  it('une coupe du traitement fixé, sous le volume maximal, respecte les objectifs', () => {
    expect(Gestion.respecteLesObjectifs(objectifs, { traitement: 'futaie_reguliere', volumeM3: 200 }, 250)).toBe(true);
  });

  it('jusqu’au volume maximal compris', () => {
    expect(Gestion.respecteLesObjectifs(objectifs, { traitement: 'futaie_reguliere', volumeM3: 250 }, 250)).toBe(true);
  });

  it('le volume maximal est le garde-fou du pourcentage : au-delà, la coupe ne respecte plus les objectifs', () => {
    expect(Gestion.respecteLesObjectifs(objectifs, { traitement: 'futaie_reguliere', volumeM3: 251 }, 250)).toBe(false);
  });

  it('un autre traitement que celui du propriétaire ne respecte pas les objectifs', () => {
    expect(Gestion.respecteLesObjectifs(objectifs, { traitement: 'futaie_irreguliere', volumeM3: 10 }, 0)).toBe(false);
  });
});

describe('détails du contrat de gestion [D-0226]', () => {
  const ventes = [
    { montant: euros(10_000), signeeLe: 100, encaisseeLe: 160 },
    { montant: euros(5_000), signeeLe: 200, encaisseeLe: null },
    { montant: euros(8_000), signeeLe: 300, encaisseeLe: 420 },
    { montant: euros(4_000), signeeLe: 400, encaisseeLe: 430 },
  ];

  it('le pourcentage est prélevé à l’encaissement : une vente signée mais pas encore payée ne rapporte rien (G2)', () => {
    // Au jour 200, seule la première vente est encaissée : 8 % de 10 000 €.
    expect(Gestion.remunerationEncaissee(ventes, 200, null, 0.08)).toBe(euros(800));
  });

  it('une vente signée avant la fin du contrat paie le gestionnaire même encaissée après (G4)', () => {
    // Fin au jour 350 : la vente du jour 300, encaissée au jour 420, compte ; celle du jour 400 non.
    expect(Gestion.remunerationEncaissee(ventes, 450, 350, 0.08)).toBe(euros(1_440));
  });

  it('un gestionnaire bot ne dépasse jamais le volume maximal de l’année (G3)', () => {
    expect(Gestion.volumeAutoriseAuBot(500, 400, 300)).toBe(100);
    expect(Gestion.volumeAutoriseAuBot(500, 500, 300)).toBe(0);
    expect(Gestion.volumeAutoriseAuBot(500, 100, 300)).toBe(300);
  });

  it('sans report : le volume non coupé une année ne s’ajoute pas à la suivante', () => {
    // Nouvelle année : on repart de zéro coupé, plafond inchangé.
    expect(Gestion.volumeAutoriseAuBot(500, 0, 800)).toBe(500);
  });

  it('un joueur peut dépasser après avertissement ; le propriétaire peut résilier sans préavis, et c’est une rupture pour la réputation (G3)', () => {
    expect(Gestion.depassementDuJoueur(500, 400, 150)).toEqual({
      avertissementAvant: true,
      resiliationSansPreavisPossible: true,
      ruptureDeContratPourLaReputation: true,
    });
  });

  it('sous le volume maximal, rien', () => {
    expect(Gestion.depassementDuJoueur(500, 400, 100)).toBeNull();
  });

  it('à la fin, les lots invendus et les obligations reviennent au propriétaire (G4)', () => {
    expect(Gestion.reprisALaFin(1, 2)).toEqual({ lotsInvendus: 1, obligations: 1 });
  });
});
