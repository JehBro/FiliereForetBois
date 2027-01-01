// Dessin de l'onglet « Plan » d'une scierie du joueur (U-0141, D-0160 S2 et S7).

import type { LigneDuPlan, OrdreDeProduction } from '../../../noyau/src/partie-assemblee/plan-de-production';
import {
  AUCUN_BOIS, AUCUNE_COMMANDE, AUCUNE_SEMAINE_FIXEE, CE_QUE_DEVIENT_LE_PLAN, lignesASaisir, lignesDesCommandes, lignesRealisees, lireLesLignes, phraseDuTotal, SAISIE_ILLISIBLE, tientDansLaSemaine, type LigneASaisir, type Semaine,
} from '../vues/plan-de-production';
import { dateEnClair } from '../vues/bassin';
import { TEXTES_DES_PLANS } from '../vues/programme';
import type { MaScierie } from '../vues/scieries';
import { aide } from './champs';
import { element } from './elements';
import { table } from './finances';
import { planParSemaine, type Saisie } from './programme';

type Planifier = (ordre: OrdreDeProduction) => Promise<string | null>;

export function planDeProduction({ rang: scierie, plan, saisieVendueLe }: MaScierie, planifier: Planifier): HTMLElement[] {
  if (saisieVendueLe !== null) return [element('p', {}, 'La banque a saisi cette scierie : elle finit son bois, et ne se planifie plus.')];
  return [
    ...planParSemaine<LigneDuPlan, Semaine>({
      ...plan,
      textes: TEXTES_DES_PLANS.production,
      choisir: (niveau) => planifier({ type: 'choisir_le_niveau_du_plan', scierie, niveau }),
      fixer: (lundi, lignes) => planifier({ type: 'planifier_la_production', scierie, lundi, lignes }),
      remplir(niveau, semaine) {
        const lignes = lignesASaisir({ ...plan, niveau }, semaine);
        return lignes.length === 0 ? AUCUN_BOIS : grille(lignes, semaine);
      },
    }),
    element('section', {}, element('h2', {}, 'À scier pour vos commandes'),
      plan.commandes.length === 0 ? element('p', {}, AUCUNE_COMMANDE) : table(['Produit', 'Grumes à scier', 'Première échéance'], lignesDesCommandes(plan), 1)),
    element('section', {}, element('h2', {}, 'Vos dernières semaines, prévu et scié'),
      ...(plan.realise.length === 0 ? [element('p', {}, AUCUNE_SEMAINE_FIXEE)] : plan.realise.flatMap((s) => [element('h3', {}, `Semaine du ${dateEnClair(s.du)}`), table(['Produit', 'Diamètre', 'Prévu', 'Scié'], lignesRealisees(s), 2)])),
      aide(CE_QUE_DEVIENT_LE_PLAN)),
  ];
}

function grille(lignes: LigneASaisir[], semaine: Semaine): Saisie<LigneDuPlan> {
  const champs = lignes.map(({ sorte, texte, saisie }) => {
    const champ = element('input', { type: 'text', inputmode: 'numeric', class: 'plan-volume', 'aria-label': `${texte[0]}, ${texte[1]} : mètres cubes à scier` });
    champ.value = saisie;
    champ.addEventListener('input', compter);
    return { sorte, texte, champ };
  });
  const total = element('p', { 'aria-live': 'polite' });
  const voulues = () => lireLesLignes(champs.map(({ sorte, champ }) => ({ sorte, saisie: champ.value })));
  compter();
  return {
    contenu: [table(['Produit', 'Diamètre', 'Au parc', 'En route', 'À scier, en m³'], champs.map(({ texte, champ }) => [...texte, champ]), 2), total],
    lire() {
      const lues = voulues();
      return lues === null || !tientDansLaSemaine(lues, semaine) ? SAISIE_ILLISIBLE : lues;
    },
  };

  function compter(): void {
    const lues = voulues();
    total.textContent = lues === null ? SAISIE_ILLISIBLE : phraseDuTotal(lues, semaine);
  }
}
