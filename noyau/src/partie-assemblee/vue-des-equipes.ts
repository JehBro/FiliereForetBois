// Ce que le joueur voit de ses équipes de chantier et de ses chantiers (V18, D-0272).

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3, type Volume } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { TypeDEquipe } from '../recolte/equipes';
import { boisParDiametre, type BoisParDiametre } from './bois-par-diametre';
import { arretDesChantiers, datesAffichees, type ArretDesChantiers } from './arrets-de-chantier';
import { creerCoupeNonExploitee } from '../marche/coupe-non-exploitee';
import { creerReglesDeChantier, type BoisDuChantier, type ChantierDuPlan, type EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { scieriesDuJoueur } from './exploitants';
import { CHAINES_DU_JOUEUR, creerMateriel, equipesDuJoueur, type Machine } from './materiel-du-joueur';
import type { Monde } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { AUTOMATIQUE, JOURS_PAR_SEMAINE, lignesDeLaSemaine, lundisAPlanifier, type NiveauDuPlan, type SemaineAFixer } from './programme';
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
  // Ce qu'il reste à couper.
  volumeM3: number;
  parDiametre: BoisParDiametre | null;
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
  // Dernier jour pour commencer : ensuite une pénalité, puis la coupe est perdue (D-0293 P7). null quand il a commencé,
  // ou quand le bois ne vient de personne d'autre.
  limite: { le: Date; ensuite: 'penalite' | 'coupe_perdue' } | null;
  // Celles de ses équipes à qui il peut le donner, et le temps qu'il leur faut ; vide s'il est confié à une entreprise.
  equipesPossibles: { equipe: number; jours: number }[];
}

// Ce qu'une de ses équipes fera dans la semaine, si rien n'arrête les chantiers.
export interface TravailDeLaSemaine {
  equipe: number;
  unite: number;
  jours: number;
  volumeM3: number;
}

// U-0149 : ce qui peut commencer, et qui travaille où.
export interface CarnetDeChantiers<Date = number> {
  niveau: NiveauDuPlan;
  semaines: (SemaineAFixer<ChantierDuPlan, Date> & { travaux: TravailDeLaSemaine[] })[];
}

export interface VueDesEquipes<Date = number> {
  equipes: EquipeVue<Date>[];
  modeles: ModeleDEquipe[];
  dureeDuPretAnnees: [min: number, max: number];
  chanceDeRecruterParMois: number;
  chantiers: ChantierDuJoueur<Date>[];
  planDesChantiers: CarnetDeChantiers<Date>;
  // Pourquoi aucun engin n'entre en forêt aujourd'hui ; null un jour ordinaire.
  arret: ArretDesChantiers | null;
}

const HORIZON_JOURS = 365; // constante : une prévision plus lointaine ne vaudrait rien
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

interface Prevision {
  debut: number;
  fin: number | null;
  // Son numéro, si c'est une équipe du joueur.
  equipe: number | null;
}

interface Previsions {
  chantiers: Map<number, Prevision>;
  // Ce que ses équipes sortent, jour de travail par jour de travail.
  journees: { jour: number; equipe: number; chantier: number; volume: Volume }[];
}

