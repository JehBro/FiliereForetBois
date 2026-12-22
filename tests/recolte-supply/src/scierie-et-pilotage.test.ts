/**
 * Transformation à la scierie (D-0157, I-0046 P1 à P5) et pilotage de la supply à la semaine
 * (D-0160, I-0048 S1 à S4 bis). Les répartitions, durées, frais et surcoûts sont des PARAMÈTRES :
 * les tests passent les leurs.
 */
import { describe, expect, it } from 'vitest';
import type { LotDeSciages } from './contrat';
import { Pilotage, Transformation } from './branchement';
import { m3, v, verifierRefus } from './fixtures';

const REPARTITIONS = {
  douglas: { sciages: 0.5, connexes: 0.45, pertes: 0.05 },
  chene: { sciages: 0.4, connexes: 0.5, pertes: 0.1 },
};

describe('scier : sciages, connexes et pertes [D-0157 P1]', () => {
  it('un m³ de billon donne trois parts, selon l\'essence', () => {
    const d = Transformation.scier(v(100), 'douglas', REPARTITIONS);
    expect(m3(d.sciages)).toBeCloseTo(50, 6);
    expect(m3(d.connexes)).toBeCloseTo(45, 6);
    expect(m3(d.pertes)).toBeCloseTo(5, 6);
  });

  it('le volume scié est conservé', () => {
    const d = Transformation.scier(v(73), 'chene', REPARTITIONS);
    expect(m3(d.sciages + d.connexes + d.pertes)).toBeCloseTo(73, 6);
  });

  it('une essence sans répartition est refusée plutôt que sciée au hasard', () => {
    verifierRefus(() => Transformation.scier(v(10), 'hetre', REPARTITIONS));
  });
});

const lot = (id: number, autres: Partial<LotDeSciages> = {}): LotDeSciages => ({
  id,
  volume: v(20),
  etat: 'vert',
  depuisJour: 0,
  semainesSechageAir: 10,
  referenceOrigine: `LOT-${id}`,
  ...autres,
});

describe('séchage [D-0157 P2]', () => {
  it('sans séchoir, un lot vert devient sec une fois sa durée à l\'air libre écoulée', () => {
    const [avant] = Transformation.secherALAir([lot(1)], 69);
    const [apres] = Transformation.secherALAir([lot(1)], 70);
    expect(avant.etat).toBe('vert');
    expect(apres.etat).toBe('sec');
  });

  it('le sciage sec et le sciage vert restent deux produits distincts dans le stock', () => {
    const r = Transformation.secherALAir([lot(1), lot(2, { semainesSechageAir: 30 })], 100);
    expect(r.map((l) => l.etat)).toEqual(['sec', 'vert']);
  });

  it('un cycle de séchoir sèche des lots entiers, sans dépasser sa capacité', () => {
    const r = Transformation.cycleDeSechoir([lot(1), lot(2), lot(3)], { capaciteParCycle: v(45), dureeCycleJours: 10 });
    expect(r.map((l) => l.etat)).toEqual(['sec', 'sec', 'vert']);
  });

  it('le séchage garde le volume et la référence d\'origine du lot [D-0157 P5]', () => {
    const [r] = Transformation.cycleDeSechoir([lot(7)], { capaciteParCycle: v(45), dureeCycleJours: 10 });
    expect(m3(r.volume)).toBeCloseTo(20, 6);
    expect(r.referenceOrigine).toBe('LOT-7');
  });
});

describe('bois de structure et mise en service [D-0157 P3, P4]', () => {
  it('avec le marquage CE, le bois de structure s\'ajoute aux autres débouchés', () => {
    expect(Transformation.debouches(true)).toEqual(expect.arrayContaining(['structure', 'emballage', 'coffrage', 'palette']));
  });

  it('sans marquage CE, les sciages vont en emballage, coffrage ou palette', () => {
    expect([...Transformation.debouches(false)].sort()).toEqual(['coffrage', 'emballage', 'palette']);
  });

  it('un équipement ajouté n\'est en service qu\'après le délai de son dossier', () => {
    expect(Transformation.enService(100, 60, 150)).toBe(false);
    expect(Transformation.enService(100, 60, 170)).toBe(true);
  });
});

