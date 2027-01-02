// Module « flotte_du_joueur » : acheter des camions, transporter ses bois et vendre le reste
// de sa capacité (D-0034, D-0259, D-0261, D-0272 points 4 à 6).
//
// La consigne C5 dit quelle part de la semaine va aux autres, et si le service du bassin prend
// le relais pour ses propres bois (U-0047). Éteinte, rien n'est offert et le service prend le relais.
//
// Un camion revendu ou saisi part chez l'acheteur d'occasion (D-0326 P5).
// Les camions du transporteur se réservent dans voyages-reserves.ts.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { creerCatalogue } from '../economie/catalogue';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { Consigne } from '../supply/consignes';
import { camionsDuJour } from '../supply/transport';
import { jourDeLaSemaine } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import { consignesDuJoueur, type EtatDesConsignes } from './consignes-du-joueur';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import { creerMateriel, type Bien } from './materiel-du-joueur';
import { profilHebdomadaire, type Monde } from './monde';
import { annoncer, EXTERIEUR, payer } from './ordres';
import type { NomDeNouvelle, PretDemande } from './proprietes';

export interface Camion extends Bien {
  id: number;
  actif: 'camion';
}

// Les voyages d'un camion pour un client, un jour donné.
export interface Course {
  jour: number;
  camion: number;
  client: string;
  voyages: number;
  // Part de la journée du camion.
  journee: number;
  // Au tarif du transporteur ; 0 pour les bois du joueur.
  recette: Centimes;
  // Carburant, conducteur, route et péages (D-0259).
  cout: Centimes;
}

export interface EtatDeLaFlotte {
  // Numéro du dernier camion acheté : un numéro ne sert qu'une fois.
  dernierCamion: number;
  camions: Camion[];
  courses: Course[];
  // Déjà racontés au joueur.
  aVendu: boolean;
  semaineRemplie: boolean;
}

export interface AchatDeCamion {
  type: 'acheter_un_camion';
  // Gagé sur le camion (D-0256).
  pret: PretDemande | null;
}

export type CommandeDeCamion = AchatDeCamion | { type: 'revendre_un_camion'; camion: number };

export type RefusDeCamion = 'tresorerie_insuffisante' | 'camion_inconnu' | RefusDePret;

export const MODULE_DE_LA_FLOTTE = 'flotte_du_joueur';

export const camionsDuJoueur = (lire: LireModule): Camion[] => lire<EtatDeLaFlotte>(MODULE_DE_LA_FLOTTE).camions;

export const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const JOURS_OUVRES = 5; // constante : du lundi au vendredi, D-0298 point 4
const TOUT = 100; // constante : pourcentage
const PRESQUE_RIEN = 1e-9; // constante : arrondi des additions de fractions de journée

export function lireCommandeDeCamion(recu: unknown): CommandeDeCamion | null {
  const { type, pret, camion } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'revendre_un_camion') return Number.isSafeInteger(camion) ? { type, camion: camion as number } : null;
  if (type !== 'acheter_un_camion') return null;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  return demande === null && pret ? null : { type, pret: demande };
}

export const prixDuCamion = (p: Parametres): Centimes => creerCatalogue(p).prixNeuf('camion');

export interface OffreDeCapacite {
  partPourCent: number;
  serviceSiManque: boolean;
}

// Ce que la consigne C5 fait de sa capacité.
export function offreDeLaConsigne(consignes: Consigne[]): OffreDeCapacite {
  const { active, parametres } = consignes.find((c) => c.code === 'C5')!;
  return active ? { partPourCent: parametres.partOffertePourCent as number, serviceSiManque: parametres.serviceSiManque === 'oui' } : { partPourCent: 0, serviceSiManque: true };
}

export const offreDeCapacite = (lire: LireModule, joueur: string, p: Parametres): OffreDeCapacite => offreDeLaConsigne(consignesDuJoueur(lire<EtatDesConsignes>('consignes'), joueur, p));

