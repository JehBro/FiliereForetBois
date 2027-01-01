// Module « scenario » : ce qu'un scénario mesure pendant la partie, et son bilan à la fin (U-0088,
// D-0174 G3). Il ne change rien au jeu.

import type { Centimes } from '../argent/argent';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import type { Composant } from './coupes';
import type { DepartApresKlaus, DepartDesScolytes, NomDeScenario } from './depart-du-scenario';
import type { Monde } from './monde';
import { creerSuiviApresKlaus, vueApresKlaus, type SuiviApresKlaus, type VueApresKlaus } from './suivi-apres-klaus';
import { creerSuiviDesScolytes, vueDesScolytes, type SuiviDesScolytes, type VueDesScolytes } from './suivi-des-scolytes';

export const MODULE_DU_SCENARIO = 'scenario';

export type EtatDuSuivi = SuiviApresKlaus | SuiviDesScolytes;
export type VueDuScenario<D = number> = VueApresKlaus<D> | VueDesScolytes<D>;

// Une coupe d'arbres tombés ou morts vient d'être vendue.
export interface ChablisVendus {
  type: 'chablis_vendus';
  vendeur: string;
  acheteur: string;
  composants: Composant[];
  // Des bois à scier.
  prixDuBoisM3: Centimes;
}

export function creerSuiviDuScenario(nom: NomDeScenario, monde: () => Monde, valeurNette: (lire: LireModule, jour: number) => Centimes, p: Parametres): ModuleDuNoyau {
  const { etatInitial, agir, compter } = (nom === 'klaus'
    ? creerSuiviApresKlaus(monde, () => monde().scenario as DepartApresKlaus, valeurNette)
    : creerSuiviDesScolytes(monde, () => monde().scenario as DepartDesScolytes, valeurNette, p)) as unknown as SuiviDUnScenario;
  return {
    nom: MODULE_DU_SCENARIO,
    rythme: 'jour',
    etape: 'journal',
    etatInitial,
    agir: (etat, contexte) => agir(etat as EtatDuSuivi, contexte),
    executerOrdre: (etat, ordre, contexte) => compter(etat as EtatDuSuivi, ordre as unknown as ChablisVendus, contexte),
  };
}

// Chaque scénario ne reçoit que l'état qu'il a rendu.
interface SuiviDUnScenario {
  etatInitial(): EtatDuSuivi;
  agir(etat: EtatDuSuivi, contexte: ContexteDePas): EtatDuSuivi;
  compter(etat: EtatDuSuivi, vente: ChablisVendus, contexte: ContexteDePas): EtatDuSuivi;
}

// null pendant l'année des bots seuls : rien à montrer.
export function vueDuScenario(monde: Monde, suivi: EtatDuSuivi): VueDuScenario | null {
  const scenario = monde.scenario!;
  return scenario.nom === 'klaus' ? vueApresKlaus(monde, scenario, suivi as SuiviApresKlaus) : vueDesScolytes(scenario, suivi as SuiviDesScolytes);
}
