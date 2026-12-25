// Une tempête majeure, certains hivers : un couloir droit traverse le bassin (D-0230, D-0291).

import { sinusEtCosinus } from '../calcul/fonctions';
import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import { hauteurDominanteM } from '../foret/hauteur';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { longueurDuMois } from '../temps/calendrier';
import { abattreDesArbres, type Coup } from './degats-en-foret';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

const PART_DU_BASSIN_TOUCHEE = 0.45; // constante : D-0230 T2, largeur tirée pour toucher 45 % du bassin
const OCTOBRE = 10; // constante : D-0230 T1, l'hiver commence en octobre
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerTempetes(monde: () => Monde, p: Parametres) {
  const regles = creerAleas(parametresAleasDepuis(p));

  function partsAbattues(unite: UniteForestiere, rang: number): Record<string, number> {
    const { indiceDeHauteur, facteurTempete } = monde().unites[rang];
    const hauteurM = hauteurDominanteM(unite, indiceDeHauteur, monde().hauteurs);
    return Object.fromEntries(unite.essences.map(({ essence }) => {
      const selonLaHauteur = regles.partSelonLaHauteur(hauteurM, groupeDeLEssence(essence));
      return [essence, regles.partAbattue(selonLaHauteur, regles.sensibiliteAuVent(essence), facteurTempete)];
    }));
  }

  // Les unités du couloir, de son axe vers ses bords. L'axe passe par une unité tirée au
  // hasard ; la largeur est celle qui touche la part voulue de la forêt.
  function unitesDuCouloir(contexte: ContexteDePas): number[] {
    const { unites } = monde();
    const { sinus, cosinus } = sinusEtCosinus(regles.directionDuCouloir(uniformePour(contexte, 'tempete:direction')));
    // Le couloir monte vers le nord-est, et y croît vers le sud.
    const enTravers = unites.map(({ lieu }) => lieu.x * sinus + lieu.y * cosinus);
    const axe = enTravers[contexte.tirerEntierPourObjet('tempete:axe', 0, unites.length - 1)];
    const parDistance = unites.map((_, rang) => ({ rang, distance: Math.abs(enTravers[rang] - axe) })).sort((a, b) => a.distance - b.distance || a.rang - b.rang);
    let resteM2 = unites.reduce((s, u) => s + u.surfaceM2, 0) * PART_DU_BASSIN_TOUCHEE;
    const touchees: number[] = [];
    for (const { rang } of parDistance) {
      if (resteM2 <= 0) break;
      resteM2 -= unites[rang].surfaceM2;
      touchees.push(rang);
    }
    return touchees;
  }

  return {
    debutDeLHiver: (mois: number): boolean => mois === OCTOBRE,

    // Tiré le 1er octobre pour l'hiver qui commence ; null : pas de tempête majeure.
    jourDeLaTempete(contexte: ContexteDePas): number | null {
      const { jourDeJeu } = contexte;
      if (!regles.tempeteCetHiver(uniformePour(contexte, 'tempete'), regles.parametres().probabiliteTempeteMajeure)) return null;
      const mois = regles.moisDeLaTempete(uniformePour(contexte, 'tempete:mois'));
      let jour = jourDeJeu;
      for (let m = OCTOBRE; m !== mois; m = (m % MOIS_PAR_AN) + 1) jour += longueurDuMois(m);
      return jour + contexte.tirerEntierPourObjet('tempete:jour', 0, longueurDuMois(mois) - 1);
    },

    // Le registre ne chiffre pas ce qui sépare les dégâts lourds du cœur des dégâts légers des
    // bords (R-44) : la même formule s'applique dans tout le couloir.
    frapper(contexte: ContexteDePas): void {
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const coups = unitesDuCouloir(contexte).map((unite): Coup => ({ unite, parts: partsAbattues(unites[unite], unite) }));
      abattreDesArbres('tempete', coups, monde(), contexte);
    },
  };
}
