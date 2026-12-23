// Tests du développeur pour la supply et la réception, en plus des tests du registre (tests/recolte-supply).
import { describe, expect, it } from 'vitest';
import { depuisM3 } from '../foret/grandeurs';
import { receptionner } from '../scierie/reception';
import { arreterArrosage, degraderUnJour, installerArrosage, type EtatStocks, type LotEnStock, type ParametresDegradation } from './stocks';
import { camionsDuJour, choisirLesEnlevements, placeDeDebardage } from './transport';

describe('transport', () => {
  it('arrondit le nombre de camions sans perdre un camion à cause de la virgule flottante', () => {
    expect(camionsDuJour(0, { camionsParJour: 100, profilHebdomadaire: [0.29] })).toBe(29);
  });

  it('refuse un jour absent du profil', () => {
    expect(() => camionsDuJour(7, { camionsParJour: 10, profilHebdomadaire: [1, 1, 1, 1, 1, 1, 1] })).toThrow();
  });

  it('refuse une unité de gestion sans place de dépôt', () => {
    expect(() => placeDeDebardage([])).toThrow();
  });

  it('« commandes du carnet » : à égalité de commande, le plus ancien abattu d\'abord (D-0245)', () => {
    const lots = [
      { id: 1, jourAbattage: 5, distanceKm: 1, sertUneCommandeFerme: true },
      { id: 2, jourAbattage: 2, distanceKm: 1, sertUneCommandeFerme: true },
      { id: 3, jourAbattage: 0, distanceKm: 1 },
    ];
    expect(choisirLesEnlevements(lots, 'commandes_du_carnet', 3)).toEqual([2, 1, 3]);
  });
});

describe('réception', () => {
  const parc = () => ({ stockEntree: { capacite: depuisM3(20), occupe: depuisM3(15) }, boxes: [] });
  const lot = { id: 1, essence: 'chene', billons: [{ essence: 'chene', volume: depuisM3(10), diametreFinBoutSousEcorceCm: 62, classe: 4 }] };

  it('un billon exactement au seuil est payé', () => {
    const grand = { ...parc(), stockEntree: { capacite: depuisM3(100), occupe: 0 } };
    const r = receptionner(lot, { typeDeLigne: 'canter', traitementAutreEssence: 'non_paye', parc: grand }, [{ nom: 'canter', seuilDiametreCm: 62 }]);
    expect(r.volumePayeAuPrixDuLot).toBe(depuisM3(10));
  });

  it('refuse un lot qui ne tient pas dans ce qui reste du stock d\'entrée', () => {
    const r = receptionner(lot, { typeDeLigne: 'canter', traitementAutreEssence: 'non_paye', parc: parc() }, [{ nom: 'canter', seuilDiametreCm: 62 }]);
    expect(r.raison).toBe('stock_entree_plein');
  });

  it('refuse un type de ligne absent du catalogue', () => {
    expect(() => receptionner(lot, { typeDeLigne: 'inconnue', traitementAutreEssence: 'non_paye', parc: parc() }, [])).toThrow();
  });
});

describe('dégradation des stocks [D-0206]', () => {
  const certaine = { chanceApparition: 1, vitesse: 3, acceleration: 0 };
  const parametres: ParametresDegradation = {
    groupeDeLEssence: { pin: 'pins' },
    lois: {
      pins: { coloration: certaine, pourriture: certaine },
      epicea_sapin: { coloration: certaine, pourriture: certaine },
      douglas_meleze: { coloration: certaine, pourriture: certaine },
      chene_chataignier: { coloration: certaine, pourriture: certaine },
      hetre_peuplier: { coloration: certaine, pourriture: certaine },
    },
    facteurChaleur: Array(12).fill(1),
    effetAttaque: 1,
    seuilsColoration: [5, 20, 50],
    seuilsPourriture: [2, 5, 10],
    dureeSuspensionArroseJours: 10,
    plancherColoration: 'Q3',
    ecartVitesse: 0,
  };
  const lot = (modif: Partial<LotEnStock> = {}): LotEnStock => ({
    id: 1,
    essence: 'pin',
    volume: 1,
    qualiteALAbattage: 'Q1',
    qualite: 'Q1',
    jourAbattage: 0,
    emplacement: { type: 'depot', depot: 1 },
    degats: { coloration: { installe: false, intensite: 0, vitesse: 0 }, pourriture: { installe: false, intensite: 0, vitesse: 0 } },
    attaque: false,
    sec: false,
    ...modif,
  });
  const milieu = { uniforme: () => 0.5 };

  it('coloration plafonnée au plancher et pourriture : la pire des deux classes l\'emporte (D-0208 N2)', () => {
    let etat: EtatStocks = { lots: [lot()], depots: [], arrosages: [] };
    for (let jour = 0; jour < 200; jour++) etat = degraderUnJour(etat, jour, 6, parametres, milieu);
    expect(etat.lots[0].qualite).toBe('rebut');
  });

  it('un lot déjà sous le plancher de coloration n\'est pas remonté', () => {
    const seule = { ...parametres, lois: { ...parametres.lois, pins: { coloration: certaine, pourriture: { ...certaine, chanceApparition: 0 } } } };
    let etat: EtatStocks = { lots: [lot({ qualiteALAbattage: 'rebut', qualite: 'rebut' })], depots: [], arrosages: [] };
    for (let jour = 0; jour < 30; jour++) etat = degraderUnJour(etat, jour, 6, seule, milieu);
    expect(etat.lots[0].qualite).toBe('rebut');
  });

  it('refuse un second arrosage au même endroit, et l\'arrêt d\'un arrosage absent', () => {
    const arrose = installerArrosage({ lots: [], depots: [], arrosages: [] }, { type: 'depot', depot: 1 }, 0);
    expect(() => installerArrosage(arrose, { type: 'depot', depot: 1 }, 1)).toThrow();
    expect(() => arreterArrosage(arrose, { type: 'depot', depot: 2 }, 1)).toThrow();
  });

  it('refuse une essence sans groupe', () => {
    expect(() => degraderUnJour({ lots: [lot({ essence: 'baobab' })], depots: [], arrosages: [] }, 0, 6, parametres, milieu)).toThrow();
  });
});
