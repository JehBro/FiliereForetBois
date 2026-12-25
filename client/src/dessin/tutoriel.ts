// Dessin des tutoriels courts : une étape à la fois, en haut de l'écran qu'ils expliquent.

import { ecransExpliques, etapesDuTutoriel } from '../vues/tutoriels';
import { element } from './elements';
import { lireLeRangement, ranger } from './rangement';

const cle = (titre: string) => `tutoriel_vu:${titre}`;

export function revoirLesTutoriels(): void {
  ecransExpliques().forEach((titre) => ranger(cle(titre), 'non'));
}

// null si l'écran n'a pas de tutoriel, ou si le joueur l'a déjà lu ou passé.
export function tutorielDe(titre: string): HTMLElement | null {
  const etapes = etapesDuTutoriel(titre);
  if (etapes.length === 0 || lireLeRangement(cle(titre)) === 'oui') return null;
  let rang = 0;
  const texte = element('p', { role: 'status' });
  const avancement = element('span', { class: 'aide' });
  const suivant = element('button', { class: 'bouton', type: 'button' });
  const passer = element('button', { class: 'bouton-retour', type: 'button' }, 'Passer');
  const cadre = element('aside', { class: 'tutoriel', 'aria-label': 'Tutoriel' }, texte, element('div', { class: 'tutoriel-actions' }, suivant, passer, avancement));
  const montrer = () => {
    const derniere = rang === etapes.length - 1;
    texte.textContent = etapes[rang];
    avancement.textContent = etapes.length === 1 ? '' : `${rang + 1} sur ${etapes.length}`;
    suivant.textContent = derniere ? 'J’ai compris' : 'Suivant';
    passer.hidden = derniere;
  };
  const finir = () => {
    ranger(cle(titre), 'oui');
    cadre.remove();
  };
  suivant.addEventListener('click', () => {
    if (++rang === etapes.length) finir();
    else montrer();
  });
  passer.addEventListener('click', finir);
  montrer();
  return cadre;
}
