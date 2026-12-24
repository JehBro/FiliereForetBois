// Quel bois une ligne de sciage accepte (D-0308 P6, D-0310).
//
// Tous les diamètres sont ceux de la bille au fin bout, sous écorce.

import { groupeDeLEssence } from '../foret/lois-du-fichier';
import { lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';

export interface FourchetteDeDiametre {
  minCm: number;
  maxCm: number;
}

export type UsageDuBois = 'sciage' | 'gros_bois_decote' | 'industrie_ou_energie';

export function usageDuBoisPourLaValeur(diametreCm: number, qualiteAtteinte: boolean, lignes: FourchetteDeDiametre[]): UsageDuBois {
  if (!qualiteAtteinte) return 'industrie_ou_energie';
  if (lignes.some((l) => diametreCm >= l.minCm && diametreCm <= l.maxCm)) return 'sciage';
  return lignes.length > 0 && lignes.every((l) => diametreCm > l.maxCm) ? 'gros_bois_decote' : 'industrie_ou_energie';
}

export function creerDiametreMinDeSciage(p: Parametres) {
  const parLigne = lireValeur(p, 'diametre_min_sciage_par_ligne_cm') as Record<string, Record<string, number>>;
  const parDefaut = lireTable(p, 'diametre_min_sciage_cm');

  // Une ligne qui produit de l'emballage prend de plus petits pins : cette règle passe avant
  // celle de la ligne (précision de D-0310).
  return function diametreMinDeSciage(ligne: string, produitDeLEmballage: boolean, essence: string): number {
    const groupe = groupeDeLEssence(essence);
    const pourLEmballage = produitDeLEmballage ? parLigne.famille_emballage?.[essence] : undefined;
    const deLaLigne = parLigne[ligne]?.[essence] ?? parLigne[ligne]?.[groupe === 'resineux' ? 'autres_resineux' : groupe];
    return pourLEmballage ?? deLaLigne ?? valeurDeLaTable(parDefaut, groupe, 'diametre_min_sciage_cm');
  };
}
