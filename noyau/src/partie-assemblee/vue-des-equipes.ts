// Ce que le joueur voit de ses équipes de chantier et de ses chantiers (V18, D-0272).

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3, type Volume } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { TypeDEquipe } from '../recolte/equipes';
import { arretDesChantiers, type ArretDesChantiers } from './arrets-de-chantier';
import { creerReglesDeChantier, type BoisDuChantier, type EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { CHAINES_DU_JOUEUR, creerMateriel, equipesDuJoueur, type Machine } from './materiel-du-joueur';
import type { Monde } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { AUTOMATIQUE, JOURS_PAR_SEMAINE, lignesDeLaSemaine, lundisAPlanifier, type PlanAFixer } from './programme';
import type { EtatDesPlans } from './sciage';

export interface EquipeVue<Date = number> {
  id: number;
  chaine: TypeDEquipe;
  materiel: { actif: Machine; nombre: number; acheteLe: Date; prixUnitaireCentimes: Centimes; valeurComptableCentimes: Centimes }[];
  salaries: number;
  salariesVoulus: number;
  etat: 'au_travail' | 'libre' | 'incomplete';
  // Parcelle où elle travaille.
  unite: number | null;
  capaciteM3ParMois: number;
  entretienMensuelCentimes: Centimes;
  salairesMensuelsCentimes: Centimes;
  // D-0326 P5 : le prix de ses machines d'occasion, et ce que coûte le départ de ses salariés.
  reventeCentimes: Centimes;
  licenciementsCentimes: Centimes;
}

export interface ModeleDEquipe {
  chaine: TypeDEquipe;
  machines: { actif: Machine; nombre: number; prixUnitaireCentimes: Centimes }[];
  prixCentimes: Centimes;
  aideCentimes: Centimes;
  pretMaximumCentimes: Centimes;
  salaries: number;
  capaciteM3ParMois: number;
  entretienMensuelCentimes: Centimes;
  salairesMensuelsCentimes: Centimes;
}

export interface ChantierDuJoueur<Date = number> {
  id: number;
  unite: number;
  volumeM3: number;
  aMesEquipes: boolean;
  etat: 'au_travail' | 'en_attente' | 'en_vente' | ArretDesChantiers;
  // Au rythme d'aujourd'hui ; null au-delà de l'horizon, ou quand le chantier est arrêté.
  debutPrevuLe: Date | null;
  finPrevueLe: Date | null;
  // Il peut passer des ETF à ses équipes, ou l'inverse.
  peutChangerDeMains: boolean;
  // Il n'a pas commencé : il peut attendre un mois de plus.
  peutEtreDecale: boolean;
  // Une équipe d'une autre région le ferait plus tôt (D-0385) ; null si elle n'y gagne rien.
  avance: { debut: Date; prixCentimes: Centimes; auLieuDeCentimes: Centimes } | null;
  dejaAvance: boolean;
}

export interface VueDesEquipes<Date = number> {
  equipes: EquipeVue<Date>[];
  modeles: ModeleDEquipe[];
  dureeDuPretAnnees: [min: number, max: number];
  chanceDeRecruterParMois: number;
  chantiers: ChantierDuJoueur<Date>[];
  // U-0147 : par semaine, les chantiers qui peuvent commencer.
  planDesChantiers: PlanAFixer<number, Date>;
  // Pourquoi aucun engin n'entre en forêt aujourd'hui ; null un jour ordinaire.
  arret: ArretDesChantiers | null;
}

const HORIZON_JOURS = 365; // constante : une prévision plus lointaine ne vaudrait rien
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

interface Prevision {
  debut: number;
  fin: number | null;
}

export function creerVueDesEquipes(monde: () => Monde, p: Parametres) {
  const materiel = creerMateriel(p);
  const regles = creerReglesDeChantier(monde, p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const capacites = lireTable(p, 'capacite_chantiers_mois');
  const capaciteDe = (chaine: TypeDEquipe) => valeurDeLaTable(capacites, chaine, 'capacite_chantiers_mois');

  // Au rythme d'aujourd'hui.
  function prevoir(lire: LireModule, aujourdhui: number, suivis: Set<number>): Map<number, Prevision> {
    const previsions = new Map<number, Prevision>();
    const { bois, chantiers } = lire<EtatDeLExploitation>('exploitation');
    const enVente = new Set(bois.filter((b) => b.enVente).map((b) => b.id));
    let attendus = chantiers.chantiers.filter((c) => suivis.has(c.id) && !enVente.has(c.id)).length;
    if (attendus === 0) return previsions;
    for (const { jour, sorties, finis } of regles.journeesAVenir(lire, aujourdhui, HORIZON_JOURS)) {
      for (const { chantier } of sorties.filter((s) => suivis.has(s.chantier))) {
        const fin = finis.has(chantier) ? jour : null;
        previsions.set(chantier, { debut: previsions.get(chantier)?.debut ?? jour, fin });
        if (fin !== null) attendus--;
      }
      if (attendus === 0) break;
    }
    return previsions;
  }

  function offreDAvance(b: BoisDuChantier, volumeRestant: Volume, debutPrevu: number | null, lire: LireModule, jour: number): ChantierDuJoueur['avance'] {
    if (regles.refus({ type: 'avancer_un_chantier', chantier: b.id }, lire) !== null) return null;
    const { debut, prix, auLieuDe } = regles.devisPourAvancer(b, volumeRestant, jour);
    return debutPrevu !== null && debutPrevu <= debut ? null : { debut, prixCentimes: prix, auLieuDeCentimes: auLieuDe };
  }

  const siensDe = (lire: LireModule): BoisDuChantier[] => lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === monde().joueur);

  // Mode assisté : les chantiers que les entreprises et ses équipes commenceraient d'elles-mêmes cette semaine-là.
  function planDesChantiers(lire: LireModule, jour: number, previsions: Map<number, Prevision>): VueDesEquipes['planDesChantiers'] {
    const programme = lire<EtatDesPlans>('plans').chantiers;
    const aVenir = siensDe(lire).map((b) => b.id).filter((chantier) => regles.refus({ type: 'decaler_un_chantier', chantier }, lire) === null);
    return {
      niveau: (programme ?? AUTOMATIQUE).niveau,
      semaines: lundisAPlanifier('chantiers', jour, p).map((lundi) => ({
        du: lundi, lundi, lignes: lignesDeLaSemaine(programme, lundi),
        proposition: aVenir.filter((id) => {
          const debut = previsions.get(id)?.debut;
          // Le début prévu se voit le lendemain du premier jour de travail.
          return debut !== undefined && debut > lundi && debut <= lundi + JOURS_PAR_SEMAINE;
        }),
      })),
    };
  }

  function chantiersDuJoueur(lire: LireModule, jour: number, auRythmeDAujourdhui: Map<number, Prevision>): ChantierDuJoueur[] {
    const exploitation = lire<EtatDeLExploitation>('exploitation');
    // Personne ne sait quand l'arrêt finira.
    const arret = arretDesChantiers(lire, monde(), jour);
    const previsions = arret === null ? auRythmeDAujourdhui : new Map<number, Prevision>();
    return siensDe(lire).map((b): ChantierDuJoueur => {
      const chantier = exploitation.chantiers.chantiers.find((c) => c.id === b.id)!;
      const prevision = previsions.get(b.id);
      const enCours = chantier.equipe !== undefined;
      const aMesEquipes = b.enPropre === true;
      return {
        id: b.id,
        unite: b.unite,
        volumeM3: versM3(chantier.volumeRestant),
        aMesEquipes,
        etat: b.enVente ? 'en_vente' : (arret ?? (enCours ? 'au_travail' : 'en_attente')),
        debutPrevuLe: enCours ? null : (prevision?.debut ?? null),
        finPrevueLe: prevision?.fin ?? null,
        peutChangerDeMains: regles.refus({ type: 'confier_un_chantier', chantier: b.id, aMesEquipes: !aMesEquipes }, lire) === null,
        peutEtreDecale: regles.refus({ type: 'decaler_un_chantier', chantier: b.id }, lire) === null,
        avance: offreDAvance(b, chantier.volumeRestant, prevision?.debut ?? null, lire, jour),
        dejaAvance: b.avance === true,
      };
    });
  }

  function equipes(lire: LireModule, jour: number): EquipeVue[] {
    const { chantiers: { chantiers }, bois } = lire<EtatDeLExploitation>('exploitation');
    return equipesDuJoueur(lire).map((equipe) => {
      const enCours = chantiers.find((c) => c.equipe === -equipe.id);
      return {
        id: equipe.id,
        chaine: equipe.chaine,
        materiel: equipe.materiel.map((bien) => ({ actif: bien.actif, nombre: bien.nombre, acheteLe: bien.acheteLe, prixUnitaireCentimes: bien.prixUnitaire, valeurComptableCentimes: materiel.comptable(bien, jour) })),
        salaries: equipe.embauches.length,
        salariesVoulus: materiel.salariesVoulus(equipe.chaine),
        etat: !materiel.estComplete(equipe) ? 'incomplete' : enCours === undefined ? 'libre' : 'au_travail',
        unite: enCours === undefined ? null : bois.find((b) => b.id === enCours.id)!.unite,
        capaciteM3ParMois: capaciteDe(equipe.chaine),
        entretienMensuelCentimes: materiel.entretienDuMois(equipe, jour),
        salairesMensuelsCentimes: equipe.embauches.length * materiel.salaireMensuel,
        reventeCentimes: materiel.prixDesMachines(equipe, jour),
        licenciementsCentimes: materiel.coutDesLicenciements(equipe, jour),
      };
    });
  }

  function modele(chaine: TypeDEquipe, lire: LireModule, jour: number): ModeleDEquipe {
    const { prix, aide } = materiel.devis(chaine);
    const machines = materiel.machinesDe(chaine);
    const salaries = materiel.salariesVoulus(chaine);
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    const pretMaximum = enRetard ? 0 : Math.min(prix - aide, patrimoine.capaciteDEmprunt(lire, jour, prix));
    return {
      chaine,
      machines: machines.map(({ actif, nombre, prixUnitaire }) => ({ actif, nombre, prixUnitaireCentimes: prixUnitaire })),
      prixCentimes: prix,
      aideCentimes: aide,
      pretMaximumCentimes: Math.floor(pretMaximum / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO,
      salaries,
      capaciteM3ParMois: capaciteDe(chaine),
      entretienMensuelCentimes: materiel.entretienDuMois({ id: 0, chaine, embauches: [], materiel: machines.map((m) => ({ ...m, acheteLe: jour })) }, jour),
      salairesMensuelsCentimes: salaries * materiel.salaireMensuel,
    };
  }

  return function vueDesEquipes(etat: EtatPartie): VueDesEquipes {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const jour = etat.jourCourant;
    const previsions = prevoir(lire, jour, new Set(siensDe(lire).map((b) => b.id)));
    return {
      equipes: equipes(lire, jour),
      modeles: CHAINES_DU_JOUEUR.map((chaine) => modele(chaine, lire, jour)),
      dureeDuPretAnnees: laBanque(p).duree_ans,
      chanceDeRecruterParMois: lireNombre(p, 'difficulte_recrutement'),
      chantiers: chantiersDuJoueur(lire, jour, previsions),
      planDesChantiers: planDesChantiers(lire, jour, previsions),
      arret: arretDesChantiers(lire, monde(), jour),
    };
  };
}
