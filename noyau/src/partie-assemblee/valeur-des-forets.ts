// Ce que vaut une forêt (D-0303) et comment son vendeur négocie (D-0224 V3 et V4).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { espoirVendeur, estimation, urgenceVendeur, type ParametresMarcheDesForets } from '../bots/marche-des-forets';
import { limiteProprietaire } from '../bots/limites';
import type { Position } from '../bots/moule';
import { valeurDeConsommationNette } from '../marche/forets';
import type { VolumeParHa } from '../foret/grandeurs';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { categorieDeForet } from './classe-de-foret';
import { composer, coutDeRenouvellement, estimer, type Composant } from './coupes';
import type { Monde } from './monde';
import { dansLaFenetre } from '../economie/valeur';
import type { Annonce, VenteDeForet } from './proprietes';
import type { Archetype } from './valeurs';
import { creerValeurDAvenir } from './valeur-d-avenir';

const M2_PAR_HA = 10_000; // constante : unité de surface
const AUCUNE_AIDE = 0; // constante : D-0348 P1, rien après une coupe ordinaire
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
export const MILIEU_DE_LA_PLAGE = 0.5; // constante : coût d'exploitation moyen, faute de chantier précis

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
  const fraisVentePct = lireNombre(p, 'frais_vente_pct');

  // D-0308 P5 : le joueur et les propriétaires publics comptent comme les investisseurs.
  const tauxDe = (archetype: Archetype | 'joueur') =>
    valeurDeLaTable(taux, archetype === 'joueur' || archetype === 'publique' ? 'A4' : archetype, 'taux_actualisation');

  // D-0303 P2 : chaque produit à son prix, celui du sciage pour ce que D-0288 P7 destine au sciage.
  function valeurDuBois(unite: UniteForestiere, rang: number, indices: Record<string, Centimes>, volumes: VolumeParHa[] = unite.peuplement.volumeParClasse): Centimes {
    return valeurDesComposants(composer(volumes, unite, monde()), rang, indices);
  }

  function valeurDesComposants(composants: Composant[], rang: number, indices: Record<string, Centimes>): Centimes {
    const { terrain, desserte } = monde().unites[rang];
    const exploitationM3 = Math.round(monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte) * CENTIMES_PAR_EURO);
    return estimer({ composants, exploitationM3 }, indices, monde());
  }

  const dureeMoyenneJours = lireNombre(p, 'duree_moyenne_valorisation_ans') * JOURS_PAR_AN;

  // `erreur` : rapport entre ce que l'acteur croit voir et le bois vrai.
  function valeurDeLaForet(unite: UniteForestiere, rang: number, indices: Record<string, Centimes>, acteur: Archetype | 'joueur', erreur = 1): Centimes {
    const surfaceHa = unite.surfaceM2 / M2_PAR_HA;
    const plantationHa = coutDeRenouvellement(unite, monde()) / surfaceHa;
    // D-0313 P1. Une coupe future se compte de même : sinon, celle d'une forêt déjà mûre vaudrait
    // plus que la même coupe faite aujourd'hui.
    const valoriser = (prelevement: VolumeParHa[], onReplante: boolean) =>
      valeurDeConsommationNette(Math.round(valeurDuBois(unite, rang, indices, prelevement) * erreur), surfaceHa, onReplante ? plantationHa : 0, AUCUNE_AIDE, fraisVentePct);
    // Personne n'est obligé de couper à perte.
    const consommation = Math.max(0, valoriser(unite.peuplement.volumeParClasse, true));
    return estimation(solNuHa, surfaceHa, consommation, valeurDAvenir(unite, tauxDe(acteur), valoriser));
  }

  return {
    valeurDuBois,
    valeurDesComposants,
    dureeMoyenneJours,

    categorie: (unite: UniteForestiere, rang: number): string => categorieDeForet(unite, monde().unites[rang].classe, p),

    // D-0063 et D-0131 point 5 : le prix moyen à l'hectare des forêts de la même catégorie
    // vendues ces dernières années. null sans vente comparable.
    moyenneDesVentes(rang: number, categorie: string, ventes: VenteDeForet[], jour: number): Centimes | null {
      const comparables = ventes.filter((v) => v.categorie === categorie && dansLaFenetre(v.jour, jour, dureeMoyenneJours));
      if (comparables.length === 0) return null;
      const prixParM2 = comparables.reduce((s, v) => s + v.prix / monde().unites[v.unite].surfaceM2, 0) / comparables.length;
      return Math.round(prixParM2 * monde().unites[rang].surfaceM2);
    },

    valeurDeLaForet,
    valeurDuSolNu: (rang: number): Centimes => Math.round((solNuHa * monde().unites[rang].surfaceM2) / M2_PAR_HA),

    fraisDeLAcheteur: (prix: Centimes): Centimes => Object.values(frais).reduce((s, taux) => s + appliquerTaux(prix, tauxEnDixMilliemes(taux)), 0),
    fraisDuVendeur: (prix: Centimes): Centimes => appliquerTaux(prix, tauxEnDixMilliemes(lireNombre(p, 'frais_vente_pct'))),

    // Le prix affiché est l'espoir du vendeur ; ce dont il se contenterait reste caché.
    prixDemande: (annonce: Annonce): Centimes => annonce.prixMinimum ?? espoirVendeur(annonce.estimation, ecartEspoir),

    position(annonce: Annonce, jour: number, caractere: number): Position {
      if (annonce.prixMinimum !== undefined) return { espoir: annonce.prixMinimum, limite: annonce.prixMinimum, urgence: 0, caractere };
      const urgence = urgenceVendeur('evenement_de_vie', (jour - annonce.depuis) / JOURS_PAR_AN, { ...parametres } as ParametresMarcheDesForets);
      return { espoir: espoirVendeur(annonce.estimation, ecartEspoir), limite: limiteProprietaire(annonce.estimation, remiseMax, urgence), urgence, caractere };
    },
  };
}
