// Une tempête majeure, certains hivers : un couloir droit traverse le bassin (D-0230, D-0291).

import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { longueurDuMois } from '../temps/calendrier';
import { creerCouloir, type AxeDeTempete } from './couloir-de-tempete';
import { creerDegatsEnForet, type Coup } from './degats-en-foret';
import type { Monde } from './monde';
import { uniformePour } from './ordres';

const OCTOBRE = 10; // constante : D-0230 T1, l'hiver commence en octobre
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerTempetes(monde: () => Monde, p: Parametres) {
  const regles = creerAleas(parametresAleasDepuis(p));
  const abattreDesArbres = creerDegatsEnForet(monde, p);

  function axeDeLaTempete(contexte: ContexteDePas): AxeDeTempete {
    const { scenario, unites } = monde();
    if (scenario?.nom === 'klaus' && scenario.tempete.le === contexte.jourDeJeu) return scenario.tempete;
    return {
      directionDegres: regles.directionDuCouloir(uniformePour(contexte, 'tempete:direction')),
      passeParLUnite: contexte.tirerEntierPourObjet('tempete:axe', 0, unites.length - 1),
    };
  }

  return {
    debutDeLHiver: (mois: number): boolean => mois === OCTOBRE,

    // Tiré le 1er octobre pour l'hiver qui commence ; null : pas de tempête majeure. D-0174 G1 : tant
    // que dure un scénario, la seule tempête majeure est la sienne, à la même date pour tous.
    jourDeLaTempete(contexte: ContexteDePas): number | null {
      const { jourDeJeu } = contexte;
      const { scenario } = monde();
      if (scenario !== undefined && jourDeJeu < scenario.finLe) {
        if (scenario.nom !== 'klaus') return null;
        const { le } = scenario.tempete;
        return le >= jourDeJeu && le < jourDeJeu + JOURS_PAR_AN ? le : null;
      }
      if (!regles.tempeteCetHiver(uniformePour(contexte, 'tempete'), regles.parametres().probabiliteTempeteMajeure)) return null;
      const mois = regles.moisDeLaTempete(uniformePour(contexte, 'tempete:mois'));
      let jour = jourDeJeu;
      for (let m = OCTOBRE; m !== mois; m = (m % MOIS_PAR_AN) + 1) jour += longueurDuMois(m);
      return jour + contexte.tirerEntierPourObjet('tempete:jour', 0, longueurDuMois(mois) - 1);
    },

    frapper(contexte: ContexteDePas): void {
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      const couloir = creerCouloir(monde(), p);
      const coups = couloir.unitesTouchees(axeDeLaTempete(contexte)).map(({ unite, auCoeur }): Coup => ({ unite, parts: couloir.partsAbattues(unites[unite], unite, auCoeur) }));
      abattreDesArbres('tempete', coups, contexte);
    },
  };
}
