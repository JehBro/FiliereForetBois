// Consignes de supply du joueur (D-0037) et leurs valeurs par défaut (D-0122, R05-03).
//
// D-0122 : un joueur qui n'a rien réglé est protégé pendant son absence par
// C1 (vendre avant dégradation), C4 (les plus anciens d'abord) et C6 (stock d'hiver).
// Les réglages chiffrés de C1 et C6 ne sont pas décidés : ils restent vides.

export type CodeConsigne = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';

export interface Consigne {
  code: CodeConsigne;
  active: boolean;
  parametres: Record<string, unknown>;
}

export function consignesParDefaut(): Consigne[] {
  return [
    { code: 'C1', active: true, parametres: {} },
    { code: 'C2', active: false, parametres: {} },
    { code: 'C3', active: false, parametres: {} },
    { code: 'C4', active: true, parametres: { priorite: 'plus_anciens' } },
    { code: 'C5', active: false, parametres: {} },
    { code: 'C6', active: true, parametres: {} },
  ];
}
