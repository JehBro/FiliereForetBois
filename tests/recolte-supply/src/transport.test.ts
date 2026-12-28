/**
 * Transport et consignes.
 * D-0014 (flotte limitée, profil hebdomadaire), D-0102 (part fixe + part au km), D-0155 / U-0027
 * (charge selon le poids autorisé : 48 t sur 5 essieux, 57 t sur 6), R05-09 (formule de charge,
 * métrique M05-4), D-0192 (distances par le réseau, débardage à la place de dépôt la plus proche),
 * D-0037 C4 (priorité des enlèvements), D-0122 (consignes par défaut).
 */
import { describe, expect, it } from 'vitest';
import { Consignes, Transport } from './branchement';
import type { LotAEnlever, ParametresCoutVoyage, ParametresFlotte, VueGeographie } from './contrat';

const CINQ_ESSIEUX = { ptraKg: 48_000, masseTracteurKg: 8_000, masseRemorqueKg: 7_000 };
const SIX_ESSIEUX = { ...CINQ_ESSIEUX, ptraKg: 57_000 };

describe('charge d\'un camion [R05-09, D-0155, M05-4]', () => {
  it('m³ par camion = (PTRA − tracteur − remorque) / masse volumique verte', () => {
    expect(Transport.chargeParCamionM3(CINQ_ESSIEUX, 1000)).toBeCloseTo(33, 9);
    expect(Transport.chargeParCamionM3(CINQ_ESSIEUX, 1100)).toBeCloseTo(30, 9);
  });

  it('un bois plus lourd remplit moins de m³', () => {
    expect(Transport.chargeParCamionM3(CINQ_ESSIEUX, 1100)).toBeLessThan(Transport.chargeParCamionM3(CINQ_ESSIEUX, 800));
  });

  it('un camion à six essieux (57 t) porte plus qu\'un camion à cinq (48 t)', () => {
    expect(Transport.chargeParCamionM3(SIX_ESSIEUX, 1000)).toBeCloseTo(42, 9);
  });
});

// Réseau de test : par la route, 80 km entre la place 1 et l'usine 9 ; à vol d'oiseau, 50 km.
const GEOGRAPHIE: VueGeographie = {
  distanceReseauKm: (o, d) => (o === d ? 0 : 80),
  distanceVolDOiseauKm: (o, d) => (o === d ? 0 : 50),
};
const TARIF: ParametresCoutVoyage = { partFixeCentimes: 12_000, partParKmCentimes: 150 };

describe('coût d\'un voyage [D-0102, D-0192]', () => {
  it('part fixe + part au km, sur la distance par le réseau', () => {
    expect(Transport.coutDuVoyage(1, 9, GEOGRAPHIE, TARIF)).toBe(12_000 + 150 * 80);
  });

  it('n\'utilise pas la distance à vol d\'oiseau', () => {
    expect(Transport.coutDuVoyage(1, 9, GEOGRAPHIE, TARIF)).not.toBe(12_000 + 150 * 50);
  });

  it('un trajet plus long par le réseau coûte plus cher', () => {
    const plusLoin: VueGeographie = { ...GEOGRAPHIE, distanceReseauKm: (o, d) => (o === d ? 0 : 120) };
    expect(Transport.coutDuVoyage(1, 9, plusLoin, TARIF)).toBeGreaterThan(Transport.coutDuVoyage(1, 9, GEOGRAPHIE, TARIF));
  });

  it('est en centimes entiers [D-0136]', () => {
    expect(Number.isInteger(Transport.coutDuVoyage(1, 9, GEOGRAPHIE, TARIF))).toBe(true);
  });
});

describe('débardage jusqu\'à la place de dépôt la plus proche [D-0192]', () => {
  it('choisit la place la plus proche de l\'unité de gestion', () => {
    const places = [
      { id: 4, distanceDebardageM: 700 },
      { id: 2, distanceDebardageM: 350 },
      { id: 8, distanceDebardageM: 900 },
    ];
    expect(Transport.placeDeDebardage(places)).toBe(2);
  });

  it('à distance égale, la place au plus petit identifiant (égalités départagées par identifiant, A-0003)', () => {
    const places = [
      { id: 6, distanceDebardageM: 400 },
      { id: 3, distanceDebardageM: 400 },
    ];
    expect(Transport.placeDeDebardage(places)).toBe(3);
  });
});

// Profil de test : dimanche = 0 (jour de semaine 6), samedi réduit, lundi et vendredi en creux.
const FLOTTE: ParametresFlotte = { camionsParJour: 50, profilHebdomadaire: [0.8, 1, 1, 1, 0.8, 0.2, 0] };

