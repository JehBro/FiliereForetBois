// Dessin de la gestion pour autrui (U-0110) : la liste des offres, et le contrat dans la fiche.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { nomDeLEssence } from '../vues/fiche-de-parcelle';
import { lesPlusProductivesDAbord, ligneDeLaForet, lignesDeLOffre, lignesDuContrat, PHRASE_DE_LA_GESTION, type ForetAGerer, type VueDeGestion } from '../vues/gestion';
import type { Commander } from './actions-de-parcelle';
import { aide, bloc, lignes } from './champs';
import { element } from './elements';

const LIGNES_AFFICHEES_MAX = 100;

export function listeDesForetsAGerer(forets: ForetAGerer[], choisir: (unite: number) => void): HTMLElement[] {
  if (forets.length === 0) return [element('p', {}, 'Aucun propriétaire ne cherche de gestionnaire. De nouvelles offres arrivent chaque 1er janvier.')];
  const visibles = lesPlusProductivesDAbord(forets).slice(0, LIGNES_AFFICHEES_MAX);
  const nombre = `${forets.length} forêt${forets.length > 1 ? 's' : ''}${visibles.length < forets.length ? `, les ${visibles.length} plus productives affichées` : ''}.`;
  const lignesDuTableau = visibles.map((f) => {
    const voir = element('button', { class: 'ventes-voir', type: 'button' }, `Parcelle ${f.unite + 1}`);
    voir.addEventListener('click', () => choisir(f.unite));
    return element('tr', {}, element('td', {}, voir), ...ligneDeLaForet(f, nomDeLEssence(f.essencePrincipale)).map((texte) => element('td', {}, texte)));
  });
  const entetes = ['Forêt', 'Surface', 'Parcelles', 'Essence principale', 'Volume à ne pas dépasser'];
  return [
    aide(PHRASE_DE_LA_GESTION),
    element('p', { class: 'aide' }, nombre),
    element('table', { class: 'ventes' }, element('thead', {}, element('tr', {}, ...entetes.map((t) => element('th', { scope: 'col' }, t)))), element('tbody', {}, ...lignesDuTableau)),
  ];
}

export function gererCetteForet(unite: number, gestion: VueDeGestion, commander: Commander): HTMLElement[] {
  if (gestion.contrat === null) {
    return [bloc<CommandeDeForet>('Gérer cette forêt', [aide(PHRASE_DE_LA_GESTION), lignes(lignesDeLOffre(gestion))], 'Accepter la gestion', commander, () => ({ type: 'prendre_en_gestion', unite }))];
  }
  const contenu = [lignes(lignesDuContrat(gestion, gestion.contrat))];
  if (gestion.contrat.finLe !== null) return [element('h3', {}, 'Gestion de cette forêt'), ...contenu];
  return [bloc<CommandeDeForet>('Gestion de cette forêt', contenu, `Partir dans ${gestion.preavisMois} mois`, commander, () => ({ type: 'rendre_la_gestion', unite }))];
}
