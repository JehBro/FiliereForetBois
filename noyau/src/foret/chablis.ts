// Les arbres abattus ou tués d'un coup par une tempête, les scolytes ou le feu : ils quittent le
// peuplement et attendent sur place d'être vendus (D-0230, D-0231, D-0232).

import type { EtatDeDepart } from '../bassin/format';
import { volumeSurPied } from './croissance';
import type { ClassesGagnees } from './gain-de-qualite';
import type { VolumeParHa } from './grandeurs';
import type { UniteForestiere } from './module-croissance';

export type CauseDeChablis = 'tempete' | 'scolytes' | 'feu';

export interface Chablis {
  cause: CauseDeChablis;
  // Jour où les arbres sont tombés ou morts : leur bois se dégrade depuis (D-0206).
  depuis: number;
  volumeParClasse: VolumeParHa[];
  essences: EtatDeDepart['essences'];
  // La qualité que les éclaircies lui avaient donnée sur pied.
  classesGagnees?: ClassesGagnees;
  // Des scolytes se sont mis dans les pins au sol (D-0231 S1).
  pinsAttaques?: true;
}

export const estUnPin = (essence: string): boolean => essence.startsWith('pin_') || essence === 'autres_pins';

// D-0231 S6 : un bois attaqué se dégrade plus vite.
export const estAttaque = ({ cause, pinsAttaques }: Chablis, essence: string): boolean => cause === 'scolytes' || (pinsAttaques === true && estUnPin(essence));

const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

// Parts entières qui font toujours le même total.
export function enDixMilliemes(poids: { essence: string; poids: number }[]): EtatDeDepart['essences'] {
  const total = poids.reduce((s, x) => s + x.poids, 0);
  let cumul = 0;
  let donne = 0;
  return poids.map(({ essence, poids: x }) => {
    cumul += x;
    const jusquIci = Math.round((cumul / total) * TOUT_LE_VOLUME);
    const dixMilliemes = jusquIci - donne;
    donne = jusquIci;
    return { essence, dixMilliemes };
  }).filter((e) => e.dixMilliemes > 0);
}

// Tout est tombé : la forêt est à refaire.
export const aRefaire = ({ peuplement }: UniteForestiere): boolean => peuplement.traitement !== 'irregulier' && volumeSurPied(peuplement) === 0;

// `parts` : part de chaque essence abattue, la même dans toutes les classes (D-0188).
export function abattre(unite: UniteForestiere, parts: Record<string, number>, cause: CauseDeChablis, jour: number, repriseLe?: number): UniteForestiere {
  const { peuplement, essences } = unite;
  const partDe = (essence: string) => Math.min(1, parts[essence] ?? 0);
  const tombees = essences.map(({ essence, dixMilliemes }) => ({ essence, poids: dixMilliemes * partDe(essence) }));
  const debout = essences.map(({ essence, dixMilliemes }) => ({ essence, poids: dixMilliemes * (1 - partDe(essence)) }));
  const partTotale = tombees.reduce((s, x) => s + x.poids, 0) / TOUT_LE_VOLUME;
  // Une futaie irrégulière garde ses plus petites tiges, sous la hauteur des arbres qui tombent :
  // sans elles, elle ne repousserait jamais.
  const epargnee = peuplement.traitement === 'irregulier' ? 0 : -1;
  const auSol = peuplement.volumeParClasse.map((v, classe) => (classe === epargnee ? 0 : Math.round(v * partTotale)));
  if (auSol.every((v) => v === 0)) return unite;
  const volumeParClasse = peuplement.volumeParClasse.map((v, classe) => v - auSol[classe]);
  const chablis: Chablis[] = [...(unite.chablis ?? []), { cause, depuis: jour, volumeParClasse: auSol, essences: enDixMilliemes(tombees), ...(unite.classesGagnees === undefined ? {} : { classesGagnees: unite.classesGagnees }) }];
  const toutEstTombe = volumeSurPied({ volumeParClasse }) === 0;
  if (peuplement.traitement !== 'irregulier' && toutEstTombe) {
    // Le peuplement suivant repart de l'âge zéro, avec les mêmes essences.
    const { volumeDeDepart: _tombe, ...reste } = peuplement;
    const { classesGagnees: _gagnees, ...repart } = unite;
    return { ...repart, ...(repriseLe === undefined ? {} : { repriseLe }), chablis, peuplement: { ...reste, ageJours: 0, productionTotale: 0, volumeParClasse } };
  }
  return { ...unite, chablis, peuplement: { ...peuplement, volumeParClasse }, essences: partTotale === 1 ? essences : enDixMilliemes(debout) };
}

// Une vente emporte `part` de ce qui est vendable ; 1 vide la place.
export function sortirLesChablis({ chablis: tous, ...unite }: UniteForestiere, part: number): UniteForestiere {
  const restants = (tous ?? []).flatMap((c): Chablis[] => {
    if (!seVend(c)) return [c];
    return part >= 1 ? [] : [{ ...c, volumeParClasse: c.volumeParClasse.map((v) => v - Math.round(v * part)) }];
  });
  return restants.length === 0 ? unite : { ...unite, chablis: restants };
}

// D-0291 P6 : le marché du bois brûlé vient après janvier ; d'ici là, il reste en forêt.
export const seVend = ({ cause }: Chablis): boolean => cause !== 'feu';

export const chablisAVendre = ({ chablis }: Pick<UniteForestiere, 'chablis'>): Chablis[] => (chablis ?? []).filter(seVend);

// Chaque 1er janvier, le bois devenu inutilisable rejoint le bois mort au sol (D-0227 F2, D-0331 P2).
export function perdreLesVieuxChablis({ chablis: tous, ...unite }: UniteForestiere, estPerdu: (chablis: Chablis) => boolean): { unite: UniteForestiere; perdu: VolumeParHa } {
  if (tous === undefined) return { unite, perdu: 0 };
  const restants = tous.filter((c) => seVend(c) && !estPerdu(c));
  const perdu = tous.filter((c) => !restants.includes(c)).reduce((s, c) => s + volumeSurPied(c), 0);
  return { unite: restants.length === 0 ? unite : { ...unite, chablis: restants }, perdu };
}