export function creerVerificationDesCamions(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const prets = creerVerificationDesPrets(monde, p);
  const prix = prixDuCamion(p);

  return function refus(commande: CommandeDeCamion, jour: number, lire: LireModule): RefusDeCamion | null {
    if (commande.type === 'revendre_un_camion') return camionsDuJoueur(lire).some((c) => c.id === commande.camion) ? null : 'camion_inconnu';
    const { pret } = commande;
    const emprunte = pret?.montant ?? 0;
    if (emprunte > prix) return 'plafond_emprunt_depasse';
    if (prix > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
    return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
  };
}

export interface LotATransporter {
  client: string;
  voyages: number;
  // Tours entiers qu'un camion fait dans sa journée sur ce trajet.
  toursParJour: number;
  tarifDuVoyage: Centimes;
}

// Ce que ses camions peuvent rouler ce jour-là pour ses propres bois, en journées de camion.
export function journeesPourSesBois(lire: LireModule, jour: number, joueur: string, p: Parametres): number {
  const { partPourCent } = offreDeCapacite(lire, joueur, p);
  const auTravail = camionsDuJour(jourDeLaSemaine(jour, p), { camionsParJour: camionsDuJoueur(lire).length, profilHebdomadaire: profilHebdomadaire(p) });
  return (auTravail * (TOUT - partPourCent)) / TOUT;
}

// La journée des camions du joueur : ce qui leur reste, et ce qu'ils prennent.
export function creerJourneeDeLaFlotte(monde: () => Monde, p: Parametres) {
  const profil = profilHebdomadaire(p);
  const partVariable = tauxEnDixMilliemes(lireNombre(p, 'part_variable_camion_propre'));
  const auTravail = (nombre: number, jour: number) => camionsDuJour(jourDeLaSemaine(jour, p), { camionsParJour: nombre, profilHebdomadaire: profil });

  return function journee(lire: LireModule, jour: number) {
    const { joueur } = monde();
    const { camions, courses } = lire<EtatDeLaFlotte>(MODULE_DE_LA_FLOTTE);
    const { partPourCent, serviceSiManque } = offreDeCapacite(lire, joueur, p);
    const lundi = jour - jourDeLaSemaine(jour, p);
    // Un camion acheté mardi n'a pas roulé lundi.
    const capacite = Array.from({ length: jour - lundi + 1 }, (_, rang) => auTravail(camions.filter((c) => c.acheteLe <= lundi + rang).length, lundi + rang)).reduce((s, n) => s + n, 0);
    const cetteSemaine = courses.filter((c) => c.jour >= lundi);
    const roule = (pourSoi: boolean) => cetteSemaine.filter((c) => (c.client === joueur) === pourSoi).reduce((s, c) => s + c.journee, 0);
    const utilise = { pourSoi: roule(true), vendu: roule(false) };
    const libres = camions.slice(0, auTravail(camions.length, jour)).map(({ id }) => ({ id, reste: 1 }));
    const duJour: Course[] = [];

    const toursPossibles = (reste: number, toursParJour: number) => Math.floor(reste * toursParJour + PRESQUE_RIEN);

    // Le lot part entier (A-0003), au besoin sur plusieurs camions ; null s'ils n'y suffisent pas.
    function prendre({ client, voyages, toursParJour, tarifDuVoyage }: LotATransporter): Course[] | null {
      const pourSoi = client === joueur;
      const reservee = (capacite * (pourSoi ? TOUT - partPourCent : partPourCent)) / TOUT;
      if ((pourSoi ? utilise.pourSoi : utilise.vendu) >= reservee - PRESQUE_RIEN) return null;
      // Le plus libre d'abord : tous roulent dans la semaine.
      const rang = [...libres].sort((a, b) => b.reste - a.reste || a.id - b.id);
      if (rang.reduce((s, c) => s + toursPossibles(c.reste, toursParJour), 0) < voyages) return null;
      const prises: Course[] = [];
      let aFaire = voyages;
      for (const camion of rang) {
        const tours = Math.min(aFaire, toursPossibles(camion.reste, toursParJour));
        if (tours === 0) continue;
        const tarif = tours * tarifDuVoyage;
        camion.reste -= tours / toursParJour;
        aFaire -= tours;
        prises.push({ jour, camion: camion.id, client, voyages: tours, journee: tours / toursParJour, recette: pourSoi ? 0 : tarif, cout: appliquerTaux(tarif, partVariable) });
      }
      const journees = prises.reduce((s, c) => s + c.journee, 0);
      if (pourSoi) utilise.pourSoi += journees;
      else utilise.vendu += journees;
      duJour.push(...prises);
      return prises;
    }

    return {
      prendre,
      courses: duJour,
      // Le tarif est le même chez tous : le client va chez qui a le plus de camions libres.
      partLibre: () => (libres.length === 0 ? 0 : libres.reduce((s, c) => s + c.reste, 0) / libres.length),
      // Un lot trop gros pour une journée de toute sa flotte part toujours par le service.
      attendSesCamions: ({ voyages, toursParJour }: LotATransporter): boolean => camions.length > 0 && !serviceSiManque && voyages <= camions.length * toursParJour,
    };
  };
}

export function creerFlotteDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesCamions>): ModuleDuNoyau {
  const prix = prixDuCamion(p);
  const { prixDOccasion } = creerMateriel(p);
  const memoireJours = lireNombre(p, 'memoire_relation_transport_semaines') * JOURS_PAR_SEMAINE;

  function acheter(etat: EtatDeLaFlotte, { pret }: AchatDeCamion, contexte: ContexteDePas): EtatDeLaFlotte {
    const id = etat.dernierCamion + 1;
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret, gage: { bien: 'camion', numero: id } });
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: prix, motif: { poste: 'achat_de_camion' } });
    const nom: NomDeNouvelle = etat.camions.length === 1 ? 'deuxieme_camion_achete' : 'camion_achete';
    annoncer(contexte, { unite: null, nom, montant: prix });
    return { ...etat, dernierCamion: id, camions: [...etat.camions, { id, actif: 'camion', nombre: 1, acheteLe: contexte.jourDeJeu, prixUnitaire: prix }] };
  }

  function ceder(etat: EtatDeLaFlotte, ids: number[], nom: NomDeNouvelle, contexte: ContexteDePas): EtatDeLaFlotte {
    for (const camion of etat.camions.filter((c) => ids.includes(c.id))) {
      const montant = prixDOccasion(camion, contexte.jourDeJeu);
      payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'vente_de_camion' } });
      annoncer(contexte, { unite: null, nom, montant });
    }
    return { ...etat, camions: etat.camions.filter((c) => !ids.includes(c.id)) };
  }

  function revendre(etat: EtatDeLaFlotte, camion: number, contexte: ContexteDePas): EtatDeLaFlotte {
    const prixDeVente = prixDOccasion(etat.camions.find((c) => c.id === camion)!, contexte.jourDeJeu);
    const suivant = ceder(etat, [camion], 'camion_revendu', contexte);
    contexte.ordonner('emprunts', { type: 'bien_vendu', gage: { bien: 'camion', numero: camion }, prix: prixDeVente });
    return suivant;
  }

  // D-0298 point 4 : chaque jour ouvré, chaque camion a vendu au moins un voyage.
  function semaineRemplie({ camions, courses }: EtatDeLaFlotte, lundi: number): boolean {
    if (camions.length === 0) return false;
    const vendus = new Set(courses.filter((c) => c.client !== monde().joueur).map((c) => `${c.camion}:${c.jour}`));
    return camions.every(({ id }) => Array.from({ length: JOURS_OUVRES }, (_, rang) => `${id}:${lundi + rang}`).every((cle) => vendus.has(cle)));
  }

  function rouler(etat: EtatDeLaFlotte, courses: Course[], contexte: ContexteDePas): EtatDeLaFlotte {
    const vendue = courses.find((c) => c.client !== monde().joueur);
    if (vendue !== undefined && !etat.aVendu) annoncer(contexte, { unite: null, nom: 'premier_voyage_vendu', montant: vendue.recette });
    const recentes = etat.courses.filter((c) => c.jour > contexte.jourDeJeu - memoireJours);
    return { ...etat, aVendu: etat.aVendu || vendue !== undefined, courses: [...recentes, ...courses] };
  }

  return {
    nom: MODULE_DE_LA_FLOTTE,
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDeLaFlotte => ({ dernierCamion: 0, camions: [], courses: [], aVendu: false, semaineRemplie: false }),
    // Le lundi, la semaine passée est jugée.
    agir(recu, contexte) {
      const etat = recu as EtatDeLaFlotte;
      const { jourDeJeu } = contexte;
      if (etat.semaineRemplie || jourDeLaSemaine(jourDeJeu, p) !== 0 || !semaineRemplie(etat, jourDeJeu - JOURS_PAR_SEMAINE)) return etat;
      annoncer(contexte, { unite: null, nom: 'semaine_de_voyages_remplie' });
      return { ...etat, semaineRemplie: true };
    },
    // Le contenu a été lu à la réception (lireCommandeDeCamion).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDeCamion;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) === null) {
        const etat = recu as EtatDeLaFlotte;
        return demande.type === 'acheter_un_camion' ? acheter(etat, demande, contexte) : revendre(etat, demande.camion, contexte);
      }
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return recu;
    },
    // Reçus de la banque, et du module « stocks » qui fait partir les camions.
    executerOrdre: (recu, ordre: Ordre, contexte) =>
      ordre.type === 'saisir' ? ceder(recu as EtatDeLaFlotte, ordre.camions as number[], 'camion_saisi', contexte) : rouler(recu as EtatDeLaFlotte, ordre.courses as Course[], contexte),
  };
}
