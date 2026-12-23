// La forêt d'un bassin entier avance dans l'ordonnanceur (première pièce du lot T9).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { volumeSurPied } from '../../../noyau/src/foret/croissance';
import { creerCroissance, foretDeDepart, type EtatDeLaForet, type UniteForestiere } from '../../../noyau/src/foret/module-croissance';
import { versM3ParHa } from '../../../noyau/src/foret/grandeurs';
import { avancer, empreinte, etatInitial, type EtatPartie, type ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { PARAMETRES_DU_JEU as P } from '../../../tests/commun/parametres-du-jeu';
import type { CourbeParAge } from '../../../noyau/src/foret/croissance';
import { etatsDeDepart, genererBassin, paquetDuBassin } from './generateur';
import { reglagesDeLaRegion } from './region';

const REGION = 'nouvelle_aquitaine';
const UN_AN = 365;
const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../donnees/${nom}`, import.meta.url), 'utf8'));
const foret = (etat: EtatPartie) => etat.modules.croissance as EtatDeLaForet;

let module: ModuleDuNoyau;
const partie = (graine: number) => etatInitial([module], graine, 0);
const jusquA = (etat: EtatPartie, jour: number) => avancer([module], etat, [], jour, P).etat;

// Moyenne à l'hectare, en m³/ha.
function parHa(etat: EtatPartie, grandeur: (u: UniteForestiere) => number): number {
  const { unites } = foret(etat);
  const surface = unites.reduce((s, u) => s + u.surfaceM2, 0);
  return versM3ParHa(unites.reduce((s, u) => s + grandeur(u) * u.surfaceM2, 0) / surface);
}

beforeAll(() => {
  const techniques = { pasM: 36, pasCadastreM: 9, mailleReliefM: 3000 };
  const { generateur } = reglagesDeLaRegion(P, lire('types-ign.json'), lire('cadastre-massifs-ign.json'), REGION, techniques, 10_000);
  const bassin = genererBassin(generateur, 1);
  const etats = etatsDeDepart(bassin, lire('etats-ign.json'), P.valeurs.courbe_sur_pied as Record<string, CourbeParAge>, REGION);
  const depart = foretDeDepart(paquetDuBassin(bassin, etats), REGION, P);
  module = creerCroissance(() => depart);
}, 60_000);

describe('la forêt d\'un bassin pousse', () => {
  it('production de la première année à ±25 % du repère national de 5,26 m³/ha (M03-3, D-0240, S-0164)', () => {
    const GRAINES = [1, 2, 3, 4, 5, 6, 7, 8]; // l'effet année d'une seule graine peut s'écarter du repère
    const productions = GRAINES.map((graine) => {
      const depart = partie(graine);
      const fin = jusquA(depart, UN_AN);
      return parHa(fin, (u) => volumeSurPied(u.peuplement) + u.mortaliteDeLAnnee) - parHa(depart, (u) => volumeSurPied(u.peuplement));
    });
    const moyenne = productions.reduce((s, x) => s + x, 0) / productions.length;
    expect(Math.abs(moyenne / 5.26 - 1)).toBeLessThan(0.25);
  });

  it('le 1er janvier, l\'année finie est soldée : les morts rejoignent le bois mort', () => {
    const veille = jusquA(partie(42), UN_AN);
    const lendemain = jusquA(veille, UN_AN + 1);
    expect(parHa(veille, (u) => u.mortaliteDeLAnnee)).toBeGreaterThan(0);
    expect(foret(veille).unites[0].boisMort).toEqual(foret(partie(42)).unites[0].boisMort);
    expect(foret(lendemain).unites[0].boisMort).not.toEqual(foret(veille).unites[0].boisMort);
  });

  it('même graine, même forêt ; autre graine, autre forêt (D-0136)', () => {
    const de42 = empreinte(jusquA(partie(42), 2 * UN_AN));
    expect(empreinte(jusquA(partie(42), 2 * UN_AN))).toBe(de42);
    expect(empreinte(jusquA(partie(43), 2 * UN_AN))).not.toBe(de42);
  });

  it('un rattrapage coupé en route, relu depuis du JSON, donne la même forêt (D-0119, D-0138)', () => {
    const mi = JSON.parse(JSON.stringify(jusquA(partie(42), 200))) as EtatPartie;
    expect(empreinte(jusquA(mi, 400))).toBe(empreinte(jusquA(partie(42), 400)));
  });

  it('dix ans après, aucun volume négatif ni à virgule', () => {
    for (const u of foret(jusquA(partie(42), 10 * UN_AN)).unites) {
      for (const v of [...u.peuplement.volumeParClasse, u.boisMort.surPied, u.boisMort.auSol]) {
        expect(Number.isSafeInteger(v) && v >= 0).toBe(true);
      }
    }
  });
});
