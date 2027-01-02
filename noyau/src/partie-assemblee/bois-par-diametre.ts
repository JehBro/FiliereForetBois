// U-0022 : le bois d'une coupe, rangé par classe de diamètre, et ce qui dépasse la limite des scieries du joueur (D-0005).

import { versM3, type VolumeParHa } from '../foret/grandeurs';
import { chablisAVendre } from '../foret/chablis';
import type { UniteForestiere } from '../foret/module-croissance';
import { volumeTotal, type Composant, type Coupe } from './coupes';
import { scieCetteEssence } from './exploitants';
import type { Monde, Scierie } from './monde';

// Des arbres coupés ensemble. Chaque essence a la même part dans chaque classe (D-0188).
export interface ArbresCoupes {
  volumeParClasse: VolumeParHa[];
  essences: UniteForestiere['essences'];
}

export interface BoisParDiametre {
  // Diamètres à 1,30 m, en cm.
  classes: string[];
  volumesM3: number[];
  // Par scierie du joueur ; vide si rien ne dépasse sa limite, qui vaut pour le petit bout de la bille, sous écorce.
  tropGros: { scierie: number; limiteCm: number; classes: string[]; volumeM3: number }[];
}

export const arbresDeLaCoupe = ({ prelevement, chablis }: Pick<Coupe, 'prelevement' | 'chablis'>, unite: UniteForestiere): ArbresCoupes[] =>
  (chablis ? chablisAVendre(unite) : [{ volumeParClasse: prelevement, essences: unite.essences }]).map(({ volumeParClasse, essences }) => ({ volumeParClasse, essences }));

// `totalM3` : le volume que le joueur connaît de ce bois ; les arbres n'en donnent que la répartition.
export function boisParDiametre(arbres: ArbresCoupes[], composants: Composant[], scieries: Scierie[], monde: Monde, totalM3 = versM3(volumeTotal(composants))): BoisParDiametre | null {
  // Un chantier entamé a déjà sorti certaines essences.
  const restantes = new Set(composants.map((c) => c.essence));
  const parts = arbres.flatMap(({ volumeParClasse, essences }) => essences.filter((e) => restantes.has(e.essence)).flatMap(({ essence, dixMilliemes }) => volumeParClasse.map((volume, classe) => ({ essence, classe, poids: volume * dixMilliemes }))));
  const total = parts.reduce((s, { poids }) => s + poids, 0);
  if (total === 0) return null;
  const enM3 = (choisies: typeof parts) => (choisies.reduce((s, { poids }) => s + poids, 0) / total) * totalM3;
  const { classesDeDiametre: classes } = monde;
  const aScier = composants.some((c) => c.usage !== 'industrie');
  return {
    classes,
    volumesM3: classes.map((_, rang) => enM3(parts.filter((x) => x.classe === rang))),
    tropGros: (aScier ? scieries : []).flatMap((scierie) => {
      const depassent = parts.filter(({ essence }) => scieCetteEssence(scierie, essence, monde))
        .map((x) => ({ ...x, poids: x.poids * monde.partsTropGrosses[scierie.ligne][x.essence][x.classe] })).filter(({ poids }) => poids > 0);
      if (depassent.length === 0) return [];
      // La même pour toutes les essences d'une ligne.
      const { maxCm } = monde.bornesDeSciage(scierie.ligne, depassent[0].essence);
      return [{ scierie: scierie.rang, limiteCm: maxCm, classes: classes.filter((_, rang) => depassent.some((x) => x.classe === rang)), volumeM3: enM3(depassent) }];
    }),
  };
}
