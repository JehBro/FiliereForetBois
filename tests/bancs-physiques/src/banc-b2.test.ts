/**
 * Banc B2 « bancs physiques » (lot T10) : croissance, mortalité, bois mort, chantiers,
 * transport et scierie, sans joueur (ARCHITECTURE §10, CADRAGE §7.1).
 *
 * Les repères et leurs bornes viennent du CADRAGE, chapitre 5 (métriques M03, M04, M05, M06),
 * de D-0218 B4 et de D-0240 (repères « environ » à ±25 %, 20 graines, médiane et 80 %
 * des parties, échec sauf journal des écarts). Un repère « à sourcer » est mesuré et
 * affiché, sans borne : il ne juge rien.
 * La façon de calculer chaque mesure est un [CONTRAT PROPOSÉ].
 */
import { describe, expect, it } from 'vitest';
import { BancB2 } from './branchement';
import type { ParametresBancB2, RepereB2, SemaineDeLivraison, ValeurMesuree } from './contrat';

const P: ParametresBancB2 = { graines: 20, partDesParties: 0.8 };

/** 20 parties à la même valeur. */
const toutes = (v: ValeurMesuree): ValeurMesuree[] => Array(20).fill(v);
/** Passe-t-il, pour 20 parties à la même valeur ? */
const passe = (id: string, v: number) => BancB2.juger(repere(id), toutes(v), P).passe;

function repere(id: string): RepereB2 {
  const trouve = BancB2.reperes().find((r) => r.id === id);
  if (!trouve) throw new Error(`repère ${id} absent de la liste`);
  return trouve;
}

