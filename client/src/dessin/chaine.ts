// Dessin de l'onglet « Chaîne » d'une scierie du joueur (U-0142).

import {
  alertesDeLaChaine, AUCUNE_LIVRAISON, CE_QUE_DISENT_LES_SEMAINES, CE_QUE_DIT_LE_TRANSPORT, COMMENT_LIRE_LES_JOURS, COMMENT_MARCHE_LE_PARC, diametresInconnus, faceAuxStocks, lignesDesEtages, lignesDesLivraisons, lignesDuParc, RIEN_A_SIGNALER, semainesCouvertes,
} from '../vues/chaine';
import type { MaScierie } from '../vues/scieries';
import { aide, lignes } from './champs';
import { element } from './elements';
import { table } from './finances';
import { histogramme } from './graphiques';

export function maChaine(scierie: MaScierie): HTMLElement[] {
  const { chaine } = scierie;
  const alertes = alertesDeLaChaine(scierie);
  const inconnus = diametresInconnus(chaine);
  return [
    ...(alertes.length === 0 ? [element('p', {}, RIEN_A_SIGNALER)] : alertes.map((a) => element('p', { class: 'message' }, a))),
    element('div', { class: 'previsions' },
      element('section', {}, element('h2', {}, 'Vos stocks, de la forêt aux sciages'), table(['Étage', 'Volume', 'Sciage couvert'], lignesDesEtages(chaine), 1), aide(COMMENT_LIRE_LES_JOURS)),
      element('section', {}, element('h2', {}, 'Le parc, par diamètre'), table(['Place', 'Contenu', 'Capacité'], lignesDuParc(chaine), 1), ...(inconnus === null ? [] : [element('p', {}, inconnus)]), aide(COMMENT_MARCHE_LE_PARC))),
    element('section', {}, element('h2', {}, 'Plan, commandes et camions'), lignes(faceAuxStocks(chaine))),
    element('div', { class: 'previsions' },
      element('section', {}, element('h2', {}, 'Le transport, prévu et livré'), ...(chaine.livraisons.length === 0 ? [element('p', {}, AUCUNE_LIVRAISON)] : [table(['Semaine du', 'Prévu', 'Livré', 'Écart'], lignesDesLivraisons(chaine), 1)]), aide(CE_QUE_DIT_LE_TRANSPORT)),
      element('section', {}, element('h2', {}, 'Les treize prochaines semaines'), histogramme('Part du sciage couverte', 'semaines, à partir de celle-ci', semainesCouvertes(chaine)), aide(CE_QUE_DISENT_LES_SEMAINES))),
  ];
}
