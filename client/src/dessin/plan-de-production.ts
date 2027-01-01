// Dessin de l'onglet « Plan » d'une scierie du joueur (U-0141, D-0160 S2 et S7).

import type { NiveauDuPlan, OrdreDeProduction } from '../../../noyau/src/partie-assemblee/plan-de-production';
import {
  AUCUN_BOIS, AUCUNE_COMMANDE, AUCUNE_SEMAINE_FIXEE, CE_QUE_DEVIENT_LE_PLAN, intituleDeLaSemaine, lignesASaisir, lignesDesCommandes, lignesRealisees, lireLesLignes, NIVEAUX, phraseDuTotal, SAISIE_ILLISIBLE, SANS_PLAN, tientDansLaSemaine, type Plan, type Semaine,
} from '../vues/plan-de-production';
import { dateEnClair } from '../vues/bassin';
import type { MaScierie } from '../vues/scieries';
import { aide, EN_ATTENTE } from './champs';
import { element } from './elements';
import { table } from './finances';

type Planifier = (ordre: OrdreDeProduction) => Promise<string | null>;

export function planDeProduction({ rang, plan, saisieVendueLe }: MaScierie, planifier: Planifier): HTMLElement[] {
  if (saisieVendueLe !== null) return [element('p', {}, 'La banque a saisi cette scierie : elle finit son bois, et ne se planifie plus.')];
  const semaines = element('div', {});
  const remplir = (niveau: NiveauDuPlan) => semaines.replaceChildren(...(niveau === 'automatique' ? [] : [desSemaines({ ...plan, niveau }, rang, planifier)]));
  remplir(plan.niveau);
  return [
    choixDuNiveau(plan.niveau, async (niveau) => {
      const refus = await planifier({ type: 'choisir_le_niveau_du_plan', scierie: rang, niveau });
      if (refus === null) remplir(niveau);
      return refus;
    }),
    semaines,
    element('section', {}, element('h2', {}, 'À scier pour vos commandes'),
      plan.commandes.length === 0 ? element('p', {}, AUCUNE_COMMANDE) : table(['Produit', 'Grumes à scier', 'Première échéance'], lignesDesCommandes(plan), 1)),
    element('section', {}, element('h2', {}, 'Vos dernières semaines, prévu et scié'),
      ...(plan.realise.length === 0 ? [element('p', {}, AUCUNE_SEMAINE_FIXEE)] : plan.realise.flatMap((s) => [element('h3', {}, `Semaine du ${dateEnClair(s.du)}`), table(['Produit', 'Diamètre', 'Prévu', 'Scié'], lignesRealisees(s), 2)])),
      aide(CE_QUE_DEVIENT_LE_PLAN)),
  ];
}

function choixDuNiveau(actuel: NiveauDuPlan, choisir: (niveau: NiveauDuPlan) => Promise<string | null>): HTMLElement {
  const reponse = element('p', { role: 'status' });
  const choix = NIVEAUX.map(({ niveau, nom, aide: explication }) => {
    const bouton = element('input', { type: 'radio', name: 'niveau-du-plan', value: niveau });
    bouton.checked = niveau === actuel;
    bouton.addEventListener('change', () => void choisir(niveau).then((refus) => { reponse.textContent = refus ?? EN_ATTENTE; }));
    return element('label', { class: 'case-a-cocher' }, bouton, element('span', {}, element('strong', {}, nom), ` : ${explication}`));
  });
  return element('fieldset', { class: 'plan-niveaux' }, element('legend', {}, 'Qui décide de ce que la ligne scie ?'), ...choix, reponse);
}

function desSemaines(plan: Plan, scierie: number, planifier: Planifier): HTMLElement {
  const choix = element('select', {}, ...plan.semaines.map((s, rang) => element('option', { value: String(rang) }, intituleDeLaSemaine(s))));
  const grille = element('div', {});
  const montrer = () => grille.replaceChildren(...uneSemaine(plan, plan.semaines[Number(choix.value)], scierie, planifier));
  choix.addEventListener('change', montrer);
  montrer();
  return element('section', {},
    element('h2', {}, 'Ce que la ligne sciera'),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Semaine'), element('span', { class: 'consigne-saisie' }, choix)),
    grille, aide(SANS_PLAN));
}

function uneSemaine(plan: Plan, semaine: Semaine, scierie: number, planifier: Planifier): HTMLElement[] {
  const lignes = lignesASaisir(plan, semaine);
  if (lignes.length === 0) return [element('p', {}, AUCUN_BOIS)];
  const champs = lignes.map(({ sorte, texte, saisie }) => {
    const champ = element('input', { type: 'text', inputmode: 'numeric', class: 'plan-volume', 'aria-label': `${texte[0]}, ${texte[1]} : mètres cubes à scier` });
    champ.value = saisie;
    champ.addEventListener('input', compter);
    return { sorte, texte, champ };
  });
  const total = element('p', { 'aria-live': 'polite' });
  const reponse = element('p', { role: 'status' });
  const lire = () => lireLesLignes(champs.map(({ sorte, champ }) => ({ sorte, saisie: champ.value })));
  const envoyer = async (voulues: ReturnType<typeof lire>) => {
    reponse.textContent = (await planifier({ type: 'planifier_la_production', scierie, lundi: semaine.lundi, lignes: voulues })) ?? EN_ATTENTE;
  };
  const fixer = element('button', { type: 'button', class: 'bouton' }, 'Fixer cette semaine');
  fixer.addEventListener('click', () => {
    const voulues = lire();
    if (voulues === null || !tientDansLaSemaine(voulues, semaine)) reponse.textContent = SAISIE_ILLISIBLE;
    else void envoyer(voulues);
  });
  const laisser = element('button', { type: 'button', class: 'bouton-retour' }, 'La laisser en automatique');
  laisser.addEventListener('click', () => void envoyer(null));
  compter();
  return [
    table(['Produit', 'Diamètre', 'Au parc', 'En route', 'À scier, en m³'], champs.map(({ texte, champ }) => [...texte, champ]), 2),
    total,
    element('div', { class: 'boutons-de-vente' }, fixer, ...(semaine.lignes === null ? [] : [laisser])),
    reponse,
  ];

  function compter(): void {
    const voulues = lire();
    total.textContent = voulues === null ? SAISIE_ILLISIBLE : phraseDuTotal(voulues, semaine);
  }
}
