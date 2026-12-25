// L'expertise d'une parcelle : ce que l'expert relève le jour de sa visite, et ce que le
// joueur peut en tirer ensuite (D-0302).
//
// Le peuplement continue de pousser ; l'expertise, elle, reste figée à sa date.

import { creerExpertise } from '../economie/gestion';
import { depuisM3, versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce } from '../recolte/estimation';
import type { Centimes } from '../argent/argent';
import { tirage } from './ordres';
import type { EtatDesForets, Expertise } from './proprietes';
import type { UniteDuMonde } from './unites-du-monde';

const M2_PAR_HA = 10_000; // constante : unité de surface

export const margeDUneExpertise = (p: Parametres): number => valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');

export function creerExpertises(p: Parametres) {
  const tarif = creerExpertise(p);
  return {
    ...tarif,

    // La première coûte plus cher que les suivantes (D-0302 points 2 et 3).
    prix({ surfaceM2 }: UniteDuMonde, dejaExpertisee: boolean): Centimes {
      const surfaceHa = surfaceM2 / M2_PAR_HA;
      return dejaExpertisee ? tarif.coutDeMiseAJourDExpertise(surfaceHa) : tarif.coutDExpertise(surfaceHa);
    },

    visiter(unite: number, contexte: ContexteDePas): Expertise {
      const { peuplement, chablis } = contexte.lire<EtatDeLaForet>('croissance').unites[unite];
      // L'expert se trompe d'un même rapport sur toutes les classes (D-0205 G2).
      const rapport = versM3(volumeAnnonce(depuisM3(1), margeDUneExpertise(p), tirage(contexte)));
      return {
        jour: contexte.jourDeJeu,
        ageJours: peuplement.traitement === 'irregulier' ? null : peuplement.ageJours,
        volumeParClasse: peuplement.volumeParClasse.map((v) => Math.round(v * rapport)),
        ...(chablis === undefined ? {} : { chablis: chablis.map((c) => ({ ...c, volumeParClasse: c.volumeParClasse.map((v) => Math.round(v * rapport)) })) }),
      };
    },
  };
}

// L'unité telle que l'expertise la décrit : tout ce que le joueur calcule part d'elle, jamais
// de l'état vrai. null sans expertise.
export function uniteExpertisee({ chablis: _aujourdhui, ...unite }: UniteForestiere, { expertises }: Pick<EtatDesForets, 'expertises'>, rang: number): UniteForestiere | null {
  const expertise = expertises[rang];
  if (expertise === undefined) return null;
  const { peuplement } = unite;
  const { ageJours, volumeParClasse, chablis } = expertise;
  const releves = chablis === undefined ? {} : { chablis };
  if (peuplement.traitement === 'irregulier') return { ...unite, ...releves, peuplement: { ...peuplement, volumeParClasse } };
  return { ...unite, ...releves, peuplement: { ...peuplement, volumeParClasse, ageJours: ageJours ?? peuplement.ageJours } };
}
