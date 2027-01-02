// Ce que deviennent les peuplements quand deux forêts se réunissent ou qu'une forêt se découpe.
//
// D-0361 P5 : les volumes s'additionnent, les essences comptent pour leur part du volume. D-0384 P1 :
// l'âge est la moyenne des deux, selon la surface. Ce que le registre ne nomme pas (fertilité, bois
// mort, production passée) se mélange aussi selon la surface : rien ne se crée ni ne se perd.

import { reunirEssencesEtVolumes, type BoisAReunir } from '../marche/forets';
import { enDixMilliemes, type Chablis } from './chablis';
import { volumeSurPied } from './croissance';
import { gainsReunis } from './gain-de-qualite';
import { versM3ParHa } from './grandeurs';
import type { UniteForestiere } from './module-croissance';

const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

// La moyenne de deux valeurs à l'hectare, chacune comptant pour sa surface.
export const creerMelange = (surfaceA: number, surfaceB: number) => (a: number, b: number): number => (a * surfaceA + b * surfaceB) / (surfaceA + surfaceB);

// Le même bois au sol, étalé sur une forêt plus grande.
export function etaler(chablis: Chablis[] | undefined, part: number): Chablis[] {
  return (chablis ?? []).map((c) => ({ ...c, volumeParClasse: c.volumeParClasse.map((v) => Math.round(v * part)) })).filter((c) => volumeSurPied(c) > 0);
}

// D-0353 P5 : même type. Le traitement aussi doit être le même, car les lois de croissance en dépendent.
export const peuventSeReunir = (a: UniteForestiere, b: UniteForestiere): boolean =>
  a.type === b.type && a.peuplement.traitement === b.peuplement.traitement && a.conversion === b.conversion;

function essencesReunies(a: UniteForestiere, b: UniteForestiere): UniteForestiere['essences'] {
  // Sans bois sur pied, chaque essence compte pour la surface qu'elle occupera.
  const coupees = volumeSurPied(a.peuplement) + volumeSurPied(b.peuplement) === 0;
  const bois = ({ surfaceM2, essences, peuplement }: UniteForestiere): BoisAReunir => ({
    surfaceHa: surfaceM2 / M2_PAR_HA,
    volumeM3Ha: coupees ? 1 : versM3ParHa(volumeSurPied(peuplement)),
    essences: Object.fromEntries(essences.map((e) => [e.essence, e.dixMilliemes / TOUT_LE_VOLUME])),
  });
  const { essences } = reunirEssencesEtVolumes(bois(a), bois(b));
  return enDixMilliemes(Object.entries(essences).map(([essence, poids]) => ({ essence, poids })));
}

function peuplementReuni(a: UniteForestiere['peuplement'], b: UniteForestiere['peuplement'], melanger: (a: number, b: number) => number): UniteForestiere['peuplement'] {
  const volumeParClasse = a.volumeParClasse.map((v, classe) => Math.round(melanger(v, b.volumeParClasse[classe])));
  const fertilite = melanger(a.fertilite, b.fertilite);
  if (a.traitement === 'irregulier' || b.traitement === 'irregulier') return { ...a, volumeParClasse, fertilite };
  const volumeDeDepart = Math.round(melanger(a.volumeDeDepart ?? 0, b.volumeDeDepart ?? 0));
  const { volumeDeDepart: _, ...reste } = a;
  return {
    ...reste,
    volumeParClasse,
    fertilite,
    ageJours: Math.round(melanger(a.ageJours, b.ageJours)),
    productionTotale: Math.round(melanger(a.productionTotale, b.productionTotale)),
    ...(volumeDeDepart === 0 ? {} : { volumeDeDepart }),
  };
}

// La qualité suit le bois, pas la surface.
function melangerLeBois(a: UniteForestiere, b: UniteForestiere): (a: number, b: number) => number {
  const [boisA, boisB] = [a, b].map(({ surfaceM2, peuplement }) => surfaceM2 * volumeSurPied(peuplement));
  return boisA + boisB === 0 ? creerMelange(a.surfaceM2, b.surfaceM2) : creerMelange(boisA, boisB);
}

// `b` rejoint `a`.
export function reunirLesPeuplements(a: UniteForestiere, b: UniteForestiere, jour: number): UniteForestiere {
  const surfaceM2 = a.surfaceM2 + b.surfaceM2;
  const melanger = creerMelange(a.surfaceM2, b.surfaceM2);
  const attente = ({ repriseLe }: UniteForestiere) => Math.max(0, (repriseLe ?? jour) - jour);
  const retard = Math.round(melanger(attente(a), attente(b)));
  const chablis = [...etaler(a.chablis, a.surfaceM2 / surfaceM2), ...etaler(b.chablis, b.surfaceM2 / surfaceM2)];
  const coupesRases = [...(a.coupesRases ?? []), ...(b.coupesRases ?? [])];
  const { repriseLe: _reprise, eclaircieLe: _eclaircie, chablis: _chablis, classesGagnees: _gagnees, ...commune } = a;
  const classesGagnees = gainsReunis(a.classesGagnees, b.classesGagnees, melangerLeBois(a, b));
  return {
    ...commune,
    surfaceM2,
    essences: essencesReunies(a, b),
    peuplement: peuplementReuni(a.peuplement, b.peuplement, melanger),
    boisMort: { surPied: Math.round(melanger(a.boisMort.surPied, b.boisMort.surPied)), auSol: Math.round(melanger(a.boisMort.auSol, b.boisMort.auSol)) },
    mortaliteDeLAnnee: Math.round(melanger(a.mortaliteDeLAnnee, b.mortaliteDeLAnnee)),
    ...(retard === 0 ? {} : { repriseLe: jour + retard }),
    // Éclaircie à moitié seulement, la forêt ne freine pas le feu (D-0241 R1).
    ...(a.eclaircieLe === undefined || b.eclaircieLe === undefined ? {} : { eclaircieLe: Math.min(a.eclaircieLe, b.eclaircieLe) }),
    ...(classesGagnees === undefined ? {} : { classesGagnees }),
    ...(chablis.length === 0 ? {} : { chablis }),
    ...(coupesRases.length === 0 ? {} : { coupesRases }),
  };
}

// Il ne reste rien d'elle que son rang.
export function viderLUnite({ chablis: _chablis, coupesRases: _coupes, ...unite }: UniteForestiere): UniteForestiere {
  return { ...unite, surfaceM2: 0 };
}

// D-0198 K3 : même type et même état à l'hectare des deux côtés.
export function detacherLePeuplement(unite: UniteForestiere, surfaceM2: number, nouvelle: number): { reste: UniteForestiere; detachee: UniteForestiere } {
  const part = (surface: number): UniteForestiere => ({
    ...unite,
    surfaceM2: surface,
    ...(unite.coupesRases === undefined ? {} : { coupesRases: unite.coupesRases.map((c) => ({ ...c, surfaceM2: (c.surfaceM2 * surface) / unite.surfaceM2 })) }),
  });
  return { reste: part(unite.surfaceM2 - surfaceM2), detachee: { ...part(surfaceM2), id: `${unite.id}:${nouvelle}` } };
}
