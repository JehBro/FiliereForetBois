// Entrée du client : ouvre la session si l'adresse porte un lien, puis demande au serveur
// quel écran montrer.

import type { FondDeCarte } from '../../noyau/src/bassin/fond-de-carte';
import type { Consigne } from '../../noyau/src/supply/consignes';
import { element } from './dessin/elements';
import { afficherPremierLancement } from './dessin/premier-lancement';
import { appeler, RefusDuServeur } from './serveur';
import { Bassin, dateEnClair, type DateDeJeu } from './vues/bassin';
import type { ConsignesDuJoueur } from './vues/consignes';
import type { Piste } from './vues/objectifs';
import type { CommandeDeForet } from '../../noyau/src/partie-assemblee/commandes-de-foret';
import type { SituationDuJoueur } from '../../noyau/src/partie-assemblee/vue-des-parcelles';
import type { VueDeParcelle } from './vues/fiche-de-parcelle';
import type { ForetAVendre } from './vues/forets-a-vendre';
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
  date: DateDeJeu;
  termine: boolean;
  resteAvantLArrivee: number;
  piste: Piste;
  situation: SituationDuJoueur<DateDeJeu>;
}

// Le serveur calcule par tranches : on redemande tant qu'il n'a pas rejoint la date du jour.
async function rejoindreLaPartie(): Promise<ReponseDePartie> {
  for (;;) {
    const reponse = await appeler<ReponseDePartie>('GET', '/api/partie');
    if (reponse.termine) return reponse;
    avis(...messageDAttente(reponse.resteAvantLArrivee, dateEnClair(reponse.date)));
  }
}

const situationAffichee = ({ date, situation }: ReponseDePartie) => ({ ...situation, date: dateEnClair(date) });

async function afficherLeBassin(): Promise<void> {
  const partie = await rejoindreLaPartie();
  const { region, piste, situation } = partie;
  const fond = await appeler<FondDeCarte>('GET', `/cartes/${region}.json`);
  const bassin = new Bassin(fond, new Set(situation.miennes));
  // La carte (et sa bibliothèque 3D) ne se charge qu'à ce moment.
  const { afficherCarte } = await import('./dessin/carte');
  const objectifs = {
    piste,
    atteints: situation.objectifsAtteints,
    suivre: (suivie: Piste) => essayer(() => appeler('POST', '/api/objectifs', { piste: suivie })),
  };
  const consignes = {
    lire: () => appeler<ConsignesDuJoueur>('GET', '/api/consignes'),
    regler: (consigne: Consigne) => essayer(() => appeler('POST', '/api/partie/commandes', { type: 'regler_consigne', consigne })),
  };
  const forets = {
    parcelles: async (unites: number[]) => (await appeler<{ parcelles: VueDeParcelle[] }>('GET', `/api/parcelles?unites=${unites.join(',')}`)).parcelles,
    aVendre: async () => (await appeler<{ forets: ForetAVendre[] }>('GET', '/api/forets')).forets,
    commander: (commande: CommandeDeForet) => essayer(() => appeler('POST', '/api/partie/commandes', commande)),
  };
  const actualiser = afficherCarte(page, bassin, nomDeRegion(region), situationAffichee(partie), objectifs, consignes, forets);
  suivreLaPartie(partie, actualiser);
}

// Onglet caché, rien n'est demandé : le joueur compte comme absent (U-0125).
function suivreLaPartie(depart: ReponseDePartie, actualiser: (situation: ReturnType<typeof situationAffichee>) => void): void {
  let { jour } = depart;
  setInterval(() => {
    if (document.hidden) return;
    void appeler<ReponseDePartie>('GET', '/api/partie').then((partie) => {
      if (partie.jour === jour) return;
      jour = partie.jour;
      actualiser(situationAffichee(partie));
    }, () => undefined); // une coupure de réseau : on réessaie au tour suivant
  }, MS_ENTRE_DEUX_LECTURES);
}

function avis(titre: string, texte: string): void {
  page.replaceChildren(element('main', { class: 'etape' }, element('h1', { tabindex: '-1' }, titre), element('p', { class: 'chapeau' }, texte)));
  page.querySelector('h1')?.focus();
}

const refus = await essayer(async () => {
  await ouvrirLaSession();
  await afficher();
});
if (refus !== null) avis('ForetBois', refus);
