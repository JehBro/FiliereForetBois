// Entrée du client : ouvre la session si l'adresse porte un lien, puis demande au serveur
// quel écran montrer.

import type { OrdreDuCarnet } from '../../noyau/src/partie-assemblee/carnet-de-commandes';
import type { OrdreDePlan } from '../../noyau/src/partie-assemblee/plans-du-joueur';
import type { OrdreDeProduction } from '../../noyau/src/partie-assemblee/plan-de-production';
import type { RemplacementDeLigne } from '../../noyau/src/partie-assemblee/scierie-du-joueur';
import type { CommandeDeTransfert } from '../../noyau/src/partie-assemblee/transferts-entre-parcs';
import type { FondDeCarte } from '../../noyau/src/bassin/fond-de-carte';
import type { Consigne } from '../../noyau/src/supply/consignes';
import { element } from './dessin/elements';
import { afficherLaConnexion, type AccesAuxComptes } from './dessin/connexion';
import { mesDonnees } from './dessin/compte';
import { demanderLAccord } from './dessin/conditions';
import { afficherPremierLancement } from './dessin/premier-lancement';
import type { AccesALaBoutique } from './dessin/boutique';
import type { AccesAuxCartes } from './dessin/cartes';
import { rendreLesMotsCliquables, suivreLesLectures } from './dessin/encyclopedie';
import type { Boutique } from './vues/boutique';
import type { Cartes } from './vues/cartes';
import { Encyclopedie, type ContenuDeLEncyclopedie } from './vues/encyclopedie';
import { appliquerLesAnimations } from './dessin/animations';
import { appliquerLaTailleDuTexte } from './dessin/taille-du-texte';
import { appeler, RefusDuServeur } from './serveur';
import { Bassin, dateEnClair, type DateDeJeu } from './vues/bassin';
import type { ConsignesDuJoueur } from './vues/consignes';
import type { Piste } from './vues/objectifs';
import type { Scenario } from './vues/scenario';
import type { Commander } from './dessin/actions-de-parcelle';
import { lecteurDuCadastre } from './vues/redessin';
import type { SituationDuJoueur } from '../../noyau/src/partie-assemblee/vue-des-parcelles';
import type { VueDeParcelle } from './vues/fiche-de-parcelle';
import type { CommandeDePret } from '../../noyau/src/partie-assemblee/emprunts';
import type { SimulationDePret } from '../../noyau/src/partie-assemblee/vue-des-finances';
import type { AccesAuCompte } from './dessin/compte';
import type { AccesAuDepart } from './dessin/avant-de-partir';
import type { AvantDePartir } from './vues/avant-de-partir';
import type { MondeDEssai } from './vues/mode-test';
import type { Compte } from './vues/compte';
import type { VitessesDuTemps } from './vues/temps';
import type { CarteOuverte } from './dessin/carte';
import type { CommandeDeChantier } from '../../noyau/src/partie-assemblee/chantiers';
import type { CommandeDEquipe } from '../../noyau/src/partie-assemblee/equipes-du-joueur';
import type { AccesAuDepot } from './dessin/depot';
import type { Depot } from './vues/depot';
import type { AccesALaFlotte } from './dessin/flotte';
import type { Previsions } from './vues/previsions';
import type { Flotte } from './vues/flotte';
import type { AccesAuMarche } from './dessin/marche';
import type { Marche } from './vues/marche';
import type { Equipes } from './vues/equipes';
import type { Finances } from './vues/finances';
import type { MarcheDesForets } from './vues/forets-a-vendre';
import type { Journal } from './vues/journal';
import type { Scieries } from './vues/scieries';
import type { OffreDeScierie } from './dessin/scieries';
import type { Retour } from './vues/retour';
import { messageDAttente, messageDeRefus, nomDeRegion, type PropositionDeDepart } from './vues/premier-lancement';

// Un jour de jeu dure environ quatre minutes : la carte suit sans qu'on recharge la page.
const MS_ENTRE_DEUX_LECTURES = 60_000;

const page = document.getElementById('jeu')!;

// Rend null si l'appel réussit, sinon la phrase à montrer au joueur.
async function essayer(appel: () => Promise<unknown>): Promise<string | null> {
  try {
    await appel();
    return null;
  } catch (erreur) {
    return messageDeRefus(erreur instanceof RefusDuServeur ? erreur.code : 'reseau');
  }
}

