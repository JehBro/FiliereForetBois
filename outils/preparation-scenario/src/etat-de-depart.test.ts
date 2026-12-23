// Les états tirés doivent retomber sur les distributions IGN de leur type (D-0188).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regionsJouables } from '../../../noyau/src/preparation/calage';
import type { CourbeParAge } from '../../../noyau/src/foret/croissance';
import { defauts, type EtatDeDepart } from '../../../noyau/src/bassin/format';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { tirerEtatDeDepart, type EtatsIgn } from './etat-de-depart';
import { ESSAI } from './essai';
import { etatsDeDepart, genererBassin, paquetDuBassin } from './generateur';
import { Tireur } from './tirage';

const ETATS = JSON.parse(readFileSync(new URL('../donnees/etats-ign.json', import.meta.url), 'utf8')) as EtatsIgn;
const COURBES = PARAMETRES_DU_JEU.valeurs.courbe_sur_pied as Record<string, CourbeParAge>;
const REGIONS = regionsJouables(PARAMETRES_DU_JEU);
// Écart mesuré et non corrigé : ce type n'a que 226 placettes dans la région, ses diamètres
// viennent donc en partie des lois de toute la France, et le tirage donne trop de petits bois.
const ECARTS_CONNUS: Record<string, number> = { 'centre_val_de_loire 3i': 0.1 };
const TYPES = ['1', '2', '3', '4', '5', '6', '7'];

const tirer = (region: string, type: string, nombre: number, graine = 1): EtatDeDepart[] => {
  const tireur = new Tireur(graine);
  return Array.from({ length: nombre }, () => tirerEtatDeDepart(ETATS, COURBES, region, type, 'plaine', tireur));
};
const rang = (valeurs: number[], q: number) => [...valeurs].sort((a, b) => a - b)[Math.floor(q * valeurs.length)];
const volumeM3Ha = (e: EtatDeDepart) => e.volumeParClasse.reduce((s, v) => s + v, 0) / 10_000;

describe('état de départ tiré des lois IGN', () => {
  it.each(REGIONS)('%s : les sept types se tirent, en entiers, avec des parts d’essence qui font 1', (region) => {
    for (const type of TYPES) {
      for (const e of tirer(region, type, 300)) {
        expect(e.essences.reduce((s, x) => s + x.dixMilliemes, 0)).toBe(10_000);
        expect([...e.volumeParClasse, e.indiceDeHauteurMilliemes].every(Number.isSafeInteger)).toBe(true);
        expect(e.volumeParClasse.every((v) => v >= 0)).toBe(true);
        expect(volumeM3Ha(e)).toBeGreaterThan(0);
        expect(e.ageJours === null).toBe(e.traitement === 'irregulier');
      }
    }
  });

  it('les âges tirés redonnent les déciles IGN de la région', () => {
    const ages = tirer('grand_est', '2', 4000).map((e) => e.ageJours! / 365);
    const reels = ETATS.regions.grand_est.lois['2r'].ageAns!.points; // 2,5 %, neuf déciles, 97,5 %
    [1, 3, 5, 7, 9].forEach((decile) => expect(Math.abs(rang(ages, decile / 10) / reels[decile] - 1)).toBeLessThan(0.08));
  });

  // Le taillis et la peupleraie, mesurés sur peu de placettes, sont laissés de côté.
  it.each(REGIONS)('%s : volumes moyens et gros bois des types courants proches de l’inventaire', (region) => {
    for (const type of ['1', '2', '3', '4', '5']) {
      for (const [loi, irregulier] of [[`${type}r`, false], [`${type}i`, true]] as [string, boolean][]) {
        if (ETATS.regions[region].lois[loi] === undefined) continue;
        // Assez de tirages pour que l'écart mesuré vienne de la loi et non du hasard, même
        // quand la futaie irrégulière ne fait qu'un dixième du type 5.
        const etats = tirer(region, type, type === '5' ? 40_000 : 6000).filter((e) => (e.ageJours === null) === irregulier);
        const tolerance = ECARTS_CONNUS[`${region} ${loi}`] ?? 0.06;
        const { volumeMoyenM3Ha, partDuVolumeParClasse } = ETATS.regions[region].lois[loi].controle;
        const total = etats.reduce((s, e) => s + volumeM3Ha(e), 0);
        expect(Math.abs(total / etats.length / volumeMoyenM3Ha - 1), `${loi} volume`).toBeLessThan(0.12);
        partDuVolumeParClasse.forEach((part, k) => {
          expect(Math.abs(etats.reduce((s, e) => s + e.volumeParClasse[k] / 10_000, 0) / total - part), `${loi} classe ${k}`).toBeLessThan(tolerance);
        });
      }
    }
  });

  it('un type garde sa définition : une chênaie a au moins 75 % de chênes (D-0003)', () => {
    for (const e of tirer('centre_val_de_loire', '1', 500)) {
      expect(e.essences.filter((x) => x.essence.startsWith('chene_')).reduce((s, x) => s + x.dixMilliemes, 0)).toBeGreaterThanOrEqual(7499);
    }
  });

  it('à âge égal, une station fertile porte plus de bois (D-0176)', () => {
    const agees = tirer('occitanie', '5', 6000).filter((e) => e.ageJours !== null && e.ageJours > 50 * 365 && e.ageJours < 70 * 365);
    const volumes = (garde: (i: number) => boolean) => agees.filter((e) => garde(e.indiceDeHauteurMilliemes)).map(volumeM3Ha);
    expect(rang(volumes((i) => i > 1150), 0.5)).toBeGreaterThan(1.5 * rang(volumes((i) => i < 850), 0.5));
  });

  it('le paquet porte l’état de chaque unité, et la même graine redonne les mêmes états (D-0136)', () => {
    const bassin = genererBassin(ESSAI, 7);
    const etats = etatsDeDepart(bassin, ETATS, COURBES, 'grand_est');
    expect(etats).toHaveLength(bassin.foncier.unites.length);
    expect(etatsDeDepart(bassin, ETATS, COURBES, 'grand_est')).toEqual(etats);
    const paquet = paquetDuBassin(bassin, etats);
    expect(defauts(paquet)).toEqual([]);
    paquet.unites[0].depart!.essences[0].dixMilliemes += 1;
    expect(defauts(paquet)).toEqual(['unites : état de départ illisible ou à virgule']);
  });
});
