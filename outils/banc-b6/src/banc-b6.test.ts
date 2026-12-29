// Tests du développeur : le banc B6 (D-0294), sur un petit bassin et deux ans.

import { beforeAll, describe, expect, it } from 'vitest';
import { famillesDeReleves } from '../../../noyau/src/bancs/banc-b6';
import type { BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from '../../preparation-scenario/src/bassin-d-essai';
import { lireLeCatalogue, parametresNumeriques } from './catalogue';
import { JOUEURS } from './joueurs';
import { jouer } from './partie-de-banc';
import { effetsDesParametres, rapport } from './rapport';
import { parametresDeLaPartie, partiesALancer, reperesDe, valeursDuParametre, type PartieJouee } from './serie';

const P = parametresComplets(PARAMETRES_DU_JEU);
let bassin: BassinDeLaPartie;
beforeAll(() => {
  bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000);
}, 60_000);

describe('une partie de banc', () => {
  it('relève les douze familles chaque mois, et se rejoue à l\'identique (D-0294 P2)', () => {
    const essai = { graine: 3, annees: 1, parametres: P, joueur: null };
    const premiere = jouer(bassin, essai);
    expect(premiere.releves).toHaveLength(13);
    for (const { familles } of premiere.releves) {
      expect(Object.keys(familles).sort()).toEqual([...famillesDeReleves()].sort());
      for (const valeurs of Object.values(familles)) for (const v of Object.values(valeurs)) expect(Number.isFinite(v)).toBe(true);
    }
    expect(premiere.alertes).toEqual([]);
    expect(jouer(bassin, essai).releves).toEqual(premiere.releves);
  }, 60_000);

  it.each(Object.entries(JOUEURS))('le joueur « %s » ne casse pas la partie et ne crée pas d\'argent', (_, joueur) => {
    const { releves, alertes } = jouer(bassin, { graine: 1, annees: 2, parametres: P, joueur });
    expect(alertes).toEqual([]);
    expect(Number.isSafeInteger(releves[24].valeurNetteDuJoueur)).toBe(true);
    expect(Object.values(reperesDe(releves)).every(Number.isFinite)).toBe(true);
  }, 60_000);
});

describe('la série', () => {
  it('un paramètre varie seul, de −50 % et +50 % ou à ses bornes ; un entier reste entier', () => {
    expect(valeursDuParametre({ nom: 'taux', valeur: 0.2, bornes: null })).toEqual([0.1, expect.closeTo(0.3)]);
    expect(valeursDuParametre({ nom: 'jours', valeur: 7, bornes: null })).toEqual([4, 11]);
    expect(valeursDuParametre({ nom: 'taux', valeur: 0.2, bornes: { min: 0.15, max: 0.2 } })).toEqual([0.15]);
    expect(valeursDuParametre({ nom: 'prix', valeur: null, bornes: null })).toEqual([0.5, 1.5]);
    const table = { version: 'v', valeurs: { prix: { chene: 100, hetre: 40 } } };
    expect(parametresDeLaPartie(table, { id: '', graine: 1, profil: null, variante: { nom: 'prix', valeur: 1.5 } }).valeurs.prix).toEqual({ chene: 150, hetre: 60 });
    const parties = partiesALancer([1, 2], [{ nom: 'taux', valeur: 0.2, bornes: null }], ['prudent']);
    expect(parties).toHaveLength(2 + 2 + 4);
    expect(new Set(parties.map((p) => p.id)).size).toBe(8);
  });

  it('le catalogue dit lesquels régler ; ceux que la partie ne lit pas sont mis à part', () => {
    // marge_cible n'est plus un réglage (D-0320 P3).
    const aRegler = 'à régler au banc B6';
    const csv = ['nom;fiabilite;verification;loi;min;max', `marge_cible;sans source;${aRegler};"fixe ; ou non";0.1;0.1`, `part_sur_mesure_production;sans source;${aRegler};;0.04;0.04`, `ecart_espoir;sans source;${aRegler};;0.05;0.2`, 'taux_refus;sourcée;calée sur des données;;0.1;0.1', `prix_reference_sur_pied;sans source;${aRegler};;;`, `delai_expertise_jours;sans source;${aRegler};;15;15`].join('\n');
    const lus = new Set(['marge_cible', 'part_sur_mesure_production', 'ecart_espoir', 'taux_refus', 'prix_reference_sur_pied']);
    expect(parametresNumeriques(lireLeCatalogue(csv), P, lus)).toEqual({
      essayes: [{ nom: 'part_sur_mesure_production', valeur: 0.04, bornes: null }, { nom: 'ecart_espoir', valeur: 0.1, bornes: { min: 0.05, max: 0.2 } }, { nom: 'prix_reference_sur_pied', valeur: null, bornes: null }],
      jamaisLus: ['delai_expertise_jours'],
      nonScalaires: [],
    });
  });
});