// Le lien de l'e-mail mène à /connexion#jeton (D-0062). Le jeton ne sert qu'une fois : il quitte
// aussitôt la barre d'adresse.
async function ouvrirLaSession(): Promise<void> {
  const jeton = location.hash.slice(1);
  if (location.pathname !== '/connexion' || jeton === '') return;
  history.replaceState(null, '', '/');
  await appeler('POST', '/api/connexion/lien', { jeton });
}

async function afficher(): Promise<void> {
  const { pseudonyme, proposition } = await appeler<{ pseudonyme: string; proposition: PropositionDeDepart | null }>('GET', '/api/depart');
  if (proposition === null) {
    await afficherLeBassin();
    return;
  }
  afficherPremierLancement(page, pseudonyme, proposition, {
    changerDePseudonyme: (nouveau) => essayer(() => appeler('POST', '/api/compte/pseudonyme', { pseudonyme: nouveau })),
    commencer: (depart) =>
      essayer(async () => {
        await appeler('POST', '/api/depart', depart);
        await afficher();
      }),
  });
}

interface ReponseDePartie {
  jour: number;
  region: string;
  bassin: string; // sa carte porte ce nom
  date: DateDeJeu;
  termine: boolean;
  resteAvantLArrivee: number;
  piste: Piste;
  scenario: Scenario | null;
  vitesses: VitessesDuTemps;
  essai: boolean;
  situation: SituationDuJoueur<DateDeJeu> & { valeurNetteCentimes: number };
  // Ce qui s'est passé pendant une absence, tant que le joueur n'en a pas lu le résumé.
  retour: Retour | null;
}

const lireLaPartie = () => appeler<ReponseDePartie>('GET', '/api/partie');

const situationAffichee = ({ date, situation, scenario, essai }: ReponseDePartie) => ({ ...situation, scenario, essai, date: dateEnClair(date) });

// Le serveur calcule par tranches : on redemande tant qu'il n'a pas rejoint la date du jour.
async function rattraper(partie: ReponseDePartie, montrer: (partie: ReponseDePartie) => void): Promise<ReponseDePartie> {
  let atteinte = partie;
  while (!atteinte.termine) {
    montrer(atteinte);
    atteinte = await lireLaPartie();
  }
  return atteinte;
}

