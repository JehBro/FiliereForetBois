// L'argent d'un scénario daté (D-0214 K1, D-0369 P1) : ses prix sont ceux de son année, et ses coûts
// sont ramenés à cette année dans le même rapport. Les marges restent celles d'aujourd'hui, sinon les
// scieries perdent de l'argent sur chaque mètre cube et ferment avant l'arrivée du joueur (R-84).

import { lireTable, type Parametres } from '../parametres';
import { coutDuScenarioHistorique, prixDeDepart, type FichierDePartie } from '../scenarios/scenarios';

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
// Certains coûts unitaires ne font que quelques centimes : on les garde au dix-millième d'euro.
const PRECISION_DES_COUTS = 10_000; // constante : dix-millièmes d'euro

const REFERENCE = 'essence de référence';
const TABLES_DE_PRIX = ['prix_reference_sur_pied', 'prix_reference_sciages', 'prix_reference_connexes'];
const PRIX_SEULS = ['prix_bois_industrie_t', 'prix_reference_chutes_scierie'];

// Tout ce que ces paramètres contiennent est en euros.
const COUTS = [
  'cotisation_dfci', 'impot_forfaitaire_ha', 'location_chasse_ha',
  'amende_old_m2', 'amende_coupe_illicite', 'amende_defrichement_m2', 'penalite_non_reconstitution',
  'cout_cloture_gibier', 'cout_protection_individuelle', 'cout_plantation_ha', 'cout_degagement_ha', 'cout_debroussaillement',
  'cout_abattage_debardage', 'cout_organisation_exploitation', 'cout_martelage_m3', 'cout_salarial', 'entretien_cheval_an',
  'cout_fixe_voyage', 'cout_km', 'cout_km_au_dela', 'cout_reception_m3', 'cout_empotage', 'cout_conteneur_vide',
  'cout_arrosage', 'cout_depot_sec', 'cout_surveillance', 'cout_manutention_depot', 'cout_empierrement_m2',
  'cout_transformation_m3', 'cout_energie_sechage_m3', 'cout_evacuation_connexes',
  'cout_psg', 'cout_avenant_psg', 'cout_expertise_fixe', 'cout_expertise_ha', 'cout_mise_a_jour_expertise_ha',
  'cout_certification_gestion', 'cout_certification_structure_an', 'cout_audit_chaine_controle',
  'prix_achat_neuf', 'prix_carte', 'credit_initial',
  'prix_fonds_ha', 'plancher_sol_nu_ha', 'fourchette_prix_forets_ha', 'prix_foncier_agricole_ha', 'prix_foncier_zone_activite_m2',
];

// Ceux-ci mêlent des euros et autre chose : seuls ces champs sont en euros.
const CHAMPS_EN_EUROS: Record<string, string[]> = {
  niveaux_desserte: ['cout_m'],
  frais_garderie: ['par_ha'],
  taux_impot_societes: ['plafond_reduit'],
  report_deficits: ['plafond_annuel_euros'],
  // Le taux variable s'applique au chiffre d'affaires, déjà ramené.
  bareme_contribution_chaine_controle: ['ca_min_meur', 'ca_max_meur', 'base_eur'],
};

type Conversion = (euros: number) => number;

// `champs` absent : tout ce que contient la valeur est en euros.
function ramener(valeur: unknown, convertir: Conversion, champs?: string[]): unknown {
  if (typeof valeur === 'number') return champs === undefined ? convertir(valeur) : valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => ramener(v, convertir, champs));
  if (typeof valeur !== 'object' || valeur === null) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([nom, v]) => [nom, ramener(v, convertir, champs?.includes(nom) ? undefined : champs)]));
}

// Les capitaux garantis servent de clés à la grille ; on les garde en euros entiers.
const ramenerLaGrille = (grille: Record<string, Record<string, number>>, convertir: Conversion): Record<string, Record<string, number>> =>
  Object.fromEntries(Object.entries(grille).map(([formule, primes]) => [formule,
    Object.fromEntries(Object.entries(primes).map(([capital, prime]) => [String(Math.round(convertir(Number(capital)))), convertir(prime)]))]));

export function parametresDuScenario(fichier: FichierDePartie, p: Parametres): Parametres {
  const valeurs: Record<string, unknown> = { ...p.valeurs, annee_affichee_depart: fichier.anneeAfficheeDepart };
  // Un scénario récent se joue aux prix d'aujourd'hui (D-0217 n'en donne pas d'autres).
  if (!('prixDeReferenceM3' in fichier)) return { ...p, valeurs };
  const prixAujourdhui = lireTable(p, 'prix_reference_sur_pied')[fichier.essenceDeReference] * CENTIMES_PAR_EURO;
  const coutRamene: Conversion = (euros) => coutDuScenarioHistorique(euros * PRECISION_DES_COUTS, fichier.prixDeReferenceM3, prixAujourdhui) / PRECISION_DES_COUTS;
  // Les autres prix gardent leur rapport d'aujourd'hui à l'essence de référence.
  const convertirLesPrix = (prix: Record<string, number>): Record<string, number> => {
    const centimes = Object.fromEntries(Object.entries(prix).map(([produit, euros]) => [produit, euros * CENTIMES_PAR_EURO]));
    const { [REFERENCE]: _, ...deDepart } = prixDeDepart({ ...centimes, [REFERENCE]: prixAujourdhui }, REFERENCE, fichier.prixDeReferenceM3);
    return Object.fromEntries(Object.entries(deDepart).map(([produit, valeur]) => [produit, valeur / CENTIMES_PAR_EURO]));
  };
  // Une valeur privée peut manquer sur ce poste : elle manquera à sa lecture, comme en partie ordinaire.
  const remplacer = (nom: string, conversion: (valeur: unknown) => unknown) => {
    if (nom in valeurs) valeurs[nom] = conversion(valeurs[nom]);
  };
  for (const nom of TABLES_DE_PRIX) remplacer(nom, (prix) => convertirLesPrix(prix as Record<string, number>));
  for (const nom of PRIX_SEULS) remplacer(nom, (prix) => convertirLesPrix({ prix: prix as number }).prix);
  for (const nom of COUTS) remplacer(nom, (cout) => ramener(cout, coutRamene));
  for (const [nom, champs] of Object.entries(CHAMPS_EN_EUROS)) remplacer(nom, (table) => ramener(table, coutRamene, champs));
  remplacer('grille_prime_assurance', (grille) => ramenerLaGrille(grille as Record<string, Record<string, number>>, coutRamene));
  return { ...p, valeurs };
}