export function creerVueDesEquipes(monde: () => Monde, p: Parametres) {
  const materiel = creerMateriel(p);
  const regles = creerReglesDeChantier(monde, p);
  const nonExploitee = creerCoupeNonExploitee(p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const capacites = lireTable(p, 'capacite_chantiers_mois');
  const capaciteDe = (chaine: TypeDEquipe) => valeurDeLaTable(capacites, chaine, 'capacite_chantiers_mois');

  // Au rythme d'aujourd'hui.
  function prevoir(lire: LireModule, aujourdhui: number, suivis: Set<number>): Previsions {
    const previsions = new Map<number, Prevision>();
    const journees: Previsions['journees'] = [];
    const rendu = { chantiers: previsions, journees };
    const { bois, chantiers } = lire<EtatDeLExploitation>('exploitation');
    const enVente = new Set(bois.filter((b) => b.enVente).map((b) => b.id));
    let attendus = chantiers.chantiers.filter((c) => suivis.has(c.id) && !enVente.has(c.id)).length;
    if (attendus === 0) return rendu;
    for (const { jour, sorties, finis } of regles.journeesAVenir(lire, aujourdhui, HORIZON_JOURS)) {
      for (const { chantier, equipe: numero, volume } of sorties.filter((s) => suivis.has(s.chantier))) {
        const equipe = numero < 0 ? -numero : null;
        // `jour` est le lendemain du travail.
        if (equipe !== null) journees.push({ jour: jour - 1, equipe, chantier, volume });
        const fin = finis.has(chantier) ? jour : null;
        previsions.set(chantier, { debut: previsions.get(chantier)?.debut ?? jour, equipe: previsions.get(chantier)?.equipe ?? equipe, fin });
        if (fin !== null) attendus--;
      }
      if (attendus === 0) break;
    }
    return rendu;
  }

  function offreDAvance(b: BoisDuChantier, volumeRestant: Volume, debutPrevu: number | null, lire: LireModule, jour: number): ChantierDuJoueur['avance'] {
    if (regles.refus({ type: 'avancer_un_chantier', chantier: b.id }, lire) !== null) return null;
    const { debut, prix, auLieuDe } = regles.devisPourAvancer(b, volumeRestant, jour);
    return debutPrevu !== null && debutPrevu <= debut ? null : { debut, prixCentimes: prix, auLieuDeCentimes: auLieuDe };
  }

  const siensDe = (lire: LireModule): BoisDuChantier[] => lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === monde().joueur);

  function travauxDeLaSemaine(journees: Previsions['journees'], lire: LireModule): TravailDeLaSemaine[] {
    const { bois } = lire<EtatDeLExploitation>('exploitation');
    const travaux = new Map<string, TravailDeLaSemaine>();
    for (const { equipe, chantier, volume } of journees) {
      const cle = `${equipe}/${chantier}`;
      const deja = travaux.get(cle) ?? { equipe, unite: bois.find((b) => b.id === chantier)!.unite, jours: 0, volumeM3: 0 };
      travaux.set(cle, { ...deja, jours: deja.jours + 1, volumeM3: deja.volumeM3 + versM3(volume) });
    }
    return [...travaux.values()].sort((a, b) => a.equipe - b.equipe);
  }

  function limitePourCommencer({ entame, acheteur, prolonge, vente }: BoisDuChantier, enCours: boolean): ChantierDuJoueur['limite'] {
    if (entame || enCours || acheteur === vente.vendeur) return null;
    return { le: nonExploitee.dernierJourPourCommencer(vente.jour, prolonge === true), ensuite: prolonge ? 'coupe_perdue' : 'penalite' };
  }

  // Mode assisté : les chantiers que les entreprises et ses équipes commenceraient d'elles-mêmes cette semaine-là.
  function planDesChantiers(lire: LireModule, jour: number, { chantiers: previsions, journees }: Previsions): CarnetDeChantiers {
    const programme = lire<EtatDesPlans>('plans').chantiers;
    const aVenir = siensDe(lire).map((b) => b.id).filter((chantier) => regles.refus({ type: 'decaler_un_chantier', chantier }, lire) === null);
    return {
      niveau: (programme ?? AUTOMATIQUE).niveau,
      semaines: lundisAPlanifier('chantiers', jour, p).map((lundi) => ({
        du: lundi, lundi, lignes: lignesDeLaSemaine(programme, lundi),
        proposition: aVenir.flatMap((chantier) => {
          const { debut, equipe } = previsions.get(chantier) ?? {};
          // Le début prévu se voit le lendemain du premier jour de travail.
          return debut !== undefined && debut > lundi && debut <= lundi + JOURS_PAR_SEMAINE ? [{ chantier, equipe: equipe ?? null }] : [];
        }),
        travaux: travauxDeLaSemaine(journees.filter((j) => j.jour >= lundi && j.jour < lundi + JOURS_PAR_SEMAINE), lire),
      })),
    };
  }

  function chantiersDuJoueur(lire: LireModule, jour: number, auRythmeDAujourdhui: Map<number, Prevision>): ChantierDuJoueur[] {
    const exploitation = lire<EtatDeLExploitation>('exploitation');
    // Personne ne sait quand l'arrêt finira.
    const arret = arretDesChantiers(lire, monde(), jour);
    const previsions = datesAffichees(arret !== null) ? auRythmeDAujourdhui : new Map<number, Prevision>();
    const siennes = scieriesDuJoueur(lire, monde());
    return siensDe(lire).map((b): ChantierDuJoueur => {
      const chantier = exploitation.chantiers.chantiers.find((c) => c.id === b.id)!;
      const prevision = previsions.get(b.id);
      const enCours = chantier.equipe !== undefined;
      const aMesEquipes = b.enPropre === true;
      const peutEtreDecale = regles.refus({ type: 'decaler_un_chantier', chantier: b.id }, lire) === null;
      return {
        id: b.id,
        unite: b.unite,
        volumeM3: versM3(chantier.volumeRestant),
        parDiametre: boisParDiametre(b.arbres ?? [], b.composants, siennes, monde(), versM3(chantier.volumeRestant)),
        aMesEquipes,
        etat: b.enVente ? 'en_vente' : (arret ?? (enCours ? 'au_travail' : 'en_attente')),
        debutPrevuLe: enCours ? null : (prevision?.debut ?? null),
        finPrevueLe: prevision?.fin ?? null,
        peutChangerDeMains: regles.refus({ type: 'confier_un_chantier', chantier: b.id, aMesEquipes: !aMesEquipes }, lire) === null,
        peutEtreDecale,
        avance: offreDAvance(b, chantier.volumeRestant, prevision?.debut ?? null, lire, jour),
        dejaAvance: b.avance === true,
        limite: limitePourCommencer(b, enCours),
        equipesPossibles: aMesEquipes && peutEtreDecale ? regles.equipesPour(b, chantier.volumeRestant, lire) : [],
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
      chantiers: chantiersDuJoueur(lire, jour, previsions.chantiers),
      planDesChantiers: planDesChantiers(lire, jour, previsions),
      arret: arretDesChantiers(lire, monde(), jour),
    };
  };
}
