// Règles chiffrées de l'État et des sols, lues dans le fichier de paramètres :
// vol (D-0238, formes de D-0241 R8), régénération (D-0241 R6), amende de coupe
// illicite, débroussaillement et plan simple de gestion (D-0248), ornières et
// tassement (D-0246 P9).

import type { Centimes } from '../argent/argent';
import { lireEntier, lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { amendeCoupeIllicite, type AmendeCoupeIllicite } from './reglementation';

const CENTIMES_PAR_EURO = 100; // constante : D-0136, l'argent compte en centimes
const HECTARES_AU_PREMIER_TARIF = 2; // constante : D-0248 P1, nommé dans amende_coupe_illicite (par_ha_2_premiers)

// D-0241 R8, V1 : formes décidées sans nom de paramètre.
const ROUTE_SANS_EFFET_JUSQU_A_M = 200; // constante : D-0241 R8, facteur route 1 jusqu'à 200 m
const ROUTE_SANS_RISQUE_AU_DELA_M = 1000; // constante : D-0241 R8, facteur route nul à 1 km
const MOIS_D_ABSENCE = 12; // constante : D-0241 R8, propriétaire pas venu depuis 12 mois
const FACTEUR_ABSENCE = 2; // constante : D-0241 R8
// D-0241 R8, V3.
const DISTANCE_AU_BATI_ISOLE_M = 500; // constante : D-0241 R8, au-delà de 500 m du bâti
const FACTEUR_ISOLEMENT = 2; // constante : D-0241 R8
const FACTEUR_SURVEILLANCE = 0.3; // constante : D-0241 R8, × 0,3 sous surveillance

// D-0241 R6 : réussite = 1 − part abroutie ; un plant protégé réussit toujours.
export function reussiteDeLaRegeneration(partAbroutie: number, protegee: boolean): number {
  if (!(partAbroutie >= 0 && partAbroutie <= 1)) throw new RangeError(`part abroutie refusée : ${partAbroutie}`);
  return protegee ? 1 : 1 - partAbroutie;
}

// R09-13, D-0248 P1 : amende_coupe_illicite, en euros par hectare dans le fichier.
export function amendeDepuis(parametres: Parametres): AmendeCoupeIllicite {
  const t = lireTable(parametres, 'amende_coupe_illicite');
  return {
    parHaPremiersHectaresCentimes: valeurDeLaTable(t, 'par_ha_2_premiers', 'amende_coupe_illicite') * CENTIMES_PAR_EURO,
    nombrePremiersHectares: HECTARES_AU_PREMIER_TARIF,
    parHaAuDelaCentimes: valeurDeLaTable(t, 'par_ha_ensuite', 'amende_coupe_illicite') * CENTIMES_PAR_EURO,
  };
}

function enCentimes(euros: number): Centimes {
  return Math.round(euros * CENTIMES_PAR_EURO);
}

export function creerRegleDeLEtat(parametres: Parametres) {
  const amende = amendeDepuis(parametres);
  const debroussaillement = lireTable(parametres, 'cout_debroussaillement');
  const psg = lireTable(parametres, 'cout_psg');
  const dureePSG = lireEntier(parametres, 'duree_psg_ans');
  const orniere = lireTable(parametres, 'proba_orniere');
  const tassement = lireTable(parametres, 'perte_tassement');
  const volReseau = lireNombre(parametres, 'probabilite_vol_reseau');
  const volBordDeRoute = lireNombre(parametres, 'chance_vol_bord_route');

  return {
    amendeCoupeIllicite: (surfaceHa: number): Centimes => amendeCoupeIllicite(surfaceHa, amende),

    // D-0248 P5 : première mise aux normes, ou entretien annuel.
    coutDebroussaillementM2(premiereMiseAuxNormes: boolean): Centimes {
      const cle = premiereMiseAuxNormes ? 'premiere_fois_m2' : 'entretien_annuel_m2';
      return enCentimes(valeurDeLaTable(debroussaillement, cle, 'cout_debroussaillement'));
    },

    // D-0248 P6 : forfait plus un prix par hectare.
    coutPSG(surfaceHa: number): Centimes {
      const forfait = valeurDeLaTable(psg, 'forfait', 'cout_psg');
      const parHa = valeurDeLaTable(psg, 'par_ha', 'cout_psg');
      return enCentimes(forfait + parHa * surfaceHa);
    },

    dureePSGAnnees: (): number => dureePSG,

    // D-0246 P9 : chance plus forte sur sol engorgé en saison humide.
    chanceDOrniere(solEngorge: boolean, saisonHumide: boolean): number {
      const cle = solEngorge && saisonHumide ? 'sol_engorge_saison_humide' : 'autre';
      return valeurDeLaTable(orniere, cle, 'proba_orniere');
    },

    // D-0246 P9 : la part orniérée pousse moins vite pendant la durée du tassement.
    facteurTassement(anneesDepuisLeChantier: number): number {
      if (anneesDepuisLeChantier >= valeurDeLaTable(tassement, 'duree_ans', 'perte_tassement')) return 1;
      return 1 - valeurDeLaTable(tassement, 'perte_croissance', 'perte_tassement');
    },

    // D-0238 V1, D-0241 R8 : probabilite_vol_reseau × facteur route × facteur absence.
    chanceAnnuelleDeVolSurPied(parcelle: { distanceRouteM: number; moisDepuisLaDerniereVisite: number }): number {
      const absence = parcelle.moisDepuisLaDerniereVisite >= MOIS_D_ABSENCE ? FACTEUR_ABSENCE : 1;
      return volReseau * facteurRoute(parcelle.distanceRouteM) * absence;
    },

    // D-0238 V3, D-0241 R8 : chance_vol_bord_route × isolement × surveillance.
    chanceDeVolParSemaineEnBordDeRoute(distanceAuBatiM: number, surveillance: boolean): number {
      const isolement = distanceAuBatiM > DISTANCE_AU_BATI_ISOLE_M ? FACTEUR_ISOLEMENT : 1;
      return volBordDeRoute * isolement * (surveillance ? FACTEUR_SURVEILLANCE : 1);
    },
  };
}

// 1 jusqu'à 200 m d'une route, puis décroissance linéaire jusqu'à 0 à 1 km.
function facteurRoute(distanceRouteM: number): number {
  if (!(distanceRouteM >= 0)) throw new RangeError(`distance à la route refusée : ${distanceRouteM}`);
  if (distanceRouteM <= ROUTE_SANS_EFFET_JUSQU_A_M) return 1;
  if (distanceRouteM >= ROUTE_SANS_RISQUE_AU_DELA_M) return 0;
  return (ROUTE_SANS_RISQUE_AU_DELA_M - distanceRouteM) / (ROUTE_SANS_RISQUE_AU_DELA_M - ROUTE_SANS_EFFET_JUSQU_A_M);
}
