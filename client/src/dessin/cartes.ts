// Dessin de V13 (D-0274 point 3) : une grille par collection. Une carte qui manque reste en
// silhouette ; la rareté se lit au cadre et au mot.

import silhouette from 'lucide-static/icons/tree-pine.svg';
import type { CommandeDeCarte } from '../../../noyau/src/partie-assemblee/cartes-du-joueur';
import { avancement, commentGagnerDesCartes, estComplete, etatDeLaCarte, NOMS_DES_RARETES, recompense, type Carte, type Cartes, type Collection } from '../vues/cartes';
import { montantExact } from '../vues/montants';
import { aide, EN_ATTENTE } from './champs';
import { dessin, element } from './elements';

export interface AccesAuxCartes {
  lire(): Promise<Cartes>;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  commander(commande: CommandeDeCarte): Promise<string | null>;
}

export function mesCartes(cartes: Cartes, acces: AccesAuxCartes, ouvrirLaFiche: (fiche: string) => void): HTMLElement[] {
  return [aide(commentGagnerDesCartes(cartes)), ...cartes.collections.map((c) => collection(c, cartes, acces, ouvrirLaFiche))];
}

function collection(siennes: Collection, cartes: Cartes, acces: AccesAuxCartes, ouvrirLaFiche: (fiche: string) => void): HTMLElement {
  return element('section', { class: 'collection' },
    element('h2', {}, siennes.nom, element('span', { class: 'aide' }, ` ${avancement(siennes)}`)),
    element('ul', { class: 'grille-de-cartes' }, ...siennes.cartes.map((c) => element('li', {}, uneCarte(c, cartes, acces, ouvrirLaFiche)))),
    element('p', { class: estComplete(siennes) ? 'collection-complete' : 'aide' }, recompense(siennes)));
}

function uneCarte(carte: Carte, cartes: Cartes, acces: AccesAuxCartes, ouvrirLaFiche: (fiche: string) => void): HTMLElement {
  const etat = etatDeLaCarte(carte, cartes);
  const cadre = element('article', { class: `carte-a-collectionner rarete-${carte.rarete}${etat === 'gagnee' ? '' : ' manquante'}` });
  const lire = element('button', { class: 'ventes-voir', type: 'button' }, carte.titre);
  lire.addEventListener('click', () => ouvrirLaFiche(carte.fiche));
  cadre.append(dessin(silhouette, 'carte-image'), lire, element('p', { class: 'carte-rarete' }, `${NOMS_DES_RARETES[carte.rarete]}${etat === 'gagnee' ? '' : ', à gagner'}`));
  if (etat === 'gagnee') return cadre;
  const pied = element('div', { class: 'carte-pied', 'aria-live': 'polite' });
  if (etat === 'en_attente') pied.append(aide(EN_ATTENTE));
  else pied.append(acheter(carte, etat === 'trop_chere', cartes, acces, pied));
  cadre.append(pied);
  return cadre;
}

function acheter({ fiche, titre, prixCentimes }: Carte, tropChere: boolean, cartes: Cartes, { commander }: AccesAuxCartes, pied: HTMLElement): HTMLElement {
  const bouton = element('button', { class: 'bouton-retour', type: 'button', 'aria-label': `Acheter la carte « ${titre} » pour ${montantExact(prixCentimes)}`, ...(tropChere ? { disabled: '', title: 'Votre trésorerie ne suffit pas.' } : {}) }, `Acheter, ${montantExact(prixCentimes)}`);
  bouton.addEventListener('click', () => {
    bouton.disabled = true;
    void commander({ type: 'acheter_une_carte', fiche }).then((refus) => {
      if (refus === null) cartes.enAttente.push(fiche);
      pied.replaceChildren(aide(refus ?? EN_ATTENTE));
    });
  });
  return bouton;
}
