// Ce que vaut une scierie d'occasion, ce que son âge lui coûte, et comment son bot la négocie
// (D-0234, D-0256, D-0257, D-0315, D-0316 P1).

import { depuisEuros, type Centimes } from '../argent/argent';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import { espoirVendeur } from '../bots/marche-des-forets';
import { dureesDepuis, entretienAvecLAge, partDeCadenceAvecLAge, valeurComptable } from '../economie/actifs';
import type { Volume } from '../foret/grandeurs';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { MODULE_DU_PARC, type EtatDuParc } from './exploitants';
import type { Scierie } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerValeurDesScieries(p: Parametres) {
  const duree = dureesDepuis(p).ligne_scierie;
  const prix = lireTable(p, 'prix_achat_neuf');
  const ecartEspoir = lireNombre(p, 'ecart_espoir');
  const remiseMax = lireNombre(p, 'remise_max_scierie');
  const hausse = lireNombre(p, 'hausse_entretien_vieillesse');
  const plafondHausse = lireNombre(p, 'plafond_hausse_entretien');
  const baisse = lireNombre(p, 'baisse_cadence_vieillesse');
  const plafondBaisse = lireNombre(p, 'plafond_baisse_cadence');

  const age = ({ rang }: Scierie, jour: number, lire: LireModule): number => (jour - lire<EtatDuParc>(MODULE_DU_PARC).lignes[rang].enServiceLe) / JOURS_PAR_AN;
  const prixNeuf = ({ ligne }: Scierie): Centimes => depuisEuros(valeurDeLaTable(prix, ligne, 'prix_achat_neuf'));
  const comptable = (scierie: Scierie, jour: number, lire: LireModule): Centimes => valeurComptable(prixNeuf(scierie), duree, age(scierie, jour, lire));
  const partDeCadence = (scierie: Scierie, jour: number, lire: LireModule): number => partDeCadenceAvecLAge(duree, age(scierie, jour, lire), baisse, plafondBaisse);

  return {
    age,
    prixNeuf,
    comptable,
    partDeCadence,
    dureeDAmortissement: duree,
    prixDemande: (scierie: Scierie, jour: number, lire: LireModule): Centimes => espoirVendeur(comptable(scierie, jour, lire), ecartEspoir),
    entretienDuMois: (scierie: Scierie, jour: number, lire: LireModule): Centimes => entretienAvecLAge(scierie.entretienMensuel, duree, age(scierie, jour, lire), hausse, plafondHausse),
    capaciteJour: (scierie: Scierie, jour: number, lire: LireModule): Volume => Math.round(scierie.capaciteJour * partDeCadence(scierie, jour, lire)),
    consommationJour: (scierie: Scierie, jour: number, lire: LireModule): Volume => Math.round(scierie.consommationJour * partDeCadence(scierie, jour, lire)),
    // Rien ne presse son vendeur : toutes sont à vendre à tout moment (D-0314 P2).
    position(scierie: Scierie, jour: number, caractere: number, lire: LireModule): Position {
      const estimation = comptable(scierie, jour, lire);
      return { espoir: espoirVendeur(estimation, ecartEspoir), limite: limiteProprietaire(estimation, remiseMax, 0), urgence: 0, caractere };
    },
  };
}
