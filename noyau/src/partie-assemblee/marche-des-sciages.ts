// Le prix des sciages (D-0289 P4, D-0293 P3) : une famille que les scieries du bassin
// produisent trop peu pour la demande monte, une famille trop produite baisse.
//
// La demande vaut la production de départ, multipliée par un cycle de huit ans et par la saison ; elle baisse
// quand le prix monte (D-0313 P4). Des sciages importés empêchent le prix de monter sans fin
// (D-0317 P2 a), et l'extérieur du bassin en prend autant qu'on lui en offre, un peu moins cher
// (D-0321 P3).

import type { Centimes } from '../argent/argent';
import { prixDeVenteDesSciagesALExterieur } from '../marche/exterieur';
import { creerPrixDesProduits, demandeDeSciagesApresPrix, prixAvecImportations, sciagesImportes, type FamilleDeSciage } from '../marche/prix-des-produits';
import { indiceDeDepartDuSec, prixDuVertVenduAuSecheur } from '../marche/sechage';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { versM3 } from '../foret/grandeurs';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { facteurSaisonnierDeLaDemande, type SaisonnaliteDeLaDemande } from '../scierie/carnet';
import { positionDansLAnnee } from '../temps/calendrier';
import { composer, coupePossible } from './coupes';
import type { BoisScie, Monde } from './monde';
import type { QualiteSciable } from './valeurs';

export type ParFamille = Partial<Record<FamilleDeSciage, number>>;

export interface EtatDesSciages {
  // Prix d'aujourd'hui rapporté au prix de référence de la famille.
  indices: ParFamille;
  // Sciages sortis des scieries depuis le début du mois, en m³.
  produitCeMois: ParFamille;
  // Ce que le marché prend chaque mois, hors cycle ; null tant que la première année, celle
  // des bots seuls, n'est pas finie : c'est elle qui dit la production de départ.
  demandeDuMois: ParFamille | null;
  // Sciages venus d'ailleurs depuis le début de la partie, en m³.
  importes: ParFamille;
  // Sciages vendus hors du bassin depuis le début de la partie, en m³.
  exportes: ParFamille;
}

export const AUCUN_SCIAGE: EtatDesSciages = { indices: {}, produitCeMois: {}, demandeDuMois: null, importes: {}, exportes: {} };

const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

export interface DeboucheDuSciage {
  // Ce que vaut un sciage à la sortie de la ligne, séchage déduit s'il se vend sec : c'est aussi ce
  // qu'un sécheur du dehors en donne vert (D-0352 P3).
  prixM3: Centimes;
  // Ce que paie l'acheteur, du sec ou du vert selon la famille.
  prixDeVenteM3: Centimes;
  horsDuBassin: boolean;
}

// D-0352 P2 : au départ, le sec vaut le vert plus ce que sécher coûte.
export const prixDeReferenceDuProduit = ({ prixSciagesM3, seVendSec, sechage }: BoisScie, qualite: QualiteSciable): Centimes =>
  (seVendSec[qualite] ? indiceDeDepartDuSec(prixSciagesM3[qualite], sechage.energieM3, sechage.sechoirM3) : prixSciagesM3[qualite]);

export function ajouterALaFamille(parFamille: ParFamille, famille: FamilleDeSciage, volumeM3: number): ParFamille {
  return { ...parFamille, [famille]: (parFamille[famille] ?? 0) + volumeM3 };
}

export function creerMarcheDesSciages(monde: () => Monde, p: Parametres) {
  const { variationDeLIndiceDesSciages } = creerPrixDesProduits(p);
  const { periode_ans: periodeAns, amplitude } = lireTable(p, 'cycle_demande_sciages');

  const elasticite = lireNombre(p, 'elasticite_demande_sciages');
  const ecartPrixImport = lireNombre(p, 'ecart_prix_import');
  const ecartExport = lireNombre(p, 'ecart_prix_export_sciages');

  const saisons = lireTable(p, 'saisonnalite_demande_sciages') as unknown as SaisonnaliteDeLaDemande;

  // Le cycle part de sa moyenne et monte d'abord. En ligne droite d'un extrême à l'autre.
  function cycle(jour: number): number {
    const phase = (jour / (periodeAns * JOURS_PAR_AN)) % 1;
    const QUART = 0.25; // constante : quart de cycle, de la moyenne au sommet
    const ecart = phase < QUART ? phase / QUART : phase < 1 - QUART ? 2 - phase / QUART : phase / QUART - 1 / QUART; // constante : triangle entre -1 et 1
    return 1 + amplitude * ecart;
  }

  function mesurerLaDemande(sciages: EtatDesSciages, jour: number): EtatDesSciages {
    if (jour < JOURS_PAR_AN) return sciages;
    const demandeDuMois = Object.fromEntries(Object.entries(sciages.produitCeMois).map(([famille, volume]) => [famille, volume / MOIS_PAR_AN]));
    return { ...sciages, indices: {}, produitCeMois: {}, demandeDuMois };
  }

  return {
    // Une scierie vend là où le sciage se paie le mieux ; à prix égal, dans le bassin.
    debouche(scie: BoisScie, qualite: QualiteSciable, { indices }: EtatDesSciages): DeboucheDuSciage {
      const reference = prixDeReferenceDuProduit(scie, qualite);
      const dansLeBassin = reference * (indices[scie.familles[qualite]] ?? 1);
      const dehors = prixDeVenteDesSciagesALExterieur(reference, ecartExport);
      const horsDuBassin = dehors > dansLeBassin;
      const prixDeVenteM3 = horsDuBassin ? dehors : dansLeBassin;
      const prixM3 = scie.seVendSec[qualite] ? prixDuVertVenduAuSecheur(prixDeVenteM3, scie.sechage.energieM3, scie.sechage.sechoirM3) : prixDeVenteM3;
      return { prixM3, prixDeVenteM3, horsDuBassin };
    },

    cloreLeMois(sciages: EtatDesSciages, jour: number): EtatDesSciages {
      const { indices, produitCeMois, demandeDuMois } = sciages;
      if (demandeDuMois === null) return mesurerLaDemande(sciages, jour);
      let { importes } = sciages;
      // D-0338 : la saison du mois qui se ferme.
      const saison = facteurSaisonnierDeLaDemande(positionDansLAnnee(jour - 1).mois, saisons);
      const suivants = Object.entries(demandeDuMois).map(([nom, base]) => {
        const famille = nom as FamilleDeSciage;
        const indice = indices[famille] ?? 1;
        const demande = demandeDeSciagesApresPrix(base * cycle(jour) * saison, indice, 1, elasticite);
        const nonServie = demande - (produitCeMois[famille] ?? 0);
        const sansImportations = indice * (1 + variationDeLIndiceDesSciages(nonServie / demande));
        importes = ajouterALaFamille(importes, famille, sciagesImportes(sansImportations, 1, ecartPrixImport, Math.max(0, nonServie)));
        return [famille, prixAvecImportations(sansImportations, 1, ecartPrixImport)];
      });
      return { ...sciages, indices: Object.fromEntries(suivants), produitCeMois: {}, importes };
    },
  };
}