describe('le rapport', () => {
  const jouee = (graine: number, recolte: number, variante: PartieJouee['variante'] = null, echec: string | null = null): PartieJouee =>
    ({ id: `${variante?.nom}${variante?.valeur}:${graine}`, graine, variante, profil: null, reperes: { recolte }, alertes: [], valeurNetteDuJoueur: 0, echec });
  const parties = [
    jouee(1, 100), jouee(2, 110),
    jouee(1, 50, { nom: 'fort', valeur: 1 }), jouee(2, 55, { nom: 'fort', valeur: 1 }), jouee(1, 120, { nom: 'fort', valeur: 3 }), jouee(2, 132, { nom: 'fort', valeur: 3 }),
    jouee(1, 101, { nom: 'faible', valeur: 1 }), jouee(2, 111, { nom: 'faible', valeur: 1 }),
    jouee(1, 0, { nom: 'casse', valeur: 1 }, 'valeur impossible'),
  ];

  it('classe par effet, face au témoin de même graine, et signale ce que le hasard explique', () => {
    expect(effetsDesParametres(parties, 0.25)).toMatchObject([
      { nom: 'fort', valeur: 1, effet: -0.5, repere: 'recolte', alerte: true },
      { nom: 'faible', alerte: false },
    ]);
  });

  it('un repère nul chez le témoin ne fausse pas le classement', () => {
    const avec = parties.map((p) => ({ ...p, reperes: { ...p.reperes, perdu: p.variante === null ? 0 : 1 } }));
    expect(effetsDesParametres(avec, 0.25)).toEqual(effetsDesParametres(parties, 0.25));
  });

  it('dit aussi les parties impossibles', () => {
    const texte = rapport({ region: 'grand_est', surfaceHa: 10, annees: 1, graines: [1, 2], version: 'v', jamaisLus: [], nonScalaires: [], seuils: { toleranceB2: 0.25, fourchetteDesPrixHa: [720, 14_400], fermeturesDeScieries: [0.03, 0.05], capaciteDeSciage: [1, 1.2], caParM3Scie: { semi_industrielle: 1, petite_moyenne: 2, tres_petite: 3 } } }, parties.map((p) => ({ ...p, prixDesForetsVenduesHa: [9_700, 20_000], fermetures: { parAn: 0.5, parc: 5 }, scieries: { capaciteM3: 150, productionRapporteeM3: 100, chiffreDAffairesParM3: { petite_ruban: 7 }, importesM3: 0, exportesM3: 0, partVenueDeLExterieur: 0.1, recolteM3: 200, boisDIndustrieM3: 100 } })));
    expect(texte).toContain('valeur impossible');
    expect(texte).toContain('**Alerte** : 50 %');
    expect(texte).toContain('**Alerte** : 10 % des 5 scieries ferment par an');
    expect(texte).toContain('**Alerte** : les scieries peuvent scier 150 m³ de sciages par an, 1,5 fois');
    expect(texte).toContain('venu de l\'extérieur : 10 %');
    expect(texte).toContain('dans la récolte : 50 %, contre 30 %');
    expect(texte).toContain('| petite | 7 | 3 |');
    expect(texte.indexOf('`fort`')).toBeLessThan(texte.indexOf('`faible`'));
  });
});
