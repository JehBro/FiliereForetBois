// Dessin du choix d'une éclaircie : son type, son intensité et ce qu'elle donnerait.

import { avertissementDEclaircie, eclaircieChoisie, enPourCent, lignesDeLEclaircie, nomDeLEclaircie, phraseDeLEclaircie, type VueDeParcelle } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { dessinerLesDiametres } from './bois-par-diametre';
import { aide, lignes } from './champs';
import { element } from './elements';

export type EclaircieAuChoix = VueDeParcelle['coupes'][number]['eclaircies'][number];

export interface ChoixALEcran {
  bloc: HTMLElement;
  choisie: () => EclaircieAuChoix;
  // À chaque changement de type ou d'intensité.
  suivre: (faire: (choisie: EclaircieAuChoix) => void) => void;
}

// U-0019, D-0403 P2 : le même choix sert à vendre une coupe, à la livrer ou à la prévoir.
export function choisirUneEclaircie(liste: EclaircieAuChoix[]): ChoixALEcran {
  const defaut = liste.find((e) => e.parDefaut) ?? liste[0];
  const option = (valeur: string, texte: string, retenue: boolean) => element('option', { value: valeur, ...(retenue ? { selected: '' } : {}) }, texte);
  const mode = element('select', {}, ...[...new Set(liste.map((e) => e.mode))].map((m) => option(m, nomDeLEclaircie(m), m === defaut.mode)));
  const taux = element('select', {}, ...[...new Set(liste.map((e) => e.taux))].map((t) => option(String(t), `${enPourCent(t)} du volume sur pied`, t === defaut.taux)));
  const choisie = () => eclaircieChoisie(liste, mode.value as EclaircieAuChoix['mode'], Number(taux.value));
  const detail = element('div', { class: 'fiche-choix' });
  const montrer = (e: EclaircieAuChoix) => {
    const avertissement = avertissementDEclaircie(e.estimation);
    detail.replaceChildren(aide(phraseDeLEclaircie(e)), lignes(lignesDeLEclaircie(e)), ...dessinerLesDiametres(e.estimation?.parDiametre ?? null), ...(avertissement === null ? [] : [element('p', { class: 'fiche-reponse' }, avertissement)]));
  };
  const suivre: ChoixALEcran['suivre'] = (faire) => [mode, taux].forEach((champ) => champ.addEventListener('change', () => faire(choisie())));
  suivre(montrer);
  montrer(defaut);
  const champ = (nom: string, saisie: HTMLElement) => element('label', { class: 'consigne-champ' }, element('span', {}, nom), element('span', { class: 'consigne-saisie' }, saisie));
  return { bloc: element('div', { class: 'fiche-choix' }, champ('Éclaircie', mode), champ('Intensité', taux), detail), choisie, suivre };
}

export const eclaircieDemandee = (choix: ChoixALEcran | null): { eclaircie?: Pick<EclaircieAuChoix, 'mode' | 'taux'> } => {
  if (choix === null) return {};
  const { mode, taux } = choix.choisie();
  return { eclaircie: { mode, taux } };
};

// Le prix minimum proposé pour cette éclaircie, tel que l'écrit le champ.
export const prixAuChamp = (estimation: EclaircieAuChoix['estimation']): string => (estimation === null ? '' : montantExact(estimation.prixMinimumCentimes).replace(/\s?€/, ''));
