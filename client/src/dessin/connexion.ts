// Les pages sans compte ouvert : se connecter par lien (U-0006, D-0062) et s'inscrire (U-0002, U-0004,
// D-0329 P1). La réponse à une demande de lien est la même que le compte existe ou non.

import { boutonDesConditions } from './conditions';
import { dessin, element } from './elements';
import { logo } from './icones';

export interface AccesAuxComptes {
  // Rendent null si la demande est reçue, sinon la phrase à montrer.
  demanderUnLien(email: string): Promise<string | null>;
  inscrire(inscription: { email: string; pseudonyme: string; conditionsAcceptees: boolean }): Promise<string | null>;
}

export function afficherLaConnexion(page: HTMLElement, avis: string | null, acces: AccesAuxComptes): void {
  const email = saisieDeLAdresse();
  const versLInscription = lien('Créer un compte', () => afficherLInscription(page, acces));
  const formulaire = formulaireDeCompte('Recevoir un lien', avis, [element('label', {}, 'Votre adresse e-mail', email)], () => acces.demanderUnLien(email.value.trim()), 'Si cette adresse a un compte, un lien vient de partir. Ouvrez-le depuis cet appareil.');
  montrer(page, 'Se connecter à ForetBois', 'Pas de mot de passe : nous vous envoyons un lien, qui sert une seule fois.', formulaire, element('p', {}, 'Pas encore de compte ? ', versLInscription));
}

export function afficherLInscription(page: HTMLElement, acces: AccesAuxComptes): void {
  const email = saisieDeLAdresse();
  const pseudonyme = element('input', { type: 'text', name: 'pseudonyme', autocomplete: 'nickname', maxlength: '30', required: '' });
  const accord = element('input', { type: 'checkbox', name: 'accord' });
  const champs = [
    element('label', {}, 'Votre adresse e-mail', email),
    element('label', {}, 'Votre pseudonyme', pseudonyme),
    element('p', { class: 'aide' }, 'Les autres joueurs le voient. Ne mettez pas votre vrai nom.'),
    boutonDesConditions(),
    element('label', { class: 'accord' }, accord, 'J’accepte les conditions d’utilisation'),
  ];
  const envoyer = () => acces.inscrire({ email: email.value.trim(), pseudonyme: pseudonyme.value.trim(), conditionsAcceptees: accord.checked });
  const formulaire = formulaireDeCompte('Créer mon compte', null, champs, envoyer, 'C’est fait. Ouvrez le lien que nous venons de vous envoyer par e-mail, depuis cet appareil.');
  montrer(page, 'Créer un compte ForetBois', 'Le jeu est gratuit. Il faut une adresse e-mail et un pseudonyme, rien d’autre.', formulaire, element('p', {}, 'Déjà un compte ? ', lien('Se connecter', () => afficherLaConnexion(page, null, acces))));
}

const saisieDeLAdresse = () => element('input', { type: 'email', name: 'email', autocomplete: 'email', required: '' });

function lien(texte: string, ouvrir: () => void): HTMLButtonElement {
  const bouton = element('button', { class: 'bouton-retour', type: 'button' }, texte);
  bouton.addEventListener('click', ouvrir);
  return bouton;
}

function formulaireDeCompte(action: string, avis: string | null, champs: HTMLElement[], demander: () => Promise<string | null>, recu: string): HTMLFormElement {
  const message = element('p', { class: 'message', role: 'alert' }, avis ?? '');
  const confirmation = element('p', { role: 'status' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, action);
  const formulaire = element('form', { class: 'formulaire', novalidate: '' }, ...champs, message, envoyer, confirmation);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    envoyer.disabled = true;
    const refus = await demander();
    message.textContent = refus ?? '';
    confirmation.textContent = refus === null ? recu : '';
    envoyer.disabled = false;
  });
  return formulaire;
}

function montrer(page: HTMLElement, nom: string, chapeau: string, ...contenu: HTMLElement[]): void {
  const titre = element('h1', { tabindex: '-1' }, nom);
  page.replaceChildren(
    element('header', { class: 'entete' }, element('p', { class: 'marque' }, dessin(logo, 'icone'), 'ForetBois')),
    element('main', { class: 'etape' }, titre, element('p', { class: 'chapeau' }, chapeau), ...contenu),
  );
  titre.focus();
}
