// Dessin des semaines d'achats, de chantiers et de camions (U-0147).

import type { LigneDAchat } from '../../../noyau/src/partie-assemblee/achats-du-scieur';
import type { ChantierDuPlan } from '../../../noyau/src/partie-assemblee/chantiers';
import type { OrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import type { VoyagePlanifie } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import type { BoisDuBassin } from '../../../noyau/src/supply/consignes';
import type { Voyages } from '../vues/depot';
import { choixDeLEquipe, type Equipes } from '../vues/equipes';
import { nomDeLaParcelle } from '../vues/evenements';
import {
  AUCUN_CAMION_A_RESERVER, AUCUN_CHANTIER_A_COMMENCER, boisARetirer, champsDesAchats, champsDesCamions, chantiersACommencer, COMMENT_ACHETER, COMMENT_COMMENCER, COMMENT_ENLEVER, intituleDuChantier, lireLesAchats, lireLesCamions, prixDeLaSemaine, RIEN_A_ACHETER, saisiesDesAchats, saisiesDesCamions,
} from '../vues/plans-du-joueur';
import { lignesInscrites, TEXTES_DES_PLANS } from '../vues/programme';
import type { MaScierie } from '../vues/scieries';
import { aide } from './champs';
import { element } from './elements';
import { lignesARemplir } from './lignes-a-remplir';
import { planParSemaine } from './programme';

type Planifier = (ordre: OrdreDePlan) => Promise<string | null>;

export const planDAchats = ({ rang: scierie, planDAchats: plan }: MaScierie, bois: BoisDuBassin, planifier: Planifier): HTMLElement[] => planParSemaine<LigneDAchat, MaScierie['planDAchats']['semaines'][number]>({
  ...plan,
  textes: TEXTES_DES_PLANS.achats,
  choisir: (niveau) => planifier({ type: 'choisir_le_niveau_des_achats', scierie, niveau }),
  fixer: (lundi, lignes) => planifier({ type: 'planifier_les_achats', scierie, lundi, lignes }),
  remplir(niveau, semaine) {
    const saisies = saisiesDesAchats(lignesInscrites(niveau, semaine), bois);
    const rienDePropose = niveau === 'assiste' && semaine.lignes === null && saisies.length === 0;
    return {
      contenu: [...(rienDePropose ? [element('p', {}, RIEN_A_ACHETER)] : []), lignesARemplir(champsDesAchats(bois), saisies, () => {}), aide(COMMENT_ACHETER)],
      lire: () => lireLesAchats(saisies, bois),
    };
  },
});

export const planDesChantiers = ({ chantiers, equipes, planDesChantiers: plan }: Equipes, planifier: Planifier): HTMLElement[] => planParSemaine<ChantierDuPlan, Equipes['planDesChantiers']['semaines'][number]>({
  ...plan,
  textes: TEXTES_DES_PLANS.chantiers,
  choisir: (niveau) => planifier({ type: 'choisir_le_niveau_des_chantiers', niveau }),
  fixer: (lundi, lignes) => planifier({ type: 'planifier_les_chantiers', lundi, lignes }),
  remplir(niveau, semaine) {
    const possibles = chantiersACommencer(chantiers);
    if (possibles.length === 0) return AUCUN_CHANTIER_A_COMMENCER;
    const inscrits = new Map(lignesInscrites(niveau, semaine).map((l) => [l.chantier, l.equipe]));
    const cases = possibles.map((chantier) => {
      const coche = element('input', { type: 'checkbox' });
      coche.checked = inscrits.has(chantier.id);
      const equipe = element('select', { 'aria-label': `Équipe pour ${nomDeLaParcelle(chantier.unite)}` }, ...choixDeLEquipe(chantier, equipes).map((c) => element('option', { value: c.valeur }, c.libelle)));
      equipe.value = String(inscrits.get(chantier.id) ?? '');
      // L'équipe inscrite a été vendue, ou le chantier confié à une entreprise.
      if (equipe.selectedIndex < 0) equipe.value = '';
      const intitule = element('label', { class: 'case-a-cocher' }, coche, element('span', {}, intituleDuChantier(chantier)));
      return { id: chantier.id, coche, equipe, ligne: element('div', { class: 'chantier-a-commencer' }, intitule, ...(chantier.equipesPossibles.length === 0 ? [] : [element('span', { class: 'consigne-saisie' }, equipe)])) };
    });
    return { contenu: [...cases.map((c) => c.ligne), aide(COMMENT_COMMENCER)], lire: () => cases.filter((c) => c.coche.checked).map((c) => ({ chantier: c.id, equipe: c.equipe.value === '' ? null : Number(c.equipe.value) })) };
  },
});

export const planDesCamions = (voyages: Voyages, planifier: Planifier): HTMLElement[] => planParSemaine<VoyagePlanifie, Voyages['plan']['semaines'][number]>({
  ...voyages.plan,
  textes: TEXTES_DES_PLANS.camions,
  choisir: (niveau) => planifier({ type: 'choisir_le_niveau_des_camions', niveau }),
  fixer: (lundi, lignes) => planifier({ type: 'planifier_les_camions', lundi, lignes }),
  remplir(niveau, semaine) {
    if (boisARetirer(voyages).length === 0) return AUCUN_CAMION_A_RESERVER;
    const saisies = saisiesDesCamions(lignesInscrites(niveau, semaine));
    const prix = element('p', { 'aria-live': 'polite' });
    const lire = () => lireLesCamions(saisies, semaine);
    const compter = () => { prix.textContent = prixDeLaSemaine(lire(), voyages); };
    compter();
    return { contenu: [lignesARemplir(champsDesCamions(voyages, semaine), saisies, compter), prix, aide(COMMENT_ENLEVER)], lire };
  },
});
