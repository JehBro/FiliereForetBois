// Tests du développeur pour la supply et la réception, en plus des tests du registre (tests/recolte-supply).
import { describe, expect, it } from 'vitest';
import { depuisM3 } from '../foret/grandeurs';
import { receptionner } from '../scierie/reception';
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

  it('les commandes primées attendent le marché', () => {
    expect(() => choisirLesEnlevements([{ id: 1, jourAbattage: 0, distanceKm: 1 }], 'commandes_primees', 1)).toThrow(/pas encore construit/);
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
