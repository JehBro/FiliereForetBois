// Dessin d'un plan tenu semaine par semaine (U-0147) : le niveau, la semaine, ce qu'on y inscrit.

import type { NiveauDuPlan, SemaineAFixer } from '../../../noyau/src/partie-assemblee/programme';
import type { DateDeJeu } from '../vues/bassin';
import { boutonPourFixer, intituleDeLaSemaine, NIVEAUX, SANS_PLAN, type TextesDuPlan } from '../vues/programme';
import { aide, EN_ATTENTE } from './champs';
import { element } from './elements';

// Ce que le joueur remplit pour une semaine.
export interface Saisie<Ligne> {
  contenu: HTMLElement[];
  // Une phrase quand la saisie est illisible.
  lire(): Ligne[] | string;
}

export interface PlanADessiner<Ligne, Semaine> {
  textes: TextesDuPlan;
  niveau: NiveauDuPlan;
  semaines: Semaine[];
  // Une phrase quand il n'y a rien à remplir.
  remplir(niveau: NiveauDuPlan, semaine: Semaine): Saisie<Ligne> | string;
  // Rendent null si la demande est reçue, sinon la phrase à montrer.
  choisir(niveau: NiveauDuPlan): Promise<string | null>;
  // `lignes` null : la semaine revient à l'automatique.
  fixer(lundi: number, lignes: Ligne[] | null): Promise<string | null>;
}

export function planParSemaine<Ligne, Semaine extends SemaineAFixer<Ligne, DateDeJeu>>(plan: PlanADessiner<Ligne, Semaine>): HTMLElement[] {
  const semaines = element('div', {});
  const montrer = (niveau: NiveauDuPlan) => semaines.replaceChildren(...(niveau === 'automatique' ? [] : [lesSemaines(plan, niveau)]));
  montrer(plan.niveau);
  const reponse = element('p', { role: 'status' });
  const choix = NIVEAUX.map(({ niveau, nom }) => {
    const bouton = element('input', { type: 'radio', name: `niveau-${plan.textes.titre}`, value: niveau });
    bouton.checked = niveau === plan.niveau;
    bouton.addEventListener('change', () => void plan.choisir(niveau).then((refus) => {
      reponse.textContent = refus ?? EN_ATTENTE;
      if (refus === null) montrer(niveau);
    }));
    return element('label', { class: 'case-a-cocher' }, bouton, element('span', {}, element('strong', {}, nom), ` : ${plan.textes[niveau]}`));
  });
  return [element('fieldset', { class: 'plan-niveaux' }, element('legend', {}, plan.textes.question), ...choix, reponse), semaines];
}

function lesSemaines<Ligne, Semaine extends SemaineAFixer<Ligne, DateDeJeu>>(plan: PlanADessiner<Ligne, Semaine>, niveau: NiveauDuPlan): HTMLElement {
  const choix = element('select', {}, ...plan.semaines.map((s, rang) => element('option', { value: String(rang) }, intituleDeLaSemaine(s))));
  const page = element('div', {});
  const montrer = () => page.replaceChildren(...uneSemaine(plan, niveau, plan.semaines[Number(choix.value)]));
  choix.addEventListener('change', montrer);
  montrer();
  return element('section', {},
    element('h2', {}, plan.textes.titre),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Semaine'), element('span', { class: 'consigne-saisie' }, choix)),
    page, aide(SANS_PLAN));
}

function uneSemaine<Ligne, Semaine extends SemaineAFixer<Ligne, DateDeJeu>>({ remplir, fixer }: PlanADessiner<Ligne, Semaine>, niveau: NiveauDuPlan, semaine: Semaine): HTMLElement[] {
  const saisie = remplir(niveau, semaine);
  if (typeof saisie === 'string') return [element('p', {}, saisie)];
  const reponse = element('p', { role: 'status' });
  const envoyer = async (lignes: Ligne[] | null) => {
    reponse.textContent = (await fixer(semaine.lundi, lignes)) ?? EN_ATTENTE;
  };
  const valider = element('button', { type: 'button', class: 'bouton' }, boutonPourFixer(niveau, semaine));
  valider.addEventListener('click', () => {
    const lignes = saisie.lire();
    if (typeof lignes === 'string') reponse.textContent = lignes;
    else void envoyer(lignes);
  });
  const laisser = element('button', { type: 'button', class: 'bouton-retour' }, 'La laisser en automatique');
  laisser.addEventListener('click', () => void envoyer(null));
  return [...saisie.contenu, element('div', { class: 'boutons-de-vente' }, valider, ...(semaine.lignes === null ? [] : [laisser])), reponse];
}
