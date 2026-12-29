// Dessin de la gestion : la liste des offres et le contrat dans la fiche (U-0110), le gestionnaire du
// joueur (U-0111).

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { nomDeLEssence } from '../vues/fiche-de-parcelle';
import { lesPlusProductivesDAbord, ligneDeLaForet, lignesDeLOffre, lignesDuContrat, lignesDuGestionnaire, lignesDuGestionnaireAChercher, lireVolume, PHRASE_DE_LA_GESTION, PHRASE_DU_GESTIONNAIRE, type ForetAGerer, type VueDeGestion, type VueDuGestionnaire } from '../vues/gestion';
import type { Commander } from './actions-de-parcelle';
import { aide, bloc, lignes } from './champs';
import { element } from './elements';

const POUR_CENT = 100;
const TAUX_PROPOSES_EN_PLUS = 7;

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

export function confierMesForets(unite: number, gestionnaire: VueDuGestionnaire, commander: Commander): HTMLElement[] {
  const { contrat } = gestionnaire;
  if (contrat !== null) {
    const contenu = [lignes(lignesDuGestionnaire(gestionnaire, contrat))];
    if (contrat.finLe !== null) return [element('h3', {}, 'Votre gestionnaire'), ...contenu];
    return [bloc<CommandeDeForet>('Votre gestionnaire', contenu, `Reprendre mes forêts dans ${gestionnaire.preavisMois} mois`, commander, () => ({ type: 'reprendre_la_gestion', unite }))];
  }
  const volume = element('input', { type: 'text', inputmode: 'numeric', size: '10' });
  const minimum = Math.round(gestionnaire.tauxMinimum * POUR_CENT);
  const part = element('select', {}, ...Array.from({ length: TAUX_PROPOSES_EN_PLUS + 1 }, (_, i) => element('option', { value: String(minimum + i) }, `${minimum + i} %`)));
  return [bloc<CommandeDeForet>('Confier mes forêts à un gestionnaire', [
    aide(PHRASE_DU_GESTIONNAIRE),
    lignes(lignesDuGestionnaireAChercher(gestionnaire)),
    element('label', { class: 'consigne-champ' }, element('span', {}, `Volume à ne pas dépasser en ${gestionnaire.dureeAns} ans`), element('span', { class: 'consigne-saisie' }, volume, 'm³')),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Sa part des ventes'), element('span', { class: 'consigne-saisie' }, part)),
  ], 'Confier mes forêts', commander, () => {
    const volumeMaxM3 = lireVolume(volume.value);
    return volumeMaxM3 === null ? null : { type: 'confier_la_gestion', unite, volumeMaxM3, taux: Number(part.value) / POUR_CENT };
  }, 'Écrivez un volume en m³, par exemple 500.')];
}
