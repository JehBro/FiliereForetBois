// Enregistre un contenu dans un fichier de l'ordinateur du joueur.

import { element } from './elements';

export function enregistrer(contenu: unknown, nom: string): void {
  const adresse = URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 2)], { type: 'application/json' }));
  element('a', { href: adresse, download: nom }).click();
  URL.revokeObjectURL(adresse);
}
