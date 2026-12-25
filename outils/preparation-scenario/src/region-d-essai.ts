// Ce que partagent les essais des régions, répartis en plusieurs fichiers pour tourner en
// même temps : chaque bassin demande des dizaines de secondes. Rien d'ici n'entre dans le jeu.

import { readFileSync } from 'node:fs';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { defautsB5, genererBassin } from './generateur';
import { reglagesDeLaRegion, type CadastreIgn, type ReglagesTechniques, type TypesIgn } from './region';

const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../donnees/${nom}`, import.meta.url), 'utf8'));

export const TYPES_IGN = lire('types-ign.json') as TypesIgn;
export const CADASTRE_IGN = lire('cadastre-massifs-ign.json') as CadastreIgn;
const SURFACE_D_ESSAI_HA = 20_000; // assez pour que chaque relief ait de la forêt, même en Centre-Val de Loire

export const TECHNIQUES: ReglagesTechniques = {
  pasM: 36,
  pasCadastreM: 9,
  mailleReliefM: 9000,
};

export const petiteRegion = (region: string) => reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, region, TECHNIQUES, SURFACE_D_ESSAI_HA);

// Les défauts d'un petit bassin au banc B5. Le cadastre est à part : ses déciles demandent la
// correction du tirage (genererBassinCale).
export function defautsDUnPetitBassin(region: string): string[] {
  const r = petiteRegion(region);
  const defautsAvec = (graine: number) =>
    defautsB5(genererBassin(r.generateur, graine), r.reperes, r.tolerances, r.generateur.decilesCadastreHa).filter((d) => d !== 'parcelles_cadastrales_deciles');
  // Un bassin refusé laisse la place à la graine suivante (D-0197 C9) : en Centre-Val de
  // Loire, un petit bassin peut ne pas avoir de forêt en colline.
  const premier = defautsAvec(1);
  return premier.length === 0 ? premier : defautsAvec(2);
}
