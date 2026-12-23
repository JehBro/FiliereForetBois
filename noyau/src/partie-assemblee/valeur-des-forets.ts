// Ce que vaut une forêt (D-0290 P3) et comment son vendeur négocie (D-0224 V3 et V4).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { espoirVendeur, estimation, urgenceVendeur, type ParametresMarcheDesForets } from '../bots/marche-des-forets';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import type { VolumeParHa } from '../foret/grandeurs';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { composer, estimer } from './coupes';
import type { Monde } from './monde';
import type { Annonce } from './proprietes';

const M2_PAR_HA = 10_000; // constante : unité de surface
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const MILIEU_DE_LA_PLAGE = 0.5; // constante : coût d'exploitation moyen, faute de chantier précis

export function creerValeurDesForets(monde: () => Monde, p: Parametres) {
  const frais = lireTable(p, 'frais_acquisition_foret');
  const parametres: Pick<ParametresMarcheDesForets, 'urgenceMutation' | 'delaiVenteMutationAnnees'> = {
    urgenceMutation: lireNombre(p, 'urgence_mutation'),
    delaiVenteMutationAnnees: lireNombre(p, 'delai_vente_mutation_ans'),
  };
  // S-0160 : la seule région à part, l'Ouest, n'est pas une région du jeu.
  const prixMoyenHa = depuisEuros(lireTable(p, 'prix_fonds_ha').france);
  const plancherHa = depuisEuros(lireNombre(p, 'plancher_sol_nu_ha'));
  const ecartEspoir = lireNombre(p, 'ecart_espoir');
  const remiseMax = lireNombre(p, 'remise_max_proprietaire');

  // R-31 : le bois sur pied compte pour ce qu'il vaut aujourd'hui. Sa valeur d'avenir
  // (D-0224 V1) demande le calendrier des coupes futures, que le jeu n'a pas encore.
  function valeurDuBois(unite: UniteForestiere, rang: number, indices: Record<string, Centimes>, volumes: VolumeParHa[] = unite.peuplement.volumeParClasse): Centimes {
    const { terrain, desserte } = monde().unites[rang];
    const exploitationM3 = Math.round(monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte) * CENTIMES_PAR_EURO);
    return estimer({ composants: composer(volumes, unite, monde()), exploitationM3 }, indices, monde());
  }

  return {
    valeurDuBois,

    valeurMoyenneDuBoisHa(unites: UniteForestiere[], indices: Record<string, Centimes>): Centimes {
      let [valeur, surfaceM2] = [0, 0];
      unites.forEach((unite, rang) => {
        valeur += valeurDuBois(unite, rang, indices);
        surfaceM2 += unite.surfaceM2;
      });
      return Math.max(1, Math.round((valeur * M2_PAR_HA) / surfaceM2));
    },

    valeurDeLaForet(valeurDuBoisEstimee: Centimes, surfaceM2: number, valeurMoyenneHa: Centimes): Centimes {
      const surfaceHa = surfaceM2 / M2_PAR_HA;
      return estimation(prixMoyenHa, surfaceHa, valeurDuBoisEstimee / surfaceHa, valeurMoyenneHa, plancherHa);
    },

    fraisDeLAcheteur: (prix: Centimes): Centimes => Object.values(frais).reduce((s, taux) => s + appliquerTaux(prix, tauxEnDixMilliemes(taux)), 0),
    fraisDuVendeur: (prix: Centimes): Centimes => appliquerTaux(prix, tauxEnDixMilliemes(lireNombre(p, 'frais_vente_pct'))),

    // Le prix affiché est l'espoir du vendeur ; ce dont il se contenterait reste caché.
    prixDemande: (annonce: Annonce): Centimes => espoirVendeur(annonce.estimation, ecartEspoir),

    position(annonce: Annonce, jour: number, caractere: number): Position {
      const urgence = urgenceVendeur('evenement_de_vie', (jour - annonce.depuis) / JOURS_PAR_AN, { ...parametres } as ParametresMarcheDesForets);
      return { espoir: espoirVendeur(annonce.estimation, ecartEspoir), limite: limiteProprietaire(annonce.estimation, remiseMax, urgence), urgence, caractere };
    },
  };
}
