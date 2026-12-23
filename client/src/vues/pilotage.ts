// Pilotage de la supply (V6) : D-0169 N5, D-0267.

import { consignesParDefaut, type CodeConsigne } from '../../../noyau/src/supply/consignes';

export type Role = 'forestier' | 'exploitant' | 'negociant' | 'transporteur' | 'scieur';

// D-0267 : cinq onglets, le négociant ajouté à D-0169.
const CONSIGNES_DU_ROLE: Record<Role, CodeConsigne[]> = {
  forestier: ['C1'],
  exploitant: ['C1'],
  negociant: ['C1', 'C6'],
  transporteur: ['C4', 'C5'],
  scieur: ['C2', 'C3', 'C6'],
};

export function ongletsDuPilotage(): Role[] {
  return Object.keys(CONSIGNES_DU_ROLE) as Role[];
}

export function consignesDuRole(role: Role): CodeConsigne[] {
  return CONSIGNES_DU_ROLE[role];
}

export interface ParametreReglable {
  nom: string;
  valeur: number | string;
  valeurParDefaut: number | string;
}

// Chaque consigne se règle par son état (active ou non) et par ses propres paramètres.
// D-0169 N5 : la valeur par défaut reste affichée quand le joueur l'a changée.
export function parametresDuPilotage(role: Role, reglages: Record<string, number | string>): ParametreReglable[] {
  const parDefaut = consignesParDefaut();
  return CONSIGNES_DU_ROLE[role].flatMap((code) => {
    const consigne = parDefaut.find((c) => c.code === code);
    if (consigne === undefined) throw new Error(`consigne sans valeur par défaut : ${code}`);
    const defauts: [string, number | string][] = [
      [code, consigne.active ? 'active' : 'inactive'],
      ...(Object.entries(consigne.parametres) as [string, number | string][]).map(
        ([nom, valeur]): [string, number | string] => [`${code}.${nom}`, valeur],
      ),
    ];
    return defauts.map(([nom, valeurParDefaut]) => ({ nom, valeur: reglages[nom] ?? valeurParDefaut, valeurParDefaut }));
  });
}
