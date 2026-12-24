// Champs, listes et formulaires communs à plusieurs écrans.

import type { Ligne } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { element } from './elements';

export const EN_ATTENTE = 'Demande envoyée. La réponse arrive au prochain jour de jeu, dans quelques minutes.';
const MONTANT_ILLISIBLE = 'Écrivez un montant en euros, par exemple 25 000.';

export const aide = (texte: string) => element('p', { class: 'aide' }, texte);

export const lignes = (contenu: Ligne[]) =>
  element('dl', { class: 'fiche-lignes' }, ...contenu.map(([intitule, valeur]) => element('div', {}, element('dt', {}, intitule), element('dd', {}, valeur))));

export const choixDeLaDuree = (min: number, max: number): HTMLSelectElement =>
  element('select', {}, ...Array.from({ length: max - min + 1 }, (_, i) => element('option', { value: String(min + i) }, `${min + i} ans`)));

export function champDeMontant(intitule: string, centimes: number | null): { bloc: HTMLElement; saisie: HTMLInputElement } {
  const valeur = centimes === null ? '' : montantExact(centimes).replace(/\s?€/, '');
  const saisie = element('input', { type: 'text', inputmode: 'numeric', size: '10', value: valeur });
  return { saisie, bloc: element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, saisie, '€')) };
}

// Une décision : ce qu'elle coûte et ce qu'elle fait, puis un seul bouton (U-0097).
export function bloc<C>(titre: string | null, contenu: HTMLElement[], bouton: string, commander: (commande: C) => Promise<string | null>, preparer: () => C | null): HTMLElement {
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, bouton);
  const message = element('p', { class: 'message', role: 'alert' });
  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, ...(titre === null ? [] : [element('h3', {}, titre)]), ...contenu, message, envoyer);
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const commande = preparer();
    if (commande === null) {
      message.textContent = MONTANT_ILLISIBLE;
      return;
    }
    envoyer.disabled = true;
    // Reçue, la fiche se redessine et dit que la demande est partie.
    void commander(commande).then((refus) => {
      message.textContent = refus ?? '';
      envoyer.disabled = refus === null;
    });
  });
  return formulaire;
}
