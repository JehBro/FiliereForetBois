// Les jours où aucun engin n'entre en forêt (D-0332 points 3 et 4).

import { chantiersPossibles } from '../recolte/exploitation';
import { enRalentissement } from '../recolte/hiver';
import type { EtatDesAleas } from './aleas-de-la-partie';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';

export type ArretDesChantiers = 'sol_humide' | 'danger_de_feu';

// D-0293 P8 : la période humide, ce sont les jours du ralentissement d'hiver.
export const enPeriodeHumide = (lire: LireModule, monde: Monde, jour: number): boolean =>
  monde.recolte.estEnPeriodeHumide(enRalentissement(jour, lire<EtatDesAleas>('aleas').hiver));

export function arretDesChantiers(lire: LireModule, monde: Monde, jour: number): ArretDesChantiers | null {
  const humide = enPeriodeHumide(lire, monde, jour);
  if (chantiersPossibles(humide, lire<EtatDesAleas>('aleas').dangerDeFeuExtreme)) return null;
  return humide ? 'sol_humide' : 'danger_de_feu';
}

// D-0400 P1 : pendant un arrêt, personne ne sait quand il finira.
export const datesAffichees = (enArret: boolean): boolean => !enArret;
