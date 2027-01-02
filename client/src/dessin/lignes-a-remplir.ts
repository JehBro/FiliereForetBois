// Des lignes que le joueur ajoute, remplit et retire : la consigne d'achat, les semaines d'achats et de camions.

import retirer from 'lucide-static/icons/trash-2.svg';
import type { ChampAffiche, Saisie } from '../vues/consignes';
import { dessin, element } from './elements';

// `change` : appelée après chaque changement de ce champ.
export function champASaisir({ nom, intitule, unite, choix }: ChampAffiche, saisie: Saisie, change: () => void): HTMLElement {
  const valeur = saisie[nom] ?? '';
  const controle = choix === undefined
    ? element('input', { type: 'text', inputmode: 'decimal', size: '6', value: valeur })
    : element('select', {}, ...(valeur === '' ? [element('option', { value: '' }, 'À choisir')] : []), ...choix.map((c) => element('option', { value: c.valeur, ...(c.valeur === valeur ? { selected: '' } : {}) }, c.libelle)));
  controle.addEventListener(choix === undefined ? 'input' : 'change', () => {
    saisie[nom] = controle.value;
    change();
  });
  return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, controle, unite));
}

// Change `lignes` sur place.
export function lignesARemplir(champs: ChampAffiche[], lignes: Saisie[], change: () => void): HTMLElement {
  const page = element('div', { class: 'consigne-reglages' });
  const ajouter = element('button', { class: 'bouton-retour', type: 'button' }, 'Ajouter une ligne');
  ajouter.addEventListener('click', () => {
    lignes.push({});
    dessiner();
    change();
  });
  dessiner();
  return page;

  function dessiner(): void {
    page.replaceChildren(...lignes.map((ligne, rang) => {
      const oter = element('button', { class: 'consigne-retirer', type: 'button', 'aria-label': `Retirer la ligne ${rang + 1}`, title: 'Retirer la ligne' }, dessin(retirer, 'icone'));
      oter.addEventListener('click', () => {
        lignes.splice(rang, 1);
        dessiner();
        change();
      });
      return element('div', { class: 'consigne-ligne', role: 'group', 'aria-label': `Ligne ${rang + 1}` }, ...champs.map((c) => champASaisir(c, ligne, change)), oter);
    }), ajouter);
  }
}