describe('Liste des repères (CADRAGE §7.1 : M03-x, M04-1 à 4, M05-1 à 6, M06-1 à 6)', () => {
  it('chaque métrique du banc a au moins un repère', () => {
    const metriques = new Set(BancB2.reperes().map((r) => r.metrique));
    const attendues = [
      'M03-1', 'M03-2', 'M03-3', 'M03-4', 'M03-5', 'M03-6', 'M03-7', 'M03-8',
      'M04-1', 'M04-2', 'M04-3', 'M04-4',
      'M05-1', 'M05-2', 'M05-3', 'M05-4', 'M05-5', 'M05-6',
      'M06-1', 'M06-2', 'M06-3', 'M06-4', 'M06-5', 'M06-6',
      'D-0218 B4', 'D-0343',
    ];
    for (const m of attendues) expect(metriques, m).toContain(m);
  });

  it('les identifiants sont uniques et commencent par leur métrique', () => {
    const ids = BancB2.reperes().map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of BancB2.reperes()) expect(r.id.startsWith(r.metrique)).toBe(true);
  });

  it('croissance : volume à 30, 60 et 100 ans à ± 15 % des médianes IGN ; production à ± 20 % des tables [M03-1, M03-2]', () => {
    expect(repere('M03-1')).toMatchObject({ nature: 'ecart_relatif', borne: { max: 0.15 } });
    expect(repere('M03-2')).toMatchObject({ nature: 'ecart_relatif', borne: { max: 0.2 } });
  });

  it('irrégulier : dérive du capital sous 10 % sur 3 rotations ; transition sans saut, à 1 % [M03-7, M03-8]', () => {
    expect(repere('M03-7')).toMatchObject({ nature: 'derive', borne: { max: 0.1 } });
    expect(repere('M03-8')).toMatchObject({ nature: 'ecart_relatif', borne: { max: 0.01 } });
  });

  it('accroissement à l’hectare à ±25 % ; mortalité de 19 % de la production à ±25 % [M03-3, M03-4, D-0240 B1]', () => {
    expect(repere('M03-3')).toMatchObject({ nature: 'ecart_relatif', borne: { max: 0.25 } });
    expect(passe('M03-4', 0.15)).toBe(true);
    expect(passe('M03-4', 0.23)).toBe(true);
    expect(passe('M03-4', 0.13)).toBe(false);
    expect(passe('M03-4', 0.25)).toBe(false);
  });

  it('la mortalité M03-4 se juge sur la partie du bassin avec bots et coupes, pas sur une forêt sans coupe [D-0287 P4]', () => {
    expect(repere('M03-4').banc).toBe('bassin');
  });

  it('écart-type de l’effet année : 0,06 à 0,10 [M03-5, D-0240 B1]', () => {
    expect(repere('M03-5').borne?.min).toBeCloseTo(0.06, 9);
    expect(repere('M03-5').borne?.max).toBeCloseTo(0.1, 9);
  });

  it('bois mort : 7,2 à 12 m³/ha sans exploitation, 13,5 à 22,5 m³/ha en forêt gérée [M03-6, D-0240 B1]', () => {
    const bornes = BancB2.reperes()
      .filter((r) => r.metrique === 'M03-6')
      .map((r) => [r.borne?.min, r.borne?.max]);
    expect(bornes.length).toBe(2);
    expect(bornes.some(([a, b]) => Math.abs((a ?? 0) - 7.2) < 1e-9 && Math.abs((b ?? 0) - 12) < 1e-9)).toBe(true);
    expect(bornes.some(([a, b]) => Math.abs((a ?? 0) - 13.5) < 1e-9 && Math.abs((b ?? 0) - 22.5) < 1e-9)).toBe(true);
  });

  it('prix bord de route à ± 20 % des façonnés ONF [M04-1]', () => {
    expect(repere('M04-1')).toMatchObject({ nature: 'ecart_relatif', borne: { max: 0.2 } });
  });

  it('erreur d’estimation : écart-type de 3 à 5 % avec cubage, de 7,5 à 12,5 % sans [M04-2, D-0240 B1]', () => {
    const r = BancB2.reperes().filter((x) => x.metrique === 'M04-2');
    expect(r.length).toBe(2);
    expect(r.some((x) => Math.abs((x.borne?.min ?? 0) - 0.03) < 1e-9 && Math.abs((x.borne?.max ?? 0) - 0.05) < 1e-9)).toBe(true);
    expect(r.some((x) => Math.abs((x.borne?.min ?? 0) - 0.075) < 1e-9 && Math.abs((x.borne?.max ?? 0) - 0.125) < 1e-9)).toBe(true);
  });

  it('chantier mécanisé de 1 000 m³ : une à deux semaines, soit 7 à 14 jours [M04-3, D-0240 B7]', () => {
    expect(repere('M04-3')).toMatchObject({ nature: 'valeur', borne: { min: 7, max: 14 }, unite: 'jours' });
  });

  it('retard d’hiver : de 2 semaines à 3 mois, soit 14 à 90 jours (R04-10, D-0205) [M04-4]', () => {
    expect(repere('M04-4')).toMatchObject({ banc: 'saisonnier', borne: { min: 14, max: 90 } });
  });

  it('écart plan / livré : 10 à 30 % en volume, au plus 20 % en composition [M05-1, D-0159, D-0240 B3]', () => {
    const r = BancB2.reperes().filter((x) => x.metrique === 'M05-1');
    expect(r.some((x) => x.borne?.min === 0.1 && x.borne?.max === 0.3)).toBe(true);
    expect(r.some((x) => x.borne?.max === 0.2 && x.borne?.min === undefined)).toBe(true);
    for (const x of r) expect(x.banc).toBe('supply');
  });

  it('profil hebdomadaire : creux le lundi matin et le vendredi après-midi [M05-2]', () => {
    const r = BancB2.reperes().filter((x) => x.metrique === 'M05-2');
    expect(r.length).toBe(2);
    for (const x of r) expect(x.nature).toBe('presence');
  });

  it('coût du transport : 5 à 10 €/m³ sous 50 km, 10 à 20 entre 50 et 100 km, 20 à 40 au-delà [M05-3]', () => {
    const bornes = BancB2.reperes()
      .filter((x) => x.metrique === 'M05-3')
      .map((x) => x.borne)
      .sort((a, b) => (a?.min ?? 0) - (b?.min ?? 0));
    expect(bornes).toEqual([{ min: 5, max: 10 }, { min: 10, max: 20 }, { min: 20, max: 40 }]);
  });

  it('charge d’un camion : de 25 à 59 m³ ; moyenne de 22,5 à 37,5 m³ [M05-4, D-0240 B1]', () => {
    const r = BancB2.reperes().filter((x) => x.metrique === 'M05-4');
    expect(r.some((x) => x.borne?.min === 25 && x.borne?.max === 59)).toBe(true);
    expect(r.some((x) => x.borne?.min === 22.5 && x.borne?.max === 37.5)).toBe(true);
  });

  it('pertes d’un joueur absent : 2 % de la valeur nette par semaine au plus [M05-5, D-0240 B2]', () => {
    expect(repere('M05-5')).toMatchObject({ borne: { max: 0.02 } });
    expect(repere('M05-5').borne?.min).toBeUndefined();
  });

  it('dégradation : ordre rapide, moyenne, lente [M05-6]', () => {
    expect(repere('M05-6')).toMatchObject({ nature: 'ordre', banc: 'stocks' });
  });

  it('rendement matière par essence : sapin-épicéa 0,52-0,58, hêtre 0,50-0,56, pin maritime 0,42-0,48, chêne 0,41-0,45 [M06-1]', () => {
    const bornes = Object.fromEntries(
      BancB2.reperes()
        .filter((x) => x.metrique === 'M06-1')
        .map((x) => [x.id, x.borne]),
    );
    expect(Object.values(bornes)).toEqual(
      expect.arrayContaining([
        { min: 0.52, max: 0.58 },
        { min: 0.5, max: 0.56 },
        { min: 0.42, max: 0.48 },
        { min: 0.41, max: 0.45 },
      ]),
    );
    expect(Object.keys(bornes).length).toBe(4);
  });

  it('grande ligne résineuse : 1 400 à 1 800 m³/j de billons, 200 000 à 220 000 m³/an de sciages [M06-2]', () => {
    const bornes = BancB2.reperes()
      .filter((x) => x.metrique === 'M06-2')
      .map((x) => x.borne);
    expect(bornes).toEqual(expect.arrayContaining([{ min: 1400, max: 1800 }, { min: 200_000, max: 220_000 }]));
  });

  it('jours de sciage couverts par le parc : 5 à 9 jours [M06-3, D-0240 B1]', () => {
    expect(repere('M06-3')).toMatchObject({ borne: { min: 5, max: 9 } });
  });

  it('arrêts, gros bois, connexes : repères « à sourcer », sans borne [M06-4 à M06-6]', () => {
    for (const m of ['M06-4', 'M06-5', 'M06-6']) {
      for (const r of BancB2.reperes().filter((x) => x.metrique === m)) expect(r.borne, r.id).toBeUndefined();
    }
  });

  it('bois brûlé : perte de valeur de 1 à 15 % la première année, hors effet de marché [D-0218 B4]', () => {
    expect(repere('D-0218 B4')).toMatchObject({ borne: { min: 0.01, max: 0.15 } });
  });
});

