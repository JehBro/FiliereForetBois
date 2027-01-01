// Dessin des séries de forêts dans la fiche d'une parcelle (U-0167, D-0384 P2).

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { VueDeParcelle } from '../vues/fiche-de-parcelle';
import { A_QUOI_SERT_UNE_SERIE, boutonDuDebroussaillement, choixDeCoupe, choixDeGarantieDeSerie, COMMENT_SE_VEND_UNE_SERIE, compositionDeLaSerie, nomDeLaForetLibre, SERIE_A_COMPLETER, type SerieDuJoueur } from '../vues/series';
import type { Commander } from './actions-de-parcelle';
import { aide, bloc } from './champs';
import { element } from './elements';

const champDeChoix = (intitule: string, choix: HTMLSelectElement) =>
  element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, choix));
const listeDe = (textes: string[]) => element('select', {}, ...textes.map((texte, rang) => element('option', { value: String(rang) }, texte)));

export function gererEnSerie({ unite, serie }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (serie === null) return [];
  if (serie.actuelle !== null) return ordonnerALaSerie(unite, serie.actuelle, commander);
  if (serie.libres.length === 0) return [];
  const cases = serie.libres.map((foret) => ({ foret, saisie: element('input', { type: 'checkbox' }) }));
  return [bloc<CommandeDeForet>('Gérer en série', [
    aide(A_QUOI_SERT_UNE_SERIE),
    ...cases.map(({ foret, saisie }) => element('label', { class: 'case-a-cocher' }, saisie, element('span', {}, nomDeLaForetLibre(foret)))),
  ], 'Former la série', commander, () => {
    const avec = cases.filter(({ saisie }) => saisie.checked).map(({ foret }) => foret.unite);
    return avec.length === 0 ? null : { type: 'former_une_serie', unite, avec };
  }, SERIE_A_COMPLETER)];
}

function ordonnerALaSerie(unite: number, serie: SerieDuJoueur, commander: Commander): HTMLElement[] {
  const { coupes, garanties, debroussaillement } = serie;
  const coupe = listeDe(coupes.map(choixDeCoupe));
  const canal = element('select', {}, element('option', { value: 'seance' }, 'En séance, aux enchères'), element('option', { value: 'gre' }, 'De gré à gré, dès que possible'));
  const garantie = listeDe(garanties.map(choixDeGarantieDeSerie));
  return [
    element('section', {}, element('h3', {}, 'Série de forêts'), element('p', {}, compositionDeLaSerie(serie))),
    ...(coupes.length === 0 ? [] : [bloc<CommandeDeForet>(null, [aide(COMMENT_SE_VEND_UNE_SERIE), champDeChoix('Coupe', coupe), champDeChoix('Vente', canal)], 'Vendre ces coupes', commander, () => ({ type: 'ordonner_a_la_serie', unite, ordre: 'coupe', coupe: coupes[Number(coupe.value)].sorte, enSeance: canal.value === 'seance' }))]),
    ...(garanties.length === 0 ? [] : [bloc<CommandeDeForet>(null, [champDeChoix('Garantie', garantie)], 'Assurer la série', commander, () => ({ type: 'ordonner_a_la_serie', unite, ordre: 'assurance', garantie: garanties[Number(garantie.value)].garantie }))]),
    ...(debroussaillement === null ? [] : [bloc<CommandeDeForet>(null, [], boutonDuDebroussaillement(debroussaillement), commander, () => ({ type: 'ordonner_a_la_serie', unite, ordre: 'debroussaillement' }))]),
    bloc<CommandeDeForet>(null, [], 'Défaire la série', commander, () => ({ type: 'defaire_la_serie', unite })),
  ];
}
