// Dessin des fiches d'un scénario : elles s'ouvrent une fois d'elles-mêmes, puis depuis la barre.

import { contenuDeLaFiche, ficheDuMoment, SCENARIOS, type Scenario } from '../vues/scenario';
import { creerEcran } from './ecran';
import { element } from './elements';
import { lireLeRangement, ranger } from './rangement';

const cle = (scenario: Scenario) => `scenario_lu:${scenario.id}:${ficheDuMoment(scenario)}`;
// La valeur nette de départ change d'une partie à l'autre : qui recommence relit ses fiches.
const marque = ({ ouverture }: Scenario) => String(ouverture.valeurNetteCentimes);

export function ouvrirLaFicheDuScenario(scenario: Scenario): void {
  ranger(cle(scenario), marque(scenario));
  const { titre, chapeau, chiffres, phrases, sources } = contenuDeLaFiche(scenario);
  const { contenu, fermer } = creerEcran(SCENARIOS[scenario.id].titre);
  const continuer = element('button', { class: 'bouton', type: 'button' }, 'Continuer');
  continuer.addEventListener('click', fermer);
  const enReel = chiffres.some(({ reel }) => reel !== undefined);
  contenu.append(
    element('h2', {}, titre),
    element('p', { class: 'chapeau' }, chapeau),
    element('table', { class: 'scenario-chiffres' },
      element('thead', { ...(enReel ? {} : { hidden: '' }) }, element('tr', {}, element('th', { scope: 'col' }, 'Mesure'), element('th', { scope: 'col' }, 'Votre partie'), ...(enReel ? [element('th', { scope: 'col' }, 'En vrai')] : []))),
      element('tbody', {}, ...chiffres.map(({ nom, valeur, reel }) => element('tr', {}, element('th', { scope: 'row' }, nom), element('td', {}, valeur), ...(enReel ? [element('td', {}, reel ?? '')] : []))))),
    ...phrases.map((phrase) => element('p', {}, phrase)),
    element('p', { class: 'aide' }, `Sources : ${sources.join(' ')}`),
    element('div', { class: 'consigne-actions' }, continuer),
  );
}

export function montrerSiNouvelle(scenario: Scenario): void {
  if (lireLeRangement(cle(scenario)) !== marque(scenario)) ouvrirLaFicheDuScenario(scenario);
}
