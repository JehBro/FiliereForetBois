// Ce que le joueur voit de ses camions, de leur semaine et de leurs voyages (V19, D-0272).

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { jourDeLaSemaine, premierJourDuMois } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { JOURS_PAR_SEMAINE, MODULE_DE_LA_FLOTTE, offreDeCapacite, prixDuCamion, type Course, type EtatDeLaFlotte, type OffreDeCapacite } from './flotte-du-joueur';
import { creerMateriel } from './materiel-du-joueur';
import type { Monde } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';

export interface CamionVu<Date = number> {
  id: number;
  acheteLe: Date;
  prixCentimes: Centimes;
  valeurComptableCentimes: Centimes;
  entretienMensuelCentimes: Centimes;
  // Ce qu'en donne l'acheteur d'occasion (D-0326 P5).
  reventeCentimes: Centimes;
}

// Du lundi au dimanche ; un jour à venir n'a pas encore de voyages.
export interface SemaineDeVoyages<Date = number> {
  lundi: Date;
  jours: { jour: Date; aVenir: boolean; parCamion: { camion: number; vendus: number; pourMoi: number }[] }[];
}

export interface BilanDesVoyages<Date = number> {
  mois: Date;
  voyagesVendus: number;
  recetteCentimes: Centimes;
  coutDesVoyagesVendusCentimes: Centimes;
  voyagesPourMoi: number;
  coutDeMesVoyagesCentimes: Centimes;
}

export interface ClientDeLaFlotte<Date = number> {
  // Rang de la scierie servie.
  scierie: number;
  voyages: number;
  recetteCentimes: Centimes;
  dernierLe: Date;
}

export interface VueDeLaFlotte<Date = number> {
  jour: Date;
  camions: CamionVu<Date>[];
  // La semaine passée, puis celle en cours.
  semaines: SemaineDeVoyages<Date>[];
  offre: OffreDeCapacite;
  // Sur la mémoire de relation (D-0222), du plus servi au moins servi.
  clients: ClientDeLaFlotte<Date>[];
  memoireSemaines: number;
  // Le mois en cours, puis le précédent.
  bilans: BilanDesVoyages<Date>[];
  neuf: { prixCentimes: Centimes; entretienMensuelCentimes: Centimes; pretMaximumCentimes: Centimes };
  dureeDuPretAnnees: [min: number, max: number];
  tarif: { fixeCentimes: Centimes; parKmCentimes: Centimes; palierKm: number; parKmAuDelaCentimes: Centimes; partVariable: number };
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

const somme = (courses: Course[], valeur: (c: Course) => number) => courses.reduce((s, c) => s + valeur(c), 0);

export function creerVueDeLaFlotte(monde: () => Monde, p: Parametres) {
  const materiel = creerMateriel(p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const prix = prixDuCamion(p);
  const memoireSemaines = lireNombre(p, 'memoire_relation_transport_semaines');

  function semaine({ camions, courses }: EtatDeLaFlotte, lundi: number, aujourdhui: number): SemaineDeVoyages {
    const { joueur } = monde();
    const jours = Array.from({ length: JOURS_PAR_SEMAINE }, (_, rang) => {
      const jour = lundi + rang;
      const parCamion = camions.map(({ id }) => {
        const siennes = courses.filter((c) => c.jour === jour && c.camion === id);
        return { camion: id, vendus: somme(siennes.filter((c) => c.client !== joueur), (c) => c.voyages), pourMoi: somme(siennes.filter((c) => c.client === joueur), (c) => c.voyages) };
      });
      return { jour, aVenir: jour > aujourdhui, parCamion };
    });
    return { lundi, jours };
  }

  function bilan(courses: Course[], mois: number, avant: number): BilanDesVoyages {
    const duMois = courses.filter((c) => c.jour >= mois && c.jour < avant);
    const vendues = duMois.filter((c) => c.client !== monde().joueur);
    const pourMoi = duMois.filter((c) => c.client === monde().joueur);
    return {
      mois,
      voyagesVendus: somme(vendues, (c) => c.voyages),
      recetteCentimes: somme(vendues, (c) => c.recette),
      coutDesVoyagesVendusCentimes: somme(vendues, (c) => c.cout),
      voyagesPourMoi: somme(pourMoi, (c) => c.voyages),
      coutDeMesVoyagesCentimes: somme(pourMoi, (c) => c.cout),
    };
  }

  function clients(courses: Course[]): ClientDeLaFlotte[] {
    const parClient = new Map<string, Course[]>();
    for (const course of courses.filter((c) => c.client !== monde().joueur)) parClient.set(course.client, [...(parClient.get(course.client) ?? []), course]);
    return [...parClient]
      .map(([client, siennes]) => ({
        scierie: monde().scieries.find((s) => s.id === client)!.rang,
        voyages: somme(siennes, (c) => c.voyages),
        recetteCentimes: somme(siennes, (c) => c.recette),
        dernierLe: siennes[siennes.length - 1].jour,
      }))
      .sort((a, b) => b.voyages - a.voyages || a.scierie - b.scierie);
  }

  return function vueDeLaFlotte(etat: EtatPartie): VueDeLaFlotte {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const jour = etat.jourCourant;
    const flotte = lire<EtatDeLaFlotte>(MODULE_DE_LA_FLOTTE);
    const lundi = jour - jourDeLaSemaine(jour, p);
    const mois = premierJourDuMois(jour);
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    const pretMaximum = enRetard ? 0 : Math.min(prix, patrimoine.capaciteDEmprunt(lire, jour, prix));
    const { partFixeCentimes, partParKmCentimes, palierKm, partParKmAuDelaCentimes } = monde().coutVoyage;
    return {
      jour,
      camions: flotte.camions.map((c) => ({ id: c.id, acheteLe: c.acheteLe, prixCentimes: c.prixUnitaire, valeurComptableCentimes: materiel.comptable(c, jour), entretienMensuelCentimes: materiel.entretienDuBien(c, jour), reventeCentimes: materiel.prixDOccasion(c, jour) })),
      semaines: [semaine(flotte, lundi - JOURS_PAR_SEMAINE, jour), semaine(flotte, lundi, jour)],
      offre: offreDeCapacite(lire, monde().joueur, p),
      clients: clients(flotte.courses),
      memoireSemaines,
      bilans: [bilan(flotte.courses, mois, jour + 1), bilan(flotte.courses, premierJourDuMois(Math.max(0, mois - 1)), mois)],
      neuf: {
        prixCentimes: prix,
        entretienMensuelCentimes: materiel.entretienDuBien({ actif: 'camion', nombre: 1, acheteLe: jour, prixUnitaire: prix }, jour),
        pretMaximumCentimes: Math.floor(pretMaximum / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO,
      },
      dureeDuPretAnnees: laBanque(p).duree_ans,
      tarif: { fixeCentimes: partFixeCentimes, parKmCentimes: partParKmCentimes, palierKm: palierKm!, parKmAuDelaCentimes: partParKmAuDelaCentimes!, partVariable: lireNombre(p, 'part_variable_camion_propre') },
    };
  };
}