async function afficherLeBassin(): Promise<void> {
  let partie = await lireLaPartie();
  // Sans visite passée, pas de carte à griser : une page d'attente.
  if (partie.retour === null) partie = await rattraper(partie, ({ resteAvantLArrivee, date }) => avis(...messageDAttente(resteAvantLArrivee, dateEnClair(date))));
  const { region, bassin: nomDuBassin, piste, situation } = partie;
  const [fond, contenu] = await Promise.all([appeler<FondDeCarte>('GET', `/cartes/${nomDuBassin}.json`), appeler<ContenuDeLEncyclopedie>('GET', '/encyclopedie.json')]);
  const encyclopedie = new Encyclopedie(contenu);
  const bassin = new Bassin(fond, new Set(situation.miennes));
  const cadastre = lecteurDuCadastre((tranche) => appeler('GET', `/cadastre/${nomDuBassin}/${tranche}.json`));
  await bassin.suivreLesRedessins(situation.redessins, cadastre);
  // La carte (et sa bibliothèque 3D) ne se charge qu'à ce moment.
  const { afficherCarte } = await import('./dessin/carte');
  const objectifs = {
    piste,
    atteints: situation.objectifsAtteints,
    suivre: (suivie: Piste) => essayer(() => appeler('POST', '/api/objectifs', { piste: suivie })),
  };
  const consignes = {
    lire: () => appeler<ConsignesDuJoueur>('GET', '/api/consignes'),
    regler: (consigne: Consigne, scierie: number | null) =>
      essayer(() => appeler('POST', '/api/partie/commandes', { type: 'regler_consigne', consigne, ...(scierie === null ? {} : { scierie }) })),
  };
  const forets = {
    parcelles: async (unites: number[]) => (await appeler<{ parcelles: VueDeParcelle[] }>('GET', `/api/parcelles?unites=${unites.join(',')}`)).parcelles,
    marche: () => appeler<MarcheDesForets>('GET', '/api/forets'),
    cadastre,
    commander: (commande: Parameters<Commander>[0]) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const finances = {
    lire: () => appeler<Finances>('GET', '/api/finances'),
    async simuler(montant: number, annees: number): Promise<SimulationDePret | string> {
      let pret: SimulationDePret | null = null;
      const refus = await essayer(async () => (pret = await appeler<SimulationDePret>('GET', `/api/finances/pret?montant=${montant}&annees=${annees}`)));
      return refus ?? pret!;
    },
    demander: (commande: CommandeDePret) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const retour = {
    journal: () => appeler<Journal>('GET', '/api/journal'),
    // S'il se perd, le même résumé reviendra à la prochaine visite.
    resumeLu: () => void essayer(() => appeler('POST', '/api/partie/resume-lu')),
  };
  const previsions = () => appeler<Previsions>('GET', '/api/previsions');
  const scieries = {
    lire: () => appeler<Scieries>('GET', '/api/scieries'),
    previsions,
    offrir: (offre: OffreDeScierie) => essayer(() => appeler('POST', '/api/partie/commandes', offre)),
    transferer: (commande: CommandeDeTransfert) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
    ordonner: (ordre: OrdreDuCarnet) => essayer(() => appeler('POST', '/api/partie/commandes', ordre)),
    planifier: (ordre: OrdreDeProduction | OrdreDePlan) => essayer(() => appeler('POST', '/api/partie/commandes', ordre)),
    remplacerLaLigne: (commande: RemplacementDeLigne) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const equipes = {
    lire: () => appeler<Equipes>('GET', '/api/equipes'),
    commander: (commande: CommandeDEquipe | CommandeDeChantier | OrdreDePlan) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const depot: AccesAuDepot = {
    lire: () => appeler<Depot>('GET', '/api/depot'),
    commander: (commande) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const flotte: AccesALaFlotte = {
    lire: () => appeler<Flotte>('GET', '/api/flotte'),
    previsions,
    commander: (commande) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const marche: AccesAuMarche = {
    lire: () => appeler<Marche>('GET', '/api/marche'),
    previsions,
    offrir: (offre) => essayer(() => appeler('POST', '/api/partie/commandes', offre)),
  };
  // Une fiche relue pendant la même visite ne redemande pas sa carte.
  const lues = new Set<string>();
  const cartes: AccesAuxCartes = {
    lire: () => appeler<Cartes>('GET', '/api/cartes'),
    commander: (commande) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  let { vitesses } = partie;
  const reglerLeTemps = (reglees: Partial<VitessesDuTemps>) =>
    essayer(async () => {
      const { connecte, absence } = { ...vitesses, ...reglees };
      await appeler('POST', '/api/partie/vitesses', { connecte, absence });
      vitesses = { ...vitesses, connecte, absence };
    });
  const temps = { vitesses, regler: (connecte: number) => reglerLeTemps({ connecte }) };
  const depart: AccesAuDepart = {
    async lire() {
      const [avant, etatDesFinances, etatDesConsignes] = await Promise.all([appeler<AvantDePartir>('GET', '/api/avant-de-partir'), finances.lire(), consignes.lire()]);
      return { avant, finances: etatDesFinances, consignes: etatDesConsignes };
    },
    reglerLAbsence: (absence) => reglerLeTemps({ absence }),
  };
  const carte = afficherCarte(page, bassin, nomDeRegion(region), situationAffichee(partie), objectifs, consignes, forets, finances, retour, scieries, equipes, flotte, depot, marche, temps, depart, compte, encyclopedie, cartes, boutique);
  suivreLesLectures((fiche) => {
    if (!lues.has(fiche)) void cartes.commander({ type: 'fiche_lue', fiche });
    lues.add(fiche);
  });
  if (!encyclopedie.estVide()) rendreLesMotsCliquables(encyclopedie);
  await raconter(partie, carte);
}

// Le joueur quitte la partie : la page repart de l'accueil.
const puisRepartir = (route: string, contenu?: unknown) =>
  essayer(async () => {
    await appeler('POST', route, contenu);
    location.assign('/');
  });

const boutique: AccesALaBoutique = {
  lire: () => appeler<Boutique>('GET', '/api/boutique'),
  compter: (passage) => void essayer(() => appeler('POST', '/api/boutique/passage', passage)),
};

const compte: AccesAuCompte = {
  lire: () => appeler<Compte>('GET', '/api/compte'),
  donnees: () => appeler('GET', '/api/compte/export'),
  changerDePseudonyme: (pseudonyme) => essayer(() => appeler('POST', '/api/compte/pseudonyme', { pseudonyme })),
  changerDAdresse: (email) => essayer(() => appeler('POST', '/api/compte/adresse', { email })),
  seDeconnecter: (partout) => puisRepartir(partout ? '/api/deconnexion/partout' : '/api/deconnexion'),
  recommencer: () => puisRepartir('/api/partie/recommencer'),
  supprimer: () => puisRepartir('/api/compte/suppression'),
  modeTest: {
    async lire() {
      const { essai } = await lireLaPartie();
      return essai ? appeler<MondeDEssai>('GET', '/api/essai') : null;
    },
    entrer: (dedans) => puisRepartir('/api/essai/entrer', { dedans }),
    regler: (nom, valeur) => essayer(() => appeler('POST', '/api/essai/parametre', { nom, valeur })),
  },
};

// V10 : l'absence se raconte par-dessus la carte, puis la partie se suit d'elle-même.
async function raconter(partie: ReponseDePartie, carte: CarteOuverte): Promise<void> {
  const montrer = ({ retour, termine }: ReponseDePartie) => {
    if (retour !== null) carte.montrerLeRetour(retour, termine);
  };
  const atteinte = await rattraper(partie, montrer);
  if (atteinte !== partie) await carte.actualiser(situationAffichee(atteinte));
  montrer(atteinte);
  carte.montrerLeScenario();
  suivreLaPartie(atteinte.jour, carte);
}

// Onglet caché, rien n'est demandé : le joueur compte comme absent (U-0125). À son retour
// dans l'onglet, son absence se raconte comme s'il rouvrait le jeu.
function suivreLaPartie(jourAffiche: number, carte: CarteOuverte): void {
  const attente = setTimeout(suivre, MS_ENTRE_DEUX_LECTURES);
  document.addEventListener('visibilitychange', auRetour);

  function auRetour(): void {
    if (document.hidden) return;
    clearTimeout(attente);
    suivre();
  }

  function suivre(): void {
    document.removeEventListener('visibilitychange', auRetour);
    if (document.hidden) return suivreLaPartie(jourAffiche, carte);
    void lireLaPartie().then(async (partie) => {
      if (partie.jour !== jourAffiche) await carte.actualiser(situationAffichee(partie));
      if (partie.retour !== null) return raconter(partie, carte);
      carte.montrerLeScenario();
      return suivreLaPartie(partie.jour, carte);
    }).catch(() => suivreLaPartie(jourAffiche, carte)); // une coupure de réseau : on réessaie au tour suivant
  }
}

function avis(titre: string, texte: string): void {
  page.replaceChildren(element('main', { class: 'etape' }, element('h1', { tabindex: '-1' }, titre), element('p', { class: 'chapeau' }, texte)));
  page.querySelector('h1')?.focus();
}

// Sans session, ou avec un lien qui a déjà servi, le joueur demande un nouveau lien.
const comptes: AccesAuxComptes = {
  demanderUnLien: (email) => essayer(() => appeler('POST', '/api/connexion', { email })),
  inscrire: (inscription) => essayer(() => appeler('POST', '/api/compte', inscription)),
};

// Une nouvelle version des conditions doit être acceptée avant de jouer (U-0004).
const accord = { accepter: () => puisRepartir('/api/conditions'), refuser: () => void puisRepartir('/api/deconnexion') };

appliquerLaTailleDuTexte();
appliquerLesAnimations();
try {
  await ouvrirLaSession();
  await afficher();
} catch (erreur) {
  const code = erreur instanceof RefusDuServeur ? erreur.code : 'reseau';
  if (code === 'non_connecte') afficherLaConnexion(page, null, comptes);
  else if (code === 'conditions_a_accepter') demanderLAccord(page, mesDonnees(await compte.lire(), compte), accord);
  else if (code === 'lien_invalide_ou_expire') afficherLaConnexion(page, messageDeRefus(code), comptes);
  else avis('ForetBois', messageDeRefus(code));
}
