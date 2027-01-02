// Ce qu'une éclaircie fait à la qualité du bois qui reste (D-0202 E6, D-0249) : une part de son volume gagne
// une classe, et la coupe suivante en profite.

// Part du volume sur pied qui a gagné 0 classe, 1 classe, 2 classes…
export type ClassesGagnees = number[];

// De la plus belle à la moins belle.
const DE_LA_MEILLEURE = ['Q1', 'Q2', 'Q3', 'rebut'] as const;
type Qualites = Record<(typeof DE_LA_MEILLEURE)[number], number>;

// Au-delà, tout le bois est déjà dans la meilleure classe.
const GAIN_MAXIMAL = DE_LA_MEILLEURE.length - 1;

const partAuRang = (gagnees: ClassesGagnees, rang: number): number => gagnees[rang] ?? 0;

export function apresUneEclaircie(gagnees: ClassesGagnees = [1], gain: number): ClassesGagnees {
  const longueur = Math.min(GAIN_MAXIMAL, gagnees.length) + 1;
  return Array.from({ length: longueur }, (_, rang) => {
    const restent = rang === GAIN_MAXIMAL ? 1 : 1 - gain;
    return partAuRang(gagnees, rang) * restent + (rang === 0 ? 0 : partAuRang(gagnees, rang - 1) * gain);
  });
}

export function avecLeGain(qualites: Qualites, gagnees: ClassesGagnees | undefined): Qualites {
  if (gagnees === undefined) return qualites;
  const apres: Qualites = { Q1: 0, Q2: 0, Q3: 0, rebut: 0 };
  DE_LA_MEILLEURE.forEach((classe, rang) => gagnees.forEach((part, gain) => { apres[DE_LA_MEILLEURE[Math.max(0, rang - gain)]] += qualites[classe] * part; }));
  return apres;
}

// Deux forêts réunies : `melanger` rend la moyenne des deux.
export function gainsReunis(a: ClassesGagnees | undefined, b: ClassesGagnees | undefined, melanger: (a: number, b: number) => number): ClassesGagnees | undefined {
  if (a === undefined && b === undefined) return undefined;
  const [deA, deB] = [a ?? [1], b ?? [1]];
  return Array.from({ length: Math.max(deA.length, deB.length) }, (_, rang) => melanger(partAuRang(deA, rang), partAuRang(deB, rang)));
}
