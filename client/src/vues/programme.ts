// Un plan tenu semaine par semaine (U-0147, D-0160 S7) : ce qui se dit de la même façon pour la production, les
// achats, les chantiers et les camions.

import type { NiveauDuPlan, SemaineAFixer } from '../../../noyau/src/partie-assemblee/programme';
import { dateEnClair, type DateDeJeu } from './bassin';

export const NIVEAUX: { niveau: NiveauDuPlan; nom: string }[] = [
  { niveau: 'automatique', nom: 'Automatique' },
  { niveau: 'assiste', nom: 'Assisté' },
  { niveau: 'manuel', nom: 'À la main' },
];

// Ce que fait chaque niveau, plan par plan.
export type TextesDuPlan = Record<NiveauDuPlan, string> & { question: string; titre: string };

const ASSISTE = 'Le jeu propose chaque semaine ; vous validez ou vous corrigez.';
const MANUEL = 'Vous remplissez chaque semaine vous-même.';

export const TEXTES_DES_PLANS = {
  production: { question: 'Qui décide de ce que la ligne scie ?', titre: 'Ce que la ligne sciera', automatique: 'La ligne scie tout votre bois, du plus ancien au plus récent.', assiste: ASSISTE, manuel: MANUEL },
  achats: { question: 'Qui choisit les bois à acheter ?', titre: 'Les bois à acheter', automatique: 'La scierie suit votre consigne d’achat ; sans consigne, elle achète de quoi tourner.', assiste: ASSISTE, manuel: MANUEL },
  chantiers: { question: 'Qui décide des chantiers à commencer ?', titre: 'Les chantiers qui peuvent commencer, et qui les fait', automatique: 'Chaque chantier commence dès que son tour vient.', assiste: ASSISTE, manuel: MANUEL },
  camions: { question: 'Qui fait venir les camions ?', titre: 'Les camions à réserver', automatique: 'Les camions viennent prendre votre bois dès qu’ils peuvent, dans l’ordre de votre consigne.', assiste: ASSISTE, manuel: MANUEL },
} satisfies Record<string, TextesDuPlan>;

export const SANS_PLAN = 'Une semaine que vous n’avez pas fixée se joue en automatique, comme pendant votre absence.';

export const intituleDeLaSemaine = ({ du, lignes }: Pick<SemaineAFixer<unknown, DateDeJeu>, 'du' | 'lignes'>): string => `Semaine du ${dateEnClair(du)}${lignes === null ? '' : ' (fixée)'}`;

// Ce qui est déjà inscrit quand le joueur ouvre la semaine.
export const lignesInscrites = <L>(niveau: NiveauDuPlan, { lignes, proposition }: Pick<SemaineAFixer<L, unknown>, 'lignes' | 'proposition'>): L[] => lignes ?? (niveau === 'assiste' ? proposition : []);

export const boutonPourFixer = (niveau: NiveauDuPlan, { lignes }: Pick<SemaineAFixer<unknown, unknown>, 'lignes'>): string => (niveau === 'assiste' && lignes === null ? 'Valider cette semaine' : 'Fixer cette semaine');
