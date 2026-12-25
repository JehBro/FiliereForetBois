// La page de connexion par lien (U-0006, D-0062). La réponse est la même que le compte existe ou non.

import { dessin, element } from './elements';
import { logo } from './icones';

// `demander` rend null si la demande est reçue, sinon la phrase à montrer.
export function afficherLaConnexion(page: HTMLElement, avis: string | null, demander: (email: string) => Promise<string | null>): void {
  const saisie = element('input', { type: 'email', name: 'email', autocomplete: 'email', required: '' });
  const message = element('p', { class: 'message', role: 'alert' }, avis ?? '');
  const confirmation = element('p', { role: 'status' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Recevoir un lien');
  const formulaire = element('form', { class: 'formulaire', novalidate: '' }, element('label', {}, 'Votre adresse e-mail', saisie), message, envoyer, confirmation);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    envoyer.disabled = true;
    const refus = await demander(saisie.value.trim());
    message.textContent = refus ?? '';
    confirmation.textContent = refus === null ? 'Si cette adresse a un compte, un lien vient de partir. Ouvrez-le depuis cet appareil.' : '';
    envoyer.disabled = false;
  });
  const titre = element('h1', { tabindex: '-1' }, 'Se connecter à ForetBois');
  page.replaceChildren(
    element('header', { class: 'entete' }, element('p', { class: 'marque' }, dessin(logo, 'icone'), 'ForetBois')),
    element('main', { class: 'etape' }, titre, element('p', { class: 'chapeau' }, 'Pas de mot de passe : nous vous envoyons un lien, qui sert une seule fois.'), formulaire),
  );
  titre.focus();
}
