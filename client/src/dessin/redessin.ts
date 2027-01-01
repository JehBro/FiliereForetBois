// Dessin de la réunion et de la découpe des forêts dans la fiche d'une parcelle (U-0167).

import type { CommandeDeForet, DemandeDeDecoupe } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { nombreHa } from '../vues/bassin';
import type { VueDeParcelle } from '../vues/fiche-de-parcelle';
import { messageDeRefus } from '../vues/premier-lancement';
import {
  A_QUOI_SERT_UNE_REUNION, COMMENT_SE_DECOUPE_UNE_FORET, DECOUPE_A_COMPLETER, nomDeLaVoisine, phraseDeLaDecoupe, REUNION_A_COMPLETER, UNE_SEULE_PARCELLE,
  type ParcelleDuPlan, type PlanDeDecoupe,
} from '../vues/redessin';
import { A_QUOI_SERT_UNE_SERIE } from '../vues/series';
import { phraseDeLAvenant } from '../vues/plan-de-gestion';
import type { Commander } from './actions-de-parcelle';
import { aide, bloc, EN_ATTENTE } from './champs';
import { element } from './elements';

type CommandeDeRegroupement = Extract<CommandeDeForet, { type: 'reunir_des_forets' | 'former_une_serie' }>;
export type LireLePlan = () => Promise<PlanDeDecoupe>;

const avertirDeLAvenant = ({ avenant }: NonNullable<VueDeParcelle['redessin']>): HTMLElement[] => (avenant === null ? [] : [aide(phraseDeLAvenant(avenant))]);

export function reunirLaForet({ unite, redessin }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (redessin === null || redessin.voisines.length === 0) return [];
  const possibles = redessin.voisines.filter((v) => v.empechement === null).map((voisine) => ({ voisine, saisie: element('input', { type: 'checkbox' }) }));
  const refusees = redessin.voisines.filter((v) => v.empechement !== null);
  const contenu = [
    aide(A_QUOI_SERT_UNE_REUNION),
    ...avertirDeLAvenant(redessin),
    ...possibles.map(({ voisine, saisie }) => element('label', { class: 'case-a-cocher' }, saisie, element('span', {}, nomDeLaVoisine(voisine)))),
    ...refusees.map((v) => aide(`${nomDeLaVoisine(v)}. ${messageDeRefus(v.empechement!)}`)),
  ];
  if (possibles.length === 0) return [element('section', {}, element('h3', {}, 'Réunir à une forêt voisine'), ...contenu)];
  return [bloc<CommandeDeRegroupement>('Réunir à une forêt voisine', contenu, 'Réunir ces forêts', commander, () => {
    const avec = possibles.filter(({ saisie }) => saisie.checked).map(({ voisine }) => voisine.unite);
    return avec.length === 0 ? null : { type: 'reunir_des_forets', unite, avec };
  }, REUNION_A_COMPLETER)];
}

// Plusieurs de ses forêts choisies sur la carte, par Maj et clic ou par un cadre.
export function regrouperLaSelection(parcelles: VueDeParcelle[], commander: Commander): HTMLElement[] {
  if (parcelles.some((p) => p.redessin === null)) return [];
  if (parcelles.some((p) => p.demandeEnAttente !== null)) return [aide(EN_ATTENTE)];
  const [unite, ...avec] = parcelles.map((p) => p.unite);
  return [
    bloc<CommandeDeRegroupement>('Les réunir', [aide(A_QUOI_SERT_UNE_REUNION), ...avertirDeLAvenant(parcelles[0].redessin!)], 'Réunir ces forêts', commander, () => ({ type: 'reunir_des_forets', unite, avec })),
    ...(parcelles.some((p) => p.serie?.actuelle !== null) ? [] : [bloc<CommandeDeRegroupement>('Les gérer en série', [aide(A_QUOI_SERT_UNE_SERIE)], 'Former la série', commander, () => ({ type: 'former_une_serie', unite, avec }))]),
  ];
}

// Le plan vient du cadastre, lu à l'ouverture seulement.
export function decouperLaForet({ unite, redessin }: VueDeParcelle, commander: Commander, lireLePlan: LireLePlan): HTMLElement[] {
  if (redessin === null) return [];
  const contenu = element('div', {}, ...(redessin.empechementDeDecouper === null ? [] : [aide(messageDeRefus(redessin.empechementDeDecouper))]));
  const volet = element('details', { class: 'fiche-decoupe' }, element('summary', {}, 'Découper cette forêt'), ...avertirDeLAvenant(redessin), contenu);
  if (redessin.empechementDeDecouper === null) {
    volet.addEventListener('toggle', () => {
      if (!volet.open) return;
      contenu.replaceChildren(aide('Lecture du cadastre…'));
      lireLePlan().then(
        (plan) => contenu.replaceChildren(plan.parcelles.length === 1 ? aide(UNE_SEULE_PARCELLE) : choisirLesParcelles(unite, plan, commander)),
        () => contenu.replaceChildren(aide('Le cadastre n’a pas pu être lu. Refermez, puis réessayez.')),
      );
    });
  }
  return [volet];
}

function choisirLesParcelles(unite: number, plan: PlanDeDecoupe, commander: Commander): HTMLElement {
  const choisies = new Set<ParcelleDuPlan>();
  const phrase = element('p', { role: 'status' }, phraseDeLaDecoupe(plan, choisies));
  const basculer = (parcelle: ParcelleDuPlan): boolean => {
    if (!choisies.delete(parcelle)) choisies.add(parcelle);
    phrase.textContent = phraseDeLaDecoupe(plan, choisies);
    return choisies.has(parcelle);
  };
  return bloc<DemandeDeDecoupe>(null, [aide(COMMENT_SE_DECOUPE_UNE_FORET), dessinerLePlan(plan, basculer), phrase], 'Détacher ces parcelles', commander, () => {
    if (choisies.size === 0 || choisies.size === plan.parcelles.length) return null;
    return { type: 'decouper_la_foret', unite, parcelles: [...choisies].map(({ parcelle }) => parcelle) };
  }, DECOUPE_A_COMPLETER);
}

const SVG = 'http://www.w3.org/2000/svg';

// Chaque parcelle se coche à la souris ou au clavier. Elle a la couleur du papier, puis celle du choix.
function dessinerLePlan({ largeur, hauteur, parcelles }: PlanDeDecoupe, basculer: (parcelle: ParcelleDuPlan) => boolean): SVGSVGElement {
  const plan = document.createElementNS(SVG, 'svg');
  plan.setAttribute('class', 'plan-de-decoupe');
  plan.setAttribute('viewBox', `-0.5 -0.5 ${largeur + 1} ${hauteur + 1}`);
  plan.setAttribute('role', 'group');
  plan.setAttribute('aria-label', 'Plan des parcelles du cadastre, le nord en haut');
  parcelles.forEach((parcelle, rang) => {
    const forme = document.createElementNS(SVG, 'path');
    const nom = `Parcelle ${rang + 1} du cadastre, ${nombreHa(parcelle.surfaceHa)}`;
    const attributs = { d: parcelle.trace, role: 'checkbox', 'aria-checked': 'false', 'aria-label': nom, tabindex: '0' };
    for (const [attribut, valeur] of Object.entries(attributs)) forme.setAttribute(attribut, valeur);
    const bulle = document.createElementNS(SVG, 'title');
    bulle.textContent = nom;
    forme.append(bulle);
    const cocher = () => forme.setAttribute('aria-checked', String(basculer(parcelle)));
    forme.addEventListener('click', cocher);
    forme.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      cocher();
    });
    plan.append(forme);
  });
  return plan;
}
