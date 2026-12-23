// Une barre d'onglets et la page de l'onglet ouvert ; les flèches passent de l'un à l'autre.
// `ouvert` garde le rang de l'onglet choisi, pour redessiner la fiche sans en changer.

import { element } from './elements';

export function onglets(nomDeLaBarre: string, prefixe: string, liste: { nom: string; contenu: () => HTMLElement[] }[], ouvert = { rang: 0 }): HTMLElement[] {
  const page = element('div', { class: 'fiche-page', role: 'tabpanel', id: `${prefixe}-page` });
  const barre = element('div', { class: 'fiche-onglets', role: 'tablist', 'aria-label': nomDeLaBarre });
  const boutons = liste.map(({ nom }, rang) => {
    const bouton = element('button', { type: 'button', role: 'tab', id: `${prefixe}-onglet-${rang}`, 'aria-controls': `${prefixe}-page` }, nom);
    bouton.addEventListener('click', () => ouvrir(rang));
    return bouton;
  });
  const ouvrir = (rang: number) => {
    ouvert.rang = rang;
    boutons.forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === rang));
      b.tabIndex = i === rang ? 0 : -1;
    });
    page.setAttribute('aria-labelledby', `${prefixe}-onglet-${rang}`);
    page.replaceChildren(...liste[rang].contenu());
  };
  barre.addEventListener('keydown', (e) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (pas === undefined) return;
    const suivant = (boutons.findIndex((b) => b === document.activeElement) + pas + boutons.length) % boutons.length;
    ouvrir(suivant);
    boutons[suivant].focus();
  });
  barre.append(...boutons);
  ouvrir(ouvert.rang);
  return [barre, page];
}
