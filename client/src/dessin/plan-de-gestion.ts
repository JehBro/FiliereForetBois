// Dessin du plan simple de gestion dans la fiche d'une parcelle du joueur (U-0128). Il porte sur toutes ses forêts.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { nomDeLaParcelle } from '../vues/evenements';
import { nomDeLaCoupe } from '../vues/fiche-de-parcelle';
import {
  A_QUOI_SERT_UN_PLAN, anneeEnClair, avecLaCoupe, boutonDuDepot, lignesDuPlan, nomDeLaForet, nomDeLAnnee, parAnnee, phraseDeLObligation, phraseDuDelai, PROGRAMME_ACTUEL, PROGRAMME_PROPOSE, PROGRAMME_VIDE, sansLaCoupe,
  type CoupeDuProgramme, type DepotDePlan, type VueDuPlan,
} from '../vues/plan-de-gestion';
import type { Commander } from './actions-de-parcelle';
import { aide, bloc, lignes } from './champs';
import { element } from './elements';

type CommandeDePlan = Extract<CommandeDeForet, { type: 'faire_un_plan' | 'modifier_le_plan' }>;
const SORTES: CoupeDuProgramme['sorte'][] = ['entretien', 'finale'];

export function planDeMesForets(unite: number, plan: VueDuPlan, commander: Commander): HTMLElement[] {
  const etat = lignesDuPlan(plan);
  return [element('section', {},
    element('h3', {}, 'Plan de gestion de vos forêts'),
    aide(A_QUOI_SERT_UN_PLAN),
    aide(phraseDeLObligation(plan)),
    ...(etat.length === 0 ? [] : [lignes(etat)]),
    ...(plan.avenant === null ? [] : [volet('Changer le programme', unite, plan, plan.avenant, false, commander)]),
    ...(plan.nouveau === null ? [] : [volet(plan.enVigueur === null ? 'Faire un plan' : 'Faire un nouveau plan', unite, plan, plan.nouveau, true, commander)]))];
}

function volet(titre: string, unite: number, plan: VueDuPlan, depot: DepotDePlan, estNouveau: boolean, commander: Commander): HTMLElement {
  let programme = parAnnee(depot.programme);
  const tableau = element('div', { class: 'programme-de-coupes' });
  const montrer = (suivant: CoupeDuProgramme[]): void => {
    programme = suivant;
    tableau.replaceChildren(programme.length === 0 ? element('p', {}, PROGRAMME_VIDE) : tableauDuProgramme(programme, depot, (coupe) => montrer(sansLaCoupe(programme, coupe))));
  };
  montrer(programme);
  return element('details', { class: 'fiche-decoupe' }, element('summary', {}, titre),
    bloc<CommandeDePlan>(null, [
      aide(estNouveau ? PROGRAMME_PROPOSE : PROGRAMME_ACTUEL),
      tableau,
      ajouterUneCoupe(unite, plan, depot, (coupe) => montrer(avecLaCoupe(programme, coupe))),
      aide(phraseDuDelai(depot, plan, estNouveau)),
    ], boutonDuDepot(depot, estNouveau), commander, () => ({ type: estNouveau ? 'faire_un_plan' : 'modifier_le_plan', unite, coupes: programme })));
}

function tableauDuProgramme(programme: CoupeDuProgramme[], { annees }: DepotDePlan, retirer: (coupe: CoupeDuProgramme) => void): HTMLElement {
  const rangees = programme.map((coupe) => {
    const [annee, sorte, foret] = [nomDeLAnnee(annees, coupe.annee), nomDeLaCoupe(coupe.sorte), nomDeLaParcelle(coupe.unite)];
    const bouton = element('button', { class: 'ventes-voir', type: 'button', 'aria-label': `Retirer : ${sorte}, ${foret}, ${annee}` }, 'Retirer');
    bouton.addEventListener('click', () => retirer(coupe));
    return element('tr', {}, element('td', {}, annee), element('td', {}, foret), element('td', {}, sorte), element('td', {}, bouton));
  });
  return element('table', { class: 'ventes' },
    element('thead', {}, element('tr', {}, ...['Année', 'Forêt', 'Coupe', ''].map((t) => element('th', { scope: 'col' }, t)))),
    element('tbody', {}, ...rangees));
}

function ajouterUneCoupe(unite: number, { forets }: VueDuPlan, { annees }: DepotDePlan, ajouter: (coupe: CoupeDuProgramme) => void): HTMLElement {
  const foret = element('select', { 'aria-label': 'Forêt' }, ...forets.map((f) => element('option', { value: String(f.unite), ...(f.unite === unite ? { selected: '' } : {}) }, nomDeLaForet(f))));
  const sorte = element('select', { 'aria-label': 'Coupe' }, ...SORTES.map((s) => element('option', { value: s }, nomDeLaCoupe(s))));
  const annee = element('select', { 'aria-label': 'Année' }, ...annees.map((a) => element('option', { value: String(a.annee) }, anneeEnClair(a.debutLe))));
  const bouton = element('button', { class: 'ventes-voir', type: 'button' }, 'Ajouter cette coupe');
  bouton.addEventListener('click', () => ajouter({ unite: Number(foret.value), sorte: sorte.value as CoupeDuProgramme['sorte'], annee: Number(annee.value) }));
  return element('div', { class: 'ajout-au-programme' }, foret, sorte, annee, bouton);
}