describe('Mesures du banc [CONTRAT PROPOSÉ]', () => {
  it('écart relatif : 115 contre 100 donne 0,15 ; 85 aussi', () => {
    expect(BancB2.ecartRelatif(115, 100)).toBeCloseTo(0.15, 12);
    expect(BancB2.ecartRelatif(85, 100)).toBeCloseTo(0.15, 12);
  });

  it('dérive du capital : le plus grand écart au départ sur les rotations [M03-7]', () => {
    expect(BancB2.derive([200, 210, 190, 216])).toBeCloseTo(0.08, 12);
    expect(BancB2.derive([200, 200])).toBe(0);
  });

  it('écart plan / livré en volume : Σ |livré − plan| / Σ plan [M05-1]', () => {
    const s = (plan: number, livre: number): SemaineDeLivraison => ({ planM3: plan, livreM3: livre, planParSorte: { a: plan }, livreParSorte: { a: livre } });
    expect(BancB2.ecartPlanLivre([s(1000, 900), s(1000, 1200)]).volume).toBeCloseTo(0.15, 12);
  });

  it('écart de composition : moitié de la somme des écarts de parts, en moyenne sur les semaines [M05-1]', () => {
    const semaine: SemaineDeLivraison = {
      planM3: 1000,
      livreM3: 1000,
      planParSorte: { pin: 600, douglas: 400 },
      livreParSorte: { pin: 450, douglas: 550 },
    };
    const identique: SemaineDeLivraison = { ...semaine, livreParSorte: { pin: 600, douglas: 400 } };
    expect(BancB2.ecartPlanLivre([semaine]).composition).toBeCloseTo(0.15, 12);
    expect(BancB2.ecartPlanLivre([semaine, identique]).composition).toBeCloseTo(0.075, 12);
  });

  it('une sorte livrée sans avoir été prévue compte dans l’écart de composition', () => {
    const s: SemaineDeLivraison = { planM3: 100, livreM3: 100, planParSorte: { pin: 100 }, livreParSorte: { pin: 80, chene: 20 } };
    expect(BancB2.ecartPlanLivre([s]).composition).toBeCloseTo(0.2, 12);
  });

  it('coût au m³ par tranche : Σ coût / Σ volume, en euros ; 50 km tout juste est dans la deuxième tranche [M05-3]', () => {
    const c = BancB2.coutAuM3ParTranche([
      { distanceKm: 20, coutCentimes: 21_000, volumeM3: 30 },
      { distanceKm: 40, coutCentimes: 27_000, volumeM3: 30 },
      { distanceKm: 50, coutCentimes: 36_000, volumeM3: 30 },
      { distanceKm: 150, coutCentimes: 75_000, volumeM3: 30 },
    ]);
    expect(c.sous50).toBeCloseTo(8, 12);
    expect(c.de50a100).toBeCloseTo(12, 12);
    expect(c.auDela).toBeCloseTo(25, 12);
  });

  it('une tranche sans voyage n’a pas de coût', () => {
    expect(BancB2.coutAuM3ParTranche([{ distanceKm: 10, coutCentimes: 30_000, volumeM3: 30 }]).auDela).toBeNull();
  });

  it('profil : un lundi matin et un vendredi après-midi creux sont reconnus [M05-2]', () => {
    const arrivees = [];
    for (let jour = 1; jour <= 5; jour++) {
      for (let heure = 6; heure < 18; heure++) {
        const creux = (jour === 1 && heure < 12) || (jour === 5 && heure >= 12);
        arrivees.push({ jourSemaine: jour, heure, camions: creux ? 2 : 6 });
      }
    }
    expect(BancB2.creuxDuProfil(arrivees)).toEqual({ lundiMatin: true, vendrediApresMidi: true });
  });

  it('profil plat : ni creux le lundi matin, ni le vendredi après-midi', () => {
    const arrivees = [];
    for (let jour = 1; jour <= 5; jour++) for (let heure = 6; heure < 18; heure++) arrivees.push({ jourSemaine: jour, heure, camions: 5 });
    expect(BancB2.creuxDuProfil(arrivees)).toEqual({ lundiMatin: false, vendrediApresMidi: false });
  });

  it('dégradation : rapide avant moyenne avant lente [M05-6]', () => {
    expect(BancB2.ordreDeDegradation({ rapide: 20, moyenne: 45, lente: 90 })).toBe(true);
    expect(BancB2.ordreDeDegradation({ rapide: 45, moyenne: 20, lente: 90 })).toBe(false);
    expect(BancB2.ordreDeDegradation({ rapide: 20, moyenne: 20, lente: 90 })).toBe(false);
  });
});

