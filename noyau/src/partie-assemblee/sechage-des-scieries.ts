// Ce que sécher demande et coûte, et les séchoirs des scieries au premier jour (D-0348 P2, D-0352).

import { depuisEuros, type Centimes } from '../argent/argent';
import { estUnMoisDeChauffe } from '../bots/debouches-exterieurs';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import { cellulesDeSechoirAuDepart, coutDuSechoirAuM3, partDemandeSechee, volumeSecheParCelluleParAn } from '../marche/sechage';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { positionDansLAnnee } from '../temps/calendrier';

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

type Groupe = 'feuillus' | 'resineux';

export interface Sechage {
  cycleJours: number;
  energieM3: Centimes;
  // L'usure et l'entretien du séchoir, ramenés au m³ séché.
  sechoirM3: Centimes;
}

export const coutCompletM3 = ({ energieM3, sechoirM3 }: Sechage): Centimes => energieM3 + sechoirM3;

export function creerReglesDeSechage(p: Parametres) {
  const cycles = lireTable(p, 'duree_cycle_sechage_j');
  const capaciteM3 = lireNombre(p, 'capacite_sechoir_m3');
  const prixNeuf = depuisEuros(valeurDeLaTable(lireTable(p, 'prix_achat_neuf'), 'sechoir', 'prix_achat_neuf'));
  const dureeAns = valeurDeLaTable(lireTable(p, 'duree_amortissement_equipements'), 'sechoir', 'duree_amortissement_equipements');
  const entretien = valeurDeLaTable(lireTable(p, 'entretien_par_actif'), 'sechoir', 'entretien_par_actif');
  const energieM3 = depuisEuros(lireNombre(p, 'cout_energie_sechage_m3'));
  const cycleJours = (groupe: Groupe): number => valeurDeLaTable(cycles, groupe, 'duree_cycle_sechage_j');
  const parCelluleM3 = (groupe: Groupe): number => volumeSecheParCelluleParAn(capaciteM3, cycleJours(groupe));

  return {
    capaciteDUneCelluleM3: capaciteM3,
    prixNeuf,
    dureeAns,
    entretienAnnuel: Math.round(prixNeuf * entretien),

    // Une famille se demande toute sèche ou toute verte : c'est un seul produit, à un seul prix.
    seDemandeSeche(famille: FamilleDeSciage): boolean {
      const part = partDemandeSechee(famille, lireTable(p, 'part_demande_sechee'));
      if (part !== 0 && part !== 1) throw new Error(`paramètre « part_demande_sechee » : « ${famille} » doit valoir 0 ou 1, lu ${part}`);
      return part === 1;
    },

    // D-0403 P4 : selon la saison où le bois est mis à sécher, d'avril à septembre ou d'octobre à mars.
    dureeALAirJours(groupe: Groupe, jour: number): number {
      const cle = `${groupe}_${estUnMoisDeChauffe(positionDansLAnnee(jour).mois) ? 'hiver' : 'ete'}`;
      return valeurDeLaTable(lireTable(p, 'duree_sechage_air_semaines'), cle, 'duree_sechage_air_semaines') * JOURS_PAR_SEMAINE;
    },

    sechage: (groupe: Groupe): Sechage => ({ cycleJours: cycleJours(groupe), energieM3, sechoirM3: coutDuSechoirAuM3(prixNeuf, dureeAns, entretien, parCelluleM3(groupe)) }),

    // Un feuillu occupe une cellule bien plus longtemps qu'un résineux : chaque groupe compte à son cycle.
    cellulesAuDepart: (parAnM3: Record<Groupe, number>): number =>
      cellulesDeSechoirAuDepart(parAnM3.feuillus / parCelluleM3('feuillus') + parAnM3.resineux / parCelluleM3('resineux'), 1),
  };
}
