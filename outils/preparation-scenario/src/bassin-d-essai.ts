// Un petit bassin généré et des valeurs d'essai, pour faire tourner une partie complète
// dans les tests du développeur. Rien d'ici n'entre dans le jeu.

import { readFileSync } from 'node:fs';
import type { CourbeParAge } from '../../../noyau/src/foret/croissance';
import type { Parametres } from '../../../noyau/src/parametres';
import type { BassinDeLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { etatsDeDepart, genererBassin, paquetDuBassin } from './generateur';
import { reglagesDeLaRegion } from './region';

const lire = (nom: string) => JSON.parse(readFileSync(new URL(`../donnees/${nom}`, import.meta.url), 'utf8'));

export function bassinDEssai(p: Parametres, region: string, surfaceHa: number): BassinDeLaPartie {
  const techniques = { pasM: 36, pasCadastreM: 9, mailleReliefM: 3000 };
  const { generateur } = reglagesDeLaRegion(p, lire('types-ign.json'), lire('cadastre-massifs-ign.json'), region, techniques, surfaceHa);
  const bassin = genererBassin(generateur, 1);
  const etats = lire('etats-ign.json');
  const departs = etatsDeDepart(bassin, etats, p.valeurs.courbe_sur_pied as Record<string, CourbeParAge>, region);
  return { paquet: paquetDuBassin(bassin, departs), region, qualites: etats.qualiteParEssence };
}

const essence = (prix: string | null, sciages: [string, string, string] | null, rendement: string | null, degradation: string, densite: string) => ({
  prix_sur_pied: prix,
  sciages: sciages === null ? null : { Q1: sciages[0], Q2: sciages[1], Q3: sciages[2] },
  rendement,
  degradation,
  densite_verte: densite,
});
const SAPIN_EPICEA: [string, string, string] = ['sapin_epicea_choix_2', 'sapin_epicea_choix_2', 'sapin_epicea_choix_4'];
const DOUGLAS: [string, string, string] = ['douglas_choix_1', 'douglas_choix_2', 'douglas_choix_2'];
const PIN: [string, string, string] = ['pin_maritime_choix_1', 'pin_maritime_choix_2', 'pin_maritime_choix_2'];
const CHENE: [string, string, string] = ['chene_plots_qba', 'chene_plateaux_qs2', 'chene_plateaux_qs2'];
const HETRE: [string, string, string] = ['hetre_plots', 'hetre_plots', 'hetre_plots'];
const PEUPLIER: [string, string, string] = ['peuplier_choix_1', 'peuplier_choix_1', 'peuplier_choix_1'];
const chene = essence('chene', CHENE, 'chene', 'chene_chataignier', 'chêne');
const nonScie = essence(null, null, null, 'hetre_peuplier', 'chêne');

// Propositions de la remontée R-21 : NON DÉCIDÉES, donc absentes du fichier de paramètres.
export const PROPOSITIONS_R21 = {
  cout_transformation_m3: { grande_canter: 30, moyenne: 45, petite_ruban: 60 },
  correspondance_essences: {
    epicea: essence('epicea', SAPIN_EPICEA, 'epicea_sapin', 'epicea_sapin', 'épicéa-sapin'),
    sapin: essence('sapin', SAPIN_EPICEA, 'epicea_sapin', 'epicea_sapin', 'épicéa-sapin'),
    autres_resineux: essence('epicea', SAPIN_EPICEA, 'epicea_sapin', 'epicea_sapin', 'épicéa-sapin'),
    douglas: essence('douglas', DOUGLAS, 'epicea_sapin', 'douglas_meleze', 'douglas'),
    meleze: essence('douglas', DOUGLAS, 'epicea_sapin', 'douglas_meleze', 'douglas'),
    pin_maritime: essence('pin_maritime', PIN, 'pin_maritime', 'pins', 'pin maritime'),
    pin_sylvestre: essence('pin_sylvestre', PIN, 'pin_maritime', 'pins', 'pin sylvestre'),
    pin_laricio: essence('pin_laricio', PIN, 'pin_maritime', 'pins', 'pin sylvestre'),
    autres_pins: essence('pin_laricio', PIN, 'pin_maritime', 'pins', 'pin sylvestre'),
    chene_rouvre: chene,
    chene_pedoncule: chene,
    chataignier: essence('chataignier', HETRE, 'chene', 'chene_chataignier', 'châtaignier'),
    frene: essence('frene', HETRE, 'chene', 'chene_chataignier', 'chêne'),
    hetre: essence('hetre', HETRE, 'hetre', 'hetre_peuplier', 'hêtre'),
    peuplier: essence('peuplier', PEUPLIER, 'hetre', 'hetre_peuplier', 'peuplier'),
    chene_pubescent: nonScie,
    charme: nonScie,
    autres_feuillus: nonScie,
  },
  diametre_exploitabilite_cm: {
    chene_rouvre: 55, chene_pedoncule: 55, chene_pubescent: 40, hetre: 50, frene: 50, chataignier: 30, charme: 40, autres_feuillus: 40,
    peuplier: 35, douglas: 50, epicea: 50, sapin: 50, meleze: 50, autres_resineux: 50, pin_laricio: 50, autres_pins: 50, pin_maritime: 45, pin_sylvestre: 40,
  },
  age_coupe_taillis_ans: 30,
  rythme_coupe_unites_5_ans: { A3: 0.8, A4: 0.8, publique: 0.8 },
  part_vente_en_seance: { A1: 0, A2: 0, A3: 1, A4: 1, publique: 0.46 },
  calendrier_seances: { mois_des_grandes: [4, 10], jour_de_la_semaine: 1, publication_jours: 30 },
  diametre_min_sciage_cm: { resineux: 20, feuillus: 30 },
  prix_bois_industrie_t: 41.7,
  marge_equipes_etf: 0.2,
  pente_cable_pct: 30,
};

// Dix valeurs réelles sont privées et absentes du dépôt public. Celles-ci sont des nombres
// ronds inventés pour l'essai ; elles ne décrivent aucune scierie.
const REMPLACENT_LES_VALEURS_PRIVEES = {
  profil_hebdomadaire: { '0': 1, '1': 1, '2': 1, '3': 1, '4': 1, '5': 0, '6': 0 },
  catalogue_lignes: { grande_canter: { debit_ligne_m3_jour: 1000 }, moyenne: { debit_ligne_m3_jour: 200 }, petite_ruban: { debit_ligne_m3_jour: 50 } },
  jours_travailles_an: 200,
  rendement_parc: 0.95,
  capacite_stock_entree_jours: 5,
  capacite_boxes_jours: 5,
  variabilite_debit_semaine: 0.05,
  duree_hiver_jours: [30, 60],
  mois_ralentissement: [1, 2],
};

export function parametresDEssai(p: Parametres): Parametres {
  return { version: `${p.version}+essai`, valeurs: { ...p.valeurs, ...PROPOSITIONS_R21, ...REMPLACENT_LES_VALEURS_PRIVEES } };
}
