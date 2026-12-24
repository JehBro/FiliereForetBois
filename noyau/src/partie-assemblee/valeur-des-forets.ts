// Ce que vaut une forêt (D-0303) et comment son vendeur négocie (D-0224 V3 et V4).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { espoirVendeur, estimation, urgenceVendeur, type ParametresMarcheDesForets } from '../bots/marche-des-forets';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import type { VolumeParHa } from '../foret/grandeurs';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { categorieDeForet } from './classe-de-foret';
import { composer, estimer } from './coupes';
import type { Monde } from './monde';
import { valeurDUnActif } from '../economie/valeur';
import type { Annonce, VenteDeForet } from './proprietes';
import type { Archetype } from './valeurs';
import { creerValeurDAvenir } from './valeur-d-avenir';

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
  const solNuHa = depuisEuros(lireNombre(p, 'plancher_sol_nu_ha'));
  const ecartEspoir = lireNombre(p, 'ecart_espoir');
  const remiseMax = lireNombre(p, 'remise_max_proprietaire');

  const taux = lireTable(p, 'taux_actualisation');
  const valeurDAvenir = creerValeurDAvenir(monde, p);

  // Le joueur et les forêts publiques n'ont pas de taux dans le registre (R-33) : le leur est
  // celui de A3, le propriétaire qui suit un plan de gestion.
  const tauxDe = (archetype: Archetype | 'joueur') =>
    valeurDeLaTable(taux, archetype === 'joueur' || archetype === 'publique' ? 'A3' : archetype, 'taux_actualisation');

  // D-0303 P2 : chaque produit à son prix, celui du sciage pour ce que D-0288 P7 destine au sciage.
  function valeurDuBois(unite: UniteForestiere, rang: number, indices: Record<string, Centimes>, volumes: VolumeParHa[] = unite.peuplement.volumeParClasse): Centimes {
    const { terrain, desserte } = monde().unites[rang];
    const exploitationM3 = Math.round(monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte) * CENTIMES_PAR_EURO);
    return estimer({ composants: composer(volumes, unite, monde()), exploitationM3 }, indices, monde());
  }

  // S-0160 : la seule région à part, l'Ouest, n'est pas une région du jeu.
  const prixMoyenHa = depuisEuros(lireTable(p, 'prix_fonds_ha').france);
  const dureeMoyenneJours = lireNombre(p, 'duree_moyenne_valorisation_ans') * JOURS_PAR_AN;

  return {
    valeurDuBois,
    dureeMoyenneJours,

    categorie: (unite: UniteForestiere, rang: number): string => categorieDeForet(unite, monde().unites[rang].classe, p),

    // D-0063 et D-0131 point 5 : dans la valeur nette, un hectare vaut le prix moyen des forêts
    // de sa catégorie vendues ces dernières années ; sans vente, le prix publié. Le bois de la
    // parcelle n'y entre pas : le joueur n'apprend rien ici qu'une expertise lui vendrait.
    valeurDeMarche(unite: UniteForestiere, rang: number, ventes: VenteDeForet[], jour: number): Centimes {
      const { classe, surfaceM2 } = monde().unites[rang];
      const categorie = categorieDeForet(unite, classe, p);
      const parHa = ventes.filter((v) => v.categorie === categorie).map((v) => ({
        categorie,
        jour: v.jour,
        prixCentimes: (v.prix * M2_PAR_HA) / monde().unites[v.unite].surfaceM2,
        vendeur: 0,
        acheteur: 1,
      }));
      const valeurHa = valeurDUnActif({ id: rang, categorie }, parHa, jour, dureeMoyenneJours, { [categorie]: prixMoyenHa });
      return Math.round((valeurHa * surfaceM2) / M2_PAR_HA);
    },

    // `erreur` : rapport entre ce que l'acteur croit voir et le bois vrai.
    valeurDeLaForet(unite: UniteForestiere, rang: number, indices: Record<string, Centimes>, acteur: Archetype | 'joueur', erreur = 1): Centimes {
      const valoriser = (prelevement: VolumeParHa[]) => valeurDuBois(unite, rang, indices, prelevement);
      const consommation = valoriser(unite.peuplement.volumeParClasse);
      const avenir = valeurDAvenir(unite, tauxDe(acteur), valoriser);
      return estimation(solNuHa, unite.surfaceM2 / M2_PAR_HA, Math.round(consommation * erreur), Math.round(avenir * erreur));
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
