// Ce que vaut une scierie d'occasion, et comment son bot la négocie (D-0234, D-0256, D-0257).

import { depuisEuros, type Centimes } from '../argent/argent';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import { espoirVendeur } from '../bots/marche-des-forets';
import { dureesDepuis, entretienAvecLAge, prixDOccasion, valeurComptable } from '../economie/actifs';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { Scierie } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerValeurDesScieries(p: Parametres) {
  const duree = dureesDepuis(p).ligne_scierie;
  const prix = lireTable(p, 'prix_achat_neuf');
  const ecartEspoir = lireNombre(p, 'ecart_espoir');
  const remiseMax = lireNombre(p, 'remise_max_scierie');
  const decote = lireNombre(p, 'decote_occasion');
  const hausse = lireNombre(p, 'hausse_entretien_vieillesse');
  // R-37 : l'âge des scieries au départ n'est pas donné ; toutes sont neuves le premier jour.
  const age = (jour: number) => jour / JOURS_PAR_AN;

  const comptable = ({ ligne }: Scierie, jour: number): Centimes => valeurComptable(depuisEuros(valeurDeLaTable(prix, ligne, 'prix_achat_neuf')), duree, age(jour));

  return {
    comptable,
    prixDemande: (scierie: Scierie, jour: number): Centimes => espoirVendeur(comptable(scierie, jour), ecartEspoir),
    // D-0234 A3 : ce qu'en donne l'acheteur d'occasion, sans discuter.
    rachatImmediat: (scierie: Scierie, jour: number): Centimes => prixDOccasion(comptable(scierie, jour), decote),
    entretienDuMois: ({ entretienMensuel }: Scierie, jour: number): Centimes => entretienAvecLAge(entretienMensuel, duree, age(jour), hausse),
    // Rien ne presse son vendeur : aucune règle ne dit quand un scieur veut vendre (R-37).
    position(scierie: Scierie, jour: number, caractere: number): Position {
      const estimation = comptable(scierie, jour);
      return { espoir: espoirVendeur(estimation, ecartEspoir), limite: limiteProprietaire(estimation, remiseMax, 0), urgence: 0, caractere };
    },
  };
}
