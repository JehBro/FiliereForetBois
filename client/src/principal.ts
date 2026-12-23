// Entrée du client : ouvre la session si l'adresse porte un lien, puis demande au serveur
// quel écran montrer.

import { element } from './dessin/elements';
import { afficherPremierLancement } from './dessin/premier-lancement';
import { appeler, RefusDuServeur } from './serveur';
import { messageDeRefus, type PropositionDeDepart } from './vues/premier-lancement';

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
    // V1, la carte du bassin, n'est pas encore dessinée.
    avis('Votre partie a commencé', 'La carte de votre bassin n’est pas encore construite.');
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

function avis(titre: string, texte: string): void {
  page.replaceChildren(element('main', { class: 'etape' }, element('h1', { tabindex: '-1' }, titre), element('p', { class: 'chapeau' }, texte)));
  page.querySelector('h1')?.focus();
}

const refus = await essayer(async () => {
  await ouvrirLaSession();
  await afficher();
});
if (refus !== null) avis('ForetBois', refus);
