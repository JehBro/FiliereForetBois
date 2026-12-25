// Ce que le joueur possède pour travailler en forêt : des équipes, leurs machines et leurs
// salariés (D-0258). Prix, usure et charges de chaque mois.

import { creerEntretien, dureesDepuis, entretienAvecLAge, prixDOccasion, valeurComptable, type CategorieEntretenue } from '../economie/actifs';
import { coutDUnLicenciement, indemniteDeLicenciement, type BaremeDeLicenciement } from '../economie/licenciement';
import { creerCatalogue, type ActifDuCatalogue } from '../economie/catalogue';
import { depuisEuros, type Centimes } from '../argent/argent';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import type { Effectif, MembreDEquipe, TypeDEquipe } from '../recolte/equipes';
import type { TerrainDeRecolte } from '../recolte/valeurs';
import type { LireModule } from './commandes-de-foret';

export type Machine = Exclude<MembreDEquipe, 'salaries'>;
export type Materiel = Machine | 'camion';

export interface Bien {
  actif: Materiel;
  nombre: number;
  acheteLe: number;
  prixUnitaire: Centimes;
}

export interface EquipeDuJoueur {
  id: number;
  chaine: TypeDEquipe;
  materiel: (Bien & { actif: Machine })[];
  // Jour d'embauche de chaque salarié.
  embauches: number[];
}

export interface EtatDuMateriel {
  // Numéro de la dernière équipe montée : un numéro ne sert qu'une fois.
  derniereEquipe: number;
  equipes: EquipeDuJoueur[];
}

export const MODULE_DU_MATERIEL = 'materiel_du_joueur';

export const CHAINES_DU_JOUEUR: TypeDEquipe[] = ['mecanisee', 'manuelle', 'cable', 'cheval'];

export const equipesDuJoueur = (lire: LireModule): EquipeDuJoueur[] => lire<EtatDuMateriel>(MODULE_DU_MATERIEL).equipes;

// Le câble sert où les engins ne passent pas, et là seulement (D-0288 P9).
export const peutTravailler = (chaine: TypeDEquipe, terrain: TerrainDeRecolte): boolean => (chaine === 'cable') === (terrain === 'cable');

// Sous quel nom le fichier donne sa durée d'amortissement et son entretien.
export const categorieDuMateriel = (actif: Materiel) => (actif === 'cheval' || actif === 'equipement_bucheron' || actif === 'camion' ? actif : 'machine_chantier');

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerMateriel(p: Parametres) {
  const compositions = lireValeur(p, 'composition_equipe') as Record<TypeDEquipe, Effectif>;
  const catalogue = creerCatalogue(p);
  const durees = dureesDepuis(p);
  const { entretienAnnuel } = creerEntretien(p);
  const hausse = lireNombre(p, 'hausse_entretien_vieillesse');
  const plafondHausse = lireNombre(p, 'plafond_hausse_entretien');
  const salaireMensuel = depuisEuros(lireNombre(p, 'cout_salarial'));

  const decoteOccasion = lireNombre(p, 'decote_occasion');
  const bareme = lireValeur(p, 'indemnite_licenciement') as BaremeDeLicenciement;
  const preavisMois = lireNombre(p, 'preavis_licenciement_mois');

  const age = ({ acheteLe }: Bien, jour: number) => (jour - acheteLe) / JOURS_PAR_AN;

  function entretienDuBien(bien: Bien, jour: number): Centimes {
    const categorie = categorieDuMateriel(bien.actif);
    const deBase = categorie === 'cheval' ? catalogue.entretienAnnuelDuCheval() : entretienAnnuel(bien.prixUnitaire, categorie as CategorieEntretenue);
    // Le montant du cheval est fixe (D-0258) : son âge n'y change rien.
    const aLAge = categorie === 'cheval' ? deBase : entretienAvecLAge(deBase, durees[categorie], age(bien, jour), hausse, plafondHausse);
    return Math.round((aLAge * bien.nombre) / MOIS_PAR_AN);
  }

  const machinesDe = (chaine: TypeDEquipe): { actif: Machine; nombre: number; prixUnitaire: Centimes }[] =>
    Object.entries(compositions[chaine]).flatMap(([membre, nombre]) => (membre === 'salaries' ? [] : [{ actif: membre as Machine, nombre, prixUnitaire: catalogue.prixNeuf(membre as ActifDuCatalogue) }]));

  const comptable = (bien: Bien, jour: number): Centimes => bien.nombre * valeurComptable(bien.prixUnitaire, durees[categorieDuMateriel(bien.actif)], age(bien, jour));

  const occasion = (bien: Bien, jour: number): Centimes => prixDOccasion(comptable(bien, jour), decoteOccasion);
  const coutDuDepart = (embauche: number, jour: number): Centimes => {
    const anciennete = Math.floor(((jour - embauche) * MOIS_PAR_AN) / JOURS_PAR_AN);
    return coutDUnLicenciement(salaireMensuel, indemniteDeLicenciement(salaireMensuel, anciennete, bareme), preavisMois);
  };

  return {
    // D-0326 P5 : ce qu'en donne l'acheteur d'occasion, et ce que coûte le départ des salariés.
    prixDOccasion: occasion,
    prixDesMachines: ({ materiel }: EquipeDuJoueur, jour: number): Centimes => materiel.reduce((s, bien) => s + occasion(bien, jour), 0),
    coutDesLicenciements: ({ embauches }: EquipeDuJoueur, jour: number): Centimes => embauches.reduce((s, embauche) => s + coutDuDepart(embauche, jour), 0),
    salaireMensuel,
    machinesDe,
    comptable,
    // Pour un mois.
    entretienDuBien,
    salariesVoulus: (chaine: TypeDEquipe): number => compositions[chaine].salaries ?? 0,

    // D-0258 : l'aide se déduit du prix des machines neuves.
    devis(chaine: TypeDEquipe): { prix: Centimes; aide: Centimes } {
      const machines = machinesDe(chaine);
      return {
        prix: machines.reduce((s, m) => s + m.nombre * m.prixUnitaire, 0),
        aide: machines.reduce((s, m) => s + m.nombre * catalogue.aideALInvestissement(m.actif, m.prixUnitaire), 0),
      };
    },

    entretienDuMois: (equipe: EquipeDuJoueur, jour: number): Centimes => equipe.materiel.reduce((s, bien) => s + entretienDuBien(bien, jour), 0),
    // Un salarié embauché aujourd'hui touche son premier salaire dans un mois.
    salairesDuMois: ({ embauches }: EquipeDuJoueur, jour: number): Centimes => embauches.filter((embauche) => embauche < jour).length * salaireMensuel,
    valeurComptable: (equipes: EquipeDuJoueur[], jour: number): Centimes => equipes.reduce((s, { materiel }) => s + materiel.reduce((t, bien) => t + comptable(bien, jour), 0), 0),
    estComplete: ({ chaine, embauches }: EquipeDuJoueur): boolean => embauches.length >= (compositions[chaine].salaries ?? 0),
  };
}
