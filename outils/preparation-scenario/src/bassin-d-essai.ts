// Les bassins des parties : générés pour une région, à la taille voulue, ou tirés d'un
// territoire réel pour un scénario.

import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { CourbeParAge } from '../../../noyau/src/foret/croissance';
import { parametresEffectifs, type FichierParametres, type Parametres } from '../../../noyau/src/parametres';
import type { BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { etatsDeDepart, genererBassin, paquetDuBassin } from './generateur';
import { reglagesDeLaRegion } from './region';
import { bassinDuTerritoire, type TerritoireExtrait } from './territoire-reel';

const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../donnees/${nom}`, import.meta.url), 'utf8'));

// Le pas des grilles est aussi celui de extraire-territoire-ign.py.
const TECHNIQUES = { pasM: 36, pasCadastreM: 9, mailleReliefM: 9000 };

export function bassinDEssai(p: Parametres, region: string, surfaceHa: number): BassinDeLaPartie {
  return bassinEtSonDessin(p, region, surfaceHa).pourLaPartie;
}

// Le même, avec ce qu'il faut pour en dessiner la carte.
export function bassinEtSonDessin(p: Parametres, region: string, surfaceHa: number) {
  const { generateur } = reglagesDeLaRegion(p, lire('types-ign.json'), lire('cadastre-massifs-ign.json'), region, TECHNIQUES, surfaceHa);
  const bassin = genererBassin(generateur, 1);
  const etats = lire('etats-ign.json');
  const departs = etatsDeDepart(bassin, etats, p.valeurs.courbe_sur_pied as Record<string, CourbeParAge>, region);
  const pourLaPartie: BassinDeLaPartie = { paquet: paquetDuBassin(bassin, departs), region, qualites: lire('qualite-ign.json').qualiteParEssence[region], hauteurs: etats.hauteurMedianeM };
  return { bassin, departs, pourLaPartie };
}

// Territoires réels des scénarios, et la région dont ils suivent les paramètres.
export const REGION_DU_TERRITOIRE: Record<string, string> = { landes: 'nouvelle_aquitaine', vosges: 'grand_est', corbieres: 'occitanie' };

// U-0165 : le vrai terrain d'un scénario. Les peuplements suivent les placettes relevées dans la
// région du territoire avant l'événement (D-0175).
export function bassinReelEtSonDessin(p: Parametres, territoire: string) {
  const extrait = JSON.parse(gunzipSync(readFileSync(new URL(`../donnees/territoire-${territoire}.json.gz`, import.meta.url))).toString()) as TerritoireExtrait;
  const region = REGION_DU_TERRITOIRE[territoire];
  const types = { regions: { [region]: lire(`types-${territoire}.json`).regions[territoire] } };
  const { generateur } = reglagesDeLaRegion(p, types, lire('cadastre-massifs-ign.json'), region, TECHNIQUES);
  const bassin = bassinDuTerritoire(extrait, generateur, 1);
  const etats = lire(`etats-${territoire}.json`);
  const departs = etatsDeDepart(bassin, etats, p.valeurs.courbe_sur_pied as Record<string, CourbeParAge>, territoire);
  const pourLaPartie: BassinDeLaPartie = { paquet: paquetDuBassin(bassin, departs), region, qualites: lire('qualite-ign.json').qualiteParEssence[region], hauteurs: etats.hauteurMedianeM };
  return { bassin, departs, pourLaPartie };
}

// Des valeurs réelles sont privées et absentes du dépôt public. Là où elles manquent, comme
// en intégration continue, ces nombres ronds inventés les remplacent ; ils ne décrivent
// aucune scierie.
const REMPLACENT_LES_VALEURS_PRIVEES = {
  profil_hebdomadaire: { '0': 1, '1': 1, '2': 1, '3': 1, '4': 1, '5': 0, '6': 0 },
  catalogue_lignes: { grande_canter: { debit_ligne_m3_jour: 1000, seuil_diametre_scierie_cm: 60, puissance_kw: 900 }, moyenne: { debit_ligne_m3_jour: 200, seuil_diametre_scierie_cm: 80, puissance_kw: 300 }, petite_ruban: { debit_ligne_m3_jour: 50, seuil_diametre_scierie_cm: 100, puissance_kw: 40 } },
  jours_travailles_an: 200,
  rendement_parc: 0.95,
  capacite_stock_entree_jours: 5,
  capacite_boxes_jours: 5,
  variabilite_debit_semaine: 0.05,
  duree_hiver_jours: [30, 60],
  mois_ralentissement: [1, 2],
  salaries_par_ligne: { grande_canter: 50, moyenne: 10, petite_ruban: 2 },
  part_production_en_commandes: 0.5,
  pannes_ligne_par_an: { grosse_nombre: 4, grosse_duree_jours: 0.5, tres_grosse_nombre: 2, tres_grosse_duree_jours: 1 },
  capacite_stock_sciages_semaines: 10,
  part_demande_sechee: { construction: 1, menuiserie: 1, exterieur: 0, divers: 0, emballage: 0 },
  prix_bois_industrie_t: 40,
  prix_reference_chutes_scierie: 25,
  prix_reference_connexes: { plaquettes: 50, sciures_resineux: 50, sciures_feuillus: 20, ecorces_resineux: 25, ecorces_feuillus: 15 },
  // Une seule échelle pour toutes les essences : aucun rapport avec les vrais prix.
  prix_reference_sciages: {
    sapin_epicea_choix_2: 300, sapin_epicea_choix_4: 225, pin_maritime_choix_1: 350, pin_maritime_choix_2: 275, pin_sylvestre_choix_1: 290, pin_sylvestre_choix_2: 230, pin_laricio_choix_1: 300, pin_laricio_choix_2: 235, douglas_choix_1: 350, douglas_choix_2: 300,
    chene_plots_qba: 1200, chene_plateaux_qs2: 1000, chene_pieces_qp1: 600, hetre_plots: 450, hetre_plots_fb2: 350,
    peuplier_choix_1: 275, peuplier_choix_2: 275, peuplier_choix_3: 225, frene_q1: 1000, frene_q2: 800, frene_q3: 500,
  },
};

const VALEURS_PRIVEES = new URL('../../../parametres/parametres-prives.json', import.meta.url);

// Paramètres du jeu, complétés par les vraies valeurs privées si ce poste les a.
export function parametresComplets(p: Parametres): Parametres {
  const privees = existsSync(VALEURS_PRIVEES)
    ? parametresEffectifs(JSON.parse(readFileSync(VALEURS_PRIVEES, 'utf8')) as FichierParametres, 'publique', []).valeurs
    : REMPLACENT_LES_VALEURS_PRIVEES;
  return { ...p, valeurs: { ...p.valeurs, ...privees } };
}
