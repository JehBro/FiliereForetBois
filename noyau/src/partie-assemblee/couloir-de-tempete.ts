// Le couloir d'une tempête à travers le bassin, et ce qu'elle abat (D-0230 T2 et T3, D-0291).

import { sinusEtCosinus } from '../calcul/fonctions';
import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import { hauteurDominanteM } from '../foret/hauteur';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import type { Monde } from './monde';

export interface AxeDeTempete {
  directionDegres: number;
  // Rang de l'unité par où passe l'axe.
  passeParLUnite: number;
}

const PART_DU_BASSIN_TOUCHEE = 0.45; // constante : D-0230 T2, largeur tirée pour toucher 45 % du bassin

export function creerCouloir({ unites, hauteurs }: Monde, p: Parametres) {
  const regles = creerAleas(parametresAleasDepuis(p));
  const partBords = lireNombre(p, 'part_abattue_bords');

  // Le couloir monte vers le nord-est, et y croît vers le sud.
  function enTravers(directionDegres: number): number[] {
    const { sinus, cosinus } = sinusEtCosinus(directionDegres);
    return unites.map(({ lieu }) => lieu.x * sinus + lieu.y * cosinus);
  }

  return {
    axeAuMilieuDuBassin(tirageDeLaDirection: number): AxeDeTempete {
      const directionDegres = regles.directionDuCouloir(tirageDeLaDirection);
      const positions = enTravers(directionDegres).map((position, rang) => ({ position, rang })).sort((a, b) => a.position - b.position || a.rang - b.rang);
      return { directionDegres, passeParLUnite: positions[Math.floor(positions.length / 2)].rang }; // constante : l'unité médiane
    },

    partsAbattues(unite: UniteForestiere, rang: number, auCoeur: boolean): Record<string, number> {
      const { indiceDeHauteur, facteurTempete } = unites[rang];
      const hauteurM = hauteurDominanteM(unite, indiceDeHauteur, hauteurs);
      return Object.fromEntries(unite.essences.map(({ essence }) => {
        const selonLaHauteur = regles.partSelonLaHauteur(hauteurM, groupeDeLEssence(essence));
        const part = regles.partAbattue(selonLaHauteur, regles.sensibiliteAuVent(essence), facteurTempete);
        return [essence, auCoeur ? part : regles.partAbattueSurLesBords(part, partBords)];
      }));
    },

    // De l'axe vers les bords. La largeur est celle qui touche la part voulue de la forêt.
    unitesTouchees({ directionDegres, passeParLUnite }: AxeDeTempete): { unite: number; auCoeur: boolean }[] {
      const positions = enTravers(directionDegres);
      const axe = positions[passeParLUnite];
      const parDistance = positions.map((position, rang) => ({ rang, distance: Math.abs(position - axe) })).sort((a, b) => a.distance - b.distance || a.rang - b.rang);
      let resteM2 = unites.reduce((s, u) => s + u.surfaceM2, 0) * PART_DU_BASSIN_TOUCHEE;
      const touchees: { rang: number; distance: number }[] = [];
      for (const unite of parDistance) {
        if (resteM2 <= 0) break;
        resteM2 -= unites[unite.rang].surfaceM2;
        touchees.push(unite);
      }
      const demiLargeur = touchees[touchees.length - 1].distance;
      return touchees.map(({ rang, distance }) => ({ unite: rang, auCoeur: demiLargeur === 0 || regles.degatsDansLeCouloir(distance / demiLargeur) === 'lourds' }));
    },
  };
}
