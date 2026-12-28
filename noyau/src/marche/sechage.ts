// Le sec et le vert sont deux produits (D-0348 P2, D-0182).

import type { Centimes } from '../argent/argent';
import { valeurDeLaTable } from '../parametres';

export const partDemandeSechee = (famille: string, table: Record<string, number>): number => valeurDeLaTable(table, famille, 'part_demande_sechee');

// Au départ, sécher ne rapporte que ce que l'énergie coûte ; ensuite, chaque produit a son marché.
export const indiceDeDepartDuSec = (prixDeReferenceVert: Centimes, coutEnergieSechageM3: Centimes): Centimes => prixDeReferenceVert + coutEnergieSechageM3;
