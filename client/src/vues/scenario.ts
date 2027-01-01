// Les fiches d'un scénario : la situation à l'ouverture, l'ampleur après l'événement, puis le bilan
// (U-0088, D-0174 G1 et G3). Le texte, sans dessin.

import type { NomDeScenario } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import type { VueDuScenario } from '../../../noyau/src/partie-assemblee/suivi-du-scenario';
import type { DateDeJeu } from './bassin';
import type { ContenuDeFiche } from './fiche-de-scenario';
import { ficheApresKlaus } from './fiches-apres-klaus';
import { ficheDesScolytes } from './fiches-des-scolytes';

export type { NomDeScenario };
export type Scenario = VueDuScenario<DateDeJeu>;
export type Fiche = 'ouverture' | 'apres' | 'bilan';

// Les textes d'un scénario ne disent jamais la date de l'événement à venir (D-0214 K3, D-0216 P6).
export const SCENARIOS: Record<NomDeScenario, { titre: string; phrase: string }> = {
  klaus: { titre: 'Après Klaus', phrase: 'Octobre 2008, dans une forêt de pins maritimes du Sud-Ouest. Elle est à vous, et l’hiver est à risque.' },
  scolytes: { titre: 'Scolytes dans l’Est', phrase: 'Avril 2018, dans les Vosges. Vous reprenez une scierie d’épicéa et de sapin, à tenir trois ans.' },
};

export function ficheDuMoment(s: Scenario): Fiche {
  if (s.bilan !== null) return 'bilan';
  const arrive = s.id === 'klaus' ? s.tempete : s.epidemie;
  return arrive === null ? 'ouverture' : 'apres';
}

export const contenuDeLaFiche = (s: Scenario): ContenuDeFiche => (s.id === 'klaus' ? ficheApresKlaus(s) : ficheDesScolytes(s));