describe('Jugement sur 20 parties et décision de version [D-0240 B5, B6]', () => {
  it('dans la borne, le repère passe ; bornes incluses', () => {
    expect(passe('M05-4', 25)).toBe(true);
    expect(passe('M05-4', 59)).toBe(true);
    expect(passe('M03-1', 0.15)).toBe(true);
  });

  it('hors de la borne, le repère échoue', () => {
    expect(passe('M05-4', 60)).toBe(false);
    expect(passe('M03-1', 0.16)).toBe(false);
  });

  it('16 parties sur 20 dans la borne, médiane dans la borne : le repère passe (80 %)', () => {
    const v = [...Array(16).fill(30), ...Array(4).fill(70)];
    expect(BancB2.juger(repere('M05-4'), v, P)).toMatchObject({ mediane: 30, partDansLaBorne: 0.8, passe: true });
  });

  it('15 parties sur 20 seulement : le repère échoue, même avec une médiane dans la borne', () => {
    const v = [...Array(15).fill(30), ...Array(5).fill(70)];
    expect(BancB2.juger(repere('M05-4'), v, P).passe).toBe(false);
  });

  it('un repère de présence passe si au moins 80 % des parties le montrent', () => {
    const lundi = BancB2.reperes().filter((x) => x.metrique === 'M05-2')[0];
    expect(BancB2.juger(lundi, [...Array(16).fill(true), ...Array(4).fill(false)], P).passe).toBe(true);
    expect(BancB2.juger(lundi, [...Array(15).fill(true), ...Array(5).fill(false)], P).passe).toBe(false);
  });

  it('un repère sans borne est affiché mais pas jugé', () => {
    const v = BancB2.juger(repere('M06-4'), toutes(12), P);
    expect(v.passe).toBeNull();
    expect(v.mediane).toBe(12);
  });

  it('une mesure absente compte hors de la borne', () => {
    expect(BancB2.juger(repere('M04-3'), toutes(null), P).passe).toBe(false);
  });

  it('un repère en échec bloque la version ; les repères non jugés ne bloquent pas', () => {
    const verdicts = [
      { repere: 'M03-1', mediane: 0.1, partDansLaBorne: 1, passe: true },
      { repere: 'M06-4', mediane: 12, partDansLaBorne: null, passe: null },
      { repere: 'M05-4', mediane: 70, partDansLaBorne: 0, passe: false },
    ];
    expect(BancB2.decisionDeVersion(verdicts, [])).toEqual({ bloquee: true, enEchec: ['M05-4'], inscrits: [] });
    expect(BancB2.decisionDeVersion(verdicts.slice(0, 2), [])).toEqual({ bloquee: false, enEchec: [], inscrits: [] });
  });

  it('un échec inscrit au journal des écarts, avec sa raison, ne bloque plus (D-0177)', () => {
    const verdicts = [{ repere: 'M05-4', mediane: 70, partDansLaBorne: 0, passe: false }];
    expect(BancB2.decisionDeVersion(verdicts, [{ repere: 'M05-4', raison: 'grumiers plus lourds dans ce bassin' }])).toEqual({
      bloquee: false,
      enEchec: ['M05-4'],
      inscrits: ['M05-4'],
    });
  });

  it('une inscription sans raison ne compte pas', () => {
    const verdicts = [{ repere: 'M05-4', mediane: 70, partDansLaBorne: 0, passe: false }];
    expect(BancB2.decisionDeVersion(verdicts, [{ repere: 'M05-4', raison: '' }]).bloquee).toBe(true);
  });
});

