// Les conditions d'utilisation : à lire à l'inscription et depuis le compte, à accepter de nouveau
// quand elles changent (U-0004, D-0329 P1).

import {
  ADRESSE_DE_LA_CNIL, CHAPEAU_DE_LA_CONFIDENTIALITE, CHAPEAU_DES_CONDITIONS, COLONNES_DES_DONNEES, CONDITIONS, CONFIDENTIALITE, DONNEES_GARDEES, RESPONSABLE, TITRE_DES_DONNEES, type Partie,
} from '../vues/conditions';
import { creerEcran } from './ecran';
import { element } from './elements';

const paragraphe = ({ titre, texte }: Partie) => element('p', {}, ...(titre === '' ? [] : [element('strong', {}, titre), ' ']), texte);

export function texteDesConditions(): HTMLElement[] {
  const ligne = (balise: 'th' | 'td', cases: string[]) => element('tr', {}, ...cases.map((c) => element(balise, {}, c)));
  return [
    element('section', { class: 'conditions' }, element('h2', {}, 'Conditions d’utilisation'), element('p', {}, CHAPEAU_DES_CONDITIONS), ...CONDITIONS.map(paragraphe)),
    element('section', { class: 'conditions' },
      element('h2', {}, 'Politique de confidentialité'), element('p', {}, CHAPEAU_DE_LA_CONFIDENTIALITE), paragraphe(RESPONSABLE), element('p', {}, element('strong', {}, TITRE_DES_DONNEES)),
      element('table', {}, element('thead', {}, ligne('th', COLONNES_DES_DONNEES)), element('tbody', {}, ...DONNEES_GARDEES.map((d) => ligne('td', d)))),
      ...CONFIDENTIALITE.map(paragraphe),
      element('p', {}, element('a', { href: ADRESSE_DE_LA_CNIL, target: '_blank', rel: 'noopener noreferrer' }, 'cnil.fr'))),
  ];
}

export function ouvrirLesConditions(): void {
  creerEcran('Règles et confidentialité').contenu.append(...texteDesConditions());
}

export function boutonDesConditions(): HTMLButtonElement {
  const bouton = element('button', { class: 'bouton-retour', type: 'button' }, 'Lire les conditions d’utilisation');
  bouton.addEventListener('click', ouvrirLesConditions);
  return bouton;
}

// Une nouvelle version : la partie attend la réponse. Qui refuse peut reprendre ses données et partir.
export function demanderLAccord(page: HTMLElement, siRefus: HTMLElement[], { accepter, refuser }: { accepter(): Promise<string | null>; refuser(): void }): void {
  const titre = element('h1', { tabindex: '-1' }, 'Les règles ont changé');
  const message = element('p', { class: 'message', role: 'alert' });
  const oui = element('button', { class: 'bouton', type: 'button' }, 'J’accepte');
  const non = element('button', { class: 'bouton-retour', type: 'button' }, 'Me déconnecter');
  oui.addEventListener('click', () => {
    oui.disabled = true;
    void accepter().then((refus) => {
      message.textContent = refus ?? '';
      oui.disabled = false;
    });
  });
  non.addEventListener('click', refuser);
  page.replaceChildren(element('main', { class: 'etape' }, titre, element('p', { class: 'chapeau' }, 'Lis-les, puis accepte-les pour continuer ta partie.'), ...texteDesConditions(), message, element('div', { class: 'actions' }, oui, non), ...siRefus));
  titre.focus();
}