describe('pilotage à la semaine [D-0160]', () => {
  it('volume attendu : les commandes fermes, plus les prévisionnelles au taux de confirmation (S1)', () => {
    const carnet = [
      { client: 1, volume: v(100), ferme: true },
      { client: 2, volume: v(200), ferme: false },
    ];
    expect(m3(Pilotage.volumeAttendu(carnet, 0.6))).toBeCloseTo(220, 6);
  });

  it('le plan de la semaine ne dépasse pas la capacité de la ligne (S2)', () => {
    expect(m3(Pilotage.planDeLaSemaine(v(900), v(600)))).toBeCloseTo(600, 6);
    expect(m3(Pilotage.planDeLaSemaine(v(400), v(600)))).toBeCloseTo(400, 6);
  });

  it('chaque étage de la chaîne s\'exprime en jours de sciage couverts (S3)', () => {
    const j = Pilotage.joursCouverts([{ nom: 'bord_de_route', volume: v(1_000) }, { nom: 'boxes', volume: v(250) }], v(500), 5);
    expect(j.bord_de_route).toBeCloseTo(10, 9); // 500 m³ par semaine de 5 jours = 100 m³ par jour
    expect(j.boxes).toBeCloseTo(2.5, 9);
  });

  const GRILLE = [
    { preavisMinJours: 14, fraisCentimes: 0 },
    { preavisMinJours: 7, fraisCentimes: 5_000 },
    { preavisMinJours: 0, fraisCentimes: 20_000 },
  ];

  it('les frais d\'annulation baissent avec le préavis (S4)', () => {
    expect(Pilotage.fraisDAnnulation(2, GRILLE)).toBe(20_000);
    expect(Pilotage.fraisDAnnulation(10, GRILLE)).toBe(5_000);
    expect(Pilotage.fraisDAnnulation(20, GRILLE)).toBe(0);
  });

  it('les renforts sont bornés par la flotte libre du bassin et coûtent le surcoût d\'urgence (S4)', () => {
    expect(Pilotage.renfort(5, 3, 40_000, 0.25)).toEqual({ camions: 3, coutCentimes: 150_000 });
  });

  it('les renforts vont d\'abord aux clients fidèles, en dernier à ceux qui annulent souvent (S4 bis)', () => {
    const ordre = Pilotage.ordreDesRenforts([
      { client: 1, camions: 10, annulationsPassees: 6 },
      { client: 2, camions: 10, annulationsPassees: 0 },
      { client: 3, camions: 10, annulationsPassees: 2 },
    ]);
    expect(ordre).toEqual([2, 3, 1]);
  });
});

describe('Jour du plan hebdomadaire (D-0215 J3)', () => {
  // jour_semaine_depart = 3 : le jour de jeu 0 est un jeudi ; le jour 5 est un mardi.
  const DEPART = 3;

  it('le plan s’établit le jour réglé de l’acteur, mardi par défaut', () => {
    expect(Pilotage.estLeJourDuPlan(5, DEPART, 1)).toBe(true);
    expect(Pilotage.estLeJourDuPlan(12, DEPART, 1)).toBe(true);
    expect(Pilotage.estLeJourDuPlan(6, DEPART, 1)).toBe(false);
  });

  it('le jour est réglable par acteur : un acteur au vendredi fait son plan le jour 1', () => {
    expect(Pilotage.estLeJourDuPlan(1, DEPART, 4)).toBe(true);
    expect(Pilotage.estLeJourDuPlan(5, DEPART, 4)).toBe(false);
  });

  it('le plan d’un mardi porte sur la semaine suivante, du lundi au dimanche', () => {
    // Mardi = jour 5 ; lundi suivant = jour 11 ; dimanche = jour 17.
    expect(Pilotage.semaineDuPlan(5, DEPART)).toEqual({ premierJour: 11, dernierJour: 17 });
  });

  it('un plan fait un dimanche porte sur le lendemain et les six jours suivants', () => {
    // Dimanche = jour 10.
    expect(Pilotage.semaineDuPlan(10, DEPART)).toEqual({ premierJour: 11, dernierJour: 17 });
  });

  it('le préavis d’annulation se compte depuis le jour du plan', () => {
    // Plan le mardi 5, camion annulé du jeudi suivant (jour 14) : 9 jours de préavis.
    expect(Pilotage.preavisJours(5, 14)).toBe(9);
  });
});