describe('Banc à deux clients : mémoire de relation du transporteur [M05-7, D-0222]', () => {
  it('la capacité du client qui annule vaut celle du fidèle × 1 / (1 + annulations retenues × 0,25), à 5 % près [D-0240 B4]', () => {
    const { fidele, annuleur, annulationsRetenues } = BancB2.deuxClients(12, 1);
    for (let i = 0; i < 12; i++) {
      const attendu = fidele[i] / (1 + annulationsRetenues[i] * 0.25);
      expect(Math.abs(annuleur[i] - attendu)).toBeLessThanOrEqual(0.05 * attendu);
    }
    expect(annuleur[11]).toBeLessThan(fidele[11]);
  });

  it('un client qui annule garde une capacité : il n’est jamais refusé d’office', () => {
    const { annuleur } = BancB2.deuxClients(12, 1);
    for (const c of annuleur) expect(c).toBeGreaterThan(0);
  });

  it('sans annulation, les deux clients obtiennent la même capacité', () => {
    const { fidele, annuleur } = BancB2.deuxClients(12, 0);
    expect(annuleur).toEqual(fidele);
  });
});

describe('Banc complet, sans joueur, avec les paramètres de la version', () => {
  it('chaque repère reçoit une mesure', () => {
    const r = BancB2.lancer(1);
    for (const x of BancB2.reperes()) expect(Object.keys(r.mesures), x.id).toContain(x.id);
  });

  it('même graine, même résultat (D-0136)', () => {
    expect(BancB2.lancer(7)).toEqual(BancB2.lancer(7));
  });

  it('le budget de calcul est mesuré : évaluations par jour de jeu, un nombre positif (O4)', () => {
    expect(BancB2.lancer(1).evaluationsParJour).toBeGreaterThan(0);
  });

  it('sur 20 graines, tous les repères bornés passent : la version n’est pas bloquée [D-0240 B6]', () => {
    const parties = Array.from({ length: P.graines }, (_, g) => BancB2.lancer(g + 1));
    const verdicts = BancB2.reperes().map((x) => BancB2.juger(x, parties.map((r) => r.mesures[x.id] ?? null), P));
    expect(BancB2.decisionDeVersion(verdicts, [])).toEqual({ bloquee: false, enEchec: [], inscrits: [] });
  });
});

describe('Repère de lots vendus [D-0343 P4, précision, D-0356 P1]', () => {
  it('84 % des lots vendus à la séance (S-0174), à ±25 % : tenu entre 63 % et 100 %', () => {
    expect(repere('D-0343 lots vendus')).toMatchObject({ reference: 0.84 });
    expect(passe('D-0343 lots vendus', 0.84)).toBe(true);
    expect(passe('D-0343 lots vendus', 0.64)).toBe(true);
    expect(passe('D-0343 lots vendus', 1)).toBe(true);
    expect(passe('D-0343 lots vendus', 0.62)).toBe(false);
  });

  it('la part vendue sur la vie du lot est affichée, sans borne [D-0356 P1]', () => {
    expect(repere('D-0343 lots vendus sur leur vie').borne).toBeUndefined();
  });
});