describe('flotte limitée et profil hebdomadaire [D-0014, R05-08]', () => {
  it('le nombre de camions du jour suit le profil de la semaine', () => {
    expect(Transport.camionsDuJour(1, FLOTTE)).toBe(50);
    expect(Transport.camionsDuJour(0, FLOTTE)).toBe(40);
    expect(Transport.camionsDuJour(4, FLOTTE)).toBe(40);
  });

  it('un jour sans camion au profil, rien ne roule', () => {
    expect(Transport.camionsDuJour(6, FLOTTE)).toBe(0);
  });

  it('jamais plus de camions que la flotte', () => {
    for (let jour = 0; jour < 7; jour++) {
      expect(Transport.camionsDuJour(jour, FLOTTE)).toBeLessThanOrEqual(50);
    }
  });
});

describe('priorité des enlèvements, consigne C4 [D-0037, D-0122]', () => {
  const lots: LotAEnlever[] = [
    { id: 1, jourAbattage: 30, distanceKm: 10 },
    { id: 2, jourAbattage: 10, distanceKm: 90 },
    { id: 3, jourAbattage: 20, distanceKm: 40 },
    { id: 4, jourAbattage: 10, distanceKm: 60 },
  ];

  it('« les plus anciens » enlève d\'abord les bois abattus le plus tôt', () => {
    expect(Transport.choisirLesEnlevements(lots, 'plus_anciens', 3)).toEqual([2, 4, 3]);
  });

  it('« les plus proches » enlève d\'abord les bois les plus proches', () => {
    expect(Transport.choisirLesEnlevements(lots, 'plus_proches', 2)).toEqual([1, 3]);
  });

  it('« commandes du carnet » enlève d\'abord les lots qui servent une commande ferme [D-0245, R06-18]', () => {
    const avecCommandes = lots.map((l, i) => ({ ...l, sertUneCommandeFerme: i === 0 || i === 2 }));
    const ids = avecCommandes.filter((l) => l.sertUneCommandeFerme).map((l) => l.id).sort();
    expect([...Transport.choisirLesEnlevements(avecCommandes, 'commandes_du_carnet', 2)].sort()).toEqual(ids);
  });

  it('n\'enlève jamais plus de lots que la capacité', () => {
    expect(Transport.choisirLesEnlevements(lots, 'plus_anciens', 1)).toHaveLength(1);
  });
});

describe('consignes par défaut [D-0122, D-0131]', () => {
  const actives = () => Consignes.consignesParDefaut().filter((c) => c.active).map((c) => c.code);

  it('C1, C4 et C6 sont actives pour un joueur qui n\'a rien réglé', () => {
    expect(actives()).toEqual(expect.arrayContaining(['C1', 'C4', 'C6']));
  });

  // Le nom du paramètre (« priorite ») est [CONTRAT PROPOSÉ].
  it('par défaut, C4 enlève d\'abord les plus anciens', () => {
    const c4 = Consignes.consignesParDefaut().find((c) => c.code === 'C4')!;
    expect(c4.parametres.priorite).toBe('plus_anciens');
  });
});

describe('Transfert entre les parcs du joueur [D-0341 P2, D-0346 précision]', () => {
  const sienne = { proprietaire: 7, saisie: false };

  it('entre deux scieries du même joueur, non saisies, pour du bois déjà au parc', () => {
    expect(Transport.transfertAdmis(sienne, sienne, 7, 500, 200)).toBe(true);
  });

  it('refusé vers la scierie d’un autre', () => {
    expect(Transport.transfertAdmis(sienne, { proprietaire: 8, saisie: false }, 7, 500, 200)).toBe(false);
  });

  it('refusé si l’une des deux est saisie', () => {
    expect(Transport.transfertAdmis({ proprietaire: 7, saisie: true }, sienne, 7, 500, 200)).toBe(false);
    expect(Transport.transfertAdmis(sienne, { proprietaire: 7, saisie: true }, 7, 500, 200)).toBe(false);
  });

  it('refusé au-delà du bois présent dans le parc de départ', () => {
    expect(Transport.transfertAdmis(sienne, sienne, 7, 150, 200)).toBe(false);
  });

  it('se paie au prix du transport', () => {
    expect(Transport.coutDuTransfert(1, 9, GEOGRAPHIE, TARIF)).toBe(Transport.coutDuVoyage(1, 9, GEOGRAPHIE, TARIF));
  });

  it('bilan matière conservé : arrivé = parti − dégradation', () => {
    expect(Transport.volumeArriveDuTransfert(200, 0)).toBe(200);
    expect(Transport.volumeArriveDuTransfert(200, 3)).toBe(197);
  });
});
