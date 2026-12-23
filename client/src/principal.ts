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
import type { VueDeParcelle } from './vues/fiche-de-parcelle';
import { messageDAttente, messageDeRefus, nomDeRegion, type PropositionDeDepart } from './vues/premier-lancement';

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
  region: string;
  date: DateDeJeu;
  termine: boolean;
  resteAvantLArrivee: number;
  piste: Piste;
}

// Le serveur calcule par tranches : on redemande tant qu'il n'a pas rejoint la date du jour.
async function rejoindreLaPartie(): Promise<ReponseDePartie> {
  for (;;) {
    const reponse = await appeler<ReponseDePartie>('GET', '/api/partie');
    if (reponse.termine) return reponse;
    avis(...messageDAttente(reponse.resteAvantLArrivee, dateEnClair(reponse.date)));
  }
}

async function afficherLeBassin(): Promise<void> {
  const { region, date, piste } = await rejoindreLaPartie();
  const fond = await appeler<FondDeCarte>('GET', `/cartes/${region}.json`);
  // La vue de la partie ne dit pas encore ce que le joueur possède.
  const bassin = new Bassin(fond, new Set());
  // La carte (et sa bibliothèque 3D) ne se charge qu'à ce moment.
  const { afficherCarte } = await import('./dessin/carte');
  const objectifs = {
    piste,
    // Le joueur n'a encore aucune action : rien ne peut être atteint. Le serveur le dira avec elles.
    atteints: [],
    suivre: (suivie: Piste) => essayer(() => appeler('POST', '/api/objectifs', { piste: suivie })),
  };
  const consignes = {
    lire: () => appeler<ConsignesDuJoueur>('GET', '/api/consignes'),
    regler: (consigne: Consigne) => essayer(() => appeler('POST', '/api/partie/commandes', { type: 'regler_consigne', consigne })),
  };
  afficherCarte(page, bassin, { region: nomDeRegion(region), date: dateEnClair(date) }, objectifs, consignes, async (unites) =>
    (await appeler<{ parcelles: VueDeParcelle[] }>('GET', `/api/parcelles?unites=${unites.join(',')}`)).parcelles);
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
