// Un écran ouvert par-dessus la carte : son titre, sa croix, et un contenu lu au serveur.

import croix from 'lucide-static/icons/x.svg';
import { dessin, element } from './elements';
import { tutorielDe } from './tutoriel';

export interface Ecran {
  dialogue: HTMLDialogElement;
  contenu: HTMLElement;
  fermer(): void;
}

// Deux écrans l'un sur l'autre ne peuvent pas porter le même identifiant de titre.
export function creerEcran(titre: string, idDuTitre = 'ecran-titre'): Ecran {
  const croixDeFermeture = element('button', { class: 'carte-fermer', type: 'button', 'aria-label': 'Fermer' }, dessin(croix, 'icone'));
  const contenu = element('div', { class: 'ecran-contenu' });
  const tutoriel = tutorielDe(titre);
  const dialogue = element('dialog', { class: 'ecran', 'aria-labelledby': idDuTitre }, element('h1', { id: idDuTitre }, titre), croixDeFermeture, ...(tutoriel === null ? [] : [tutoriel]), contenu);
  const fermer = () => dialogue.close();
  croixDeFermeture.addEventListener('click', fermer);
  dialogue.addEventListener('close', () => dialogue.remove());
  document.body.append(dialogue);
  dialogue.showModal();
  return { dialogue, contenu, fermer };
}

export async function ouvrirEcran<T>(titre: string, attente: string, echec: string, lire: () => Promise<T>, remplir: (lu: T, fermer: () => void) => HTMLElement[]): Promise<void> {
  const { contenu, fermer } = creerEcran(titre);
  contenu.append(element('p', { role: 'status' }, attente));
  try {
    contenu.replaceChildren(...remplir(await lire(), fermer));
  } catch {
    contenu.replaceChildren(element('p', { class: 'message' }, `${echec} Fermez cet écran et réessayez.`));
  }
}
