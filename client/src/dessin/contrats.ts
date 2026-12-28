// Onglet « Contrats » du marché (V7, U-0122) : ceux du joueur, et ceux qu'il peut signer.

import type { CommandeDeContrat } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { ContratPossible } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import { aucunContratPossible, CE_QU_EST_UN_CONTRAT, ceQueCouteLaRupture, commentMarcheUnContrat, detailDuContratPossible, ligneDuContrat, lireVolume, nomDuContratPossible, type Contrat } from '../vues/contrats';
import { nomDeLEssence } from '../vues/fiche-de-parcelle';
import type { Marche } from '../vues/marche';
import { aide, EN_ATTENTE, lignes } from './champs';
import { element } from './elements';
import { table } from './finances';

type Commander = (commande: CommandeDeContrat) => Promise<string | null>;

export function mesContrats(marche: Marche, commander: Commander): HTMLElement[] {
  const { contrats, contratEnAttente } = marche;
  return [
    element('section', {}, element('h2', {}, 'Mes contrats'), aide(CE_QU_EST_UN_CONTRAT),
      contrats.length === 0 ? element('p', {}, 'Vous n’avez aucun contrat.') : table(['Essence', 'Contrat', 'Par trimestre', 'Livré ce trimestre', 'Fin du trimestre', 'Fin du contrat', ''], contrats.map((c) => [nomDeLEssence(c.essence), ...ligneDuContrat(c), contratEnAttente ? '' : rompre(c, commander)]), 1)),
    element('section', {}, element('h2', {}, 'Signer un contrat'), aide(commentMarcheUnContrat(marche)), contratEnAttente ? aide(EN_ATTENTE) : signer(marche, commander)),
  ];
}

// En deux temps : la rupture se paie, et ne se reprend pas.
function rompre(contrat: Contrat, commander: Commander): HTMLElement {
  const cadre = element('div', { class: 'boutons-de-vente' });
  const demander = element('button', { class: 'bouton-retour', type: 'button' }, 'Rompre');
  demander.addEventListener('click', () => {
    const confirmer = element('button', { class: 'bouton', type: 'button' }, 'Rompre et payer');
    confirmer.addEventListener('click', () => void commander({ type: 'rompre_un_contrat', contrat: contrat.id }).then((refus) => cadre.replaceChildren(aide(refus ?? EN_ATTENTE))));
    cadre.replaceChildren(aide(ceQueCouteLaRupture(contrat)), confirmer);
    confirmer.focus();
  });
  cadre.append(demander);
  return cadre;
}

function signer(marche: Marche, commander: Commander): HTMLElement {
  const { contratsPossibles: possibles, reglesDesContrats } = marche;
  if (possibles.length === 0) return element('p', {}, aucunContratPossible(marche));
  let choisi: ContratPossible = possibles[0];

  const choix = element('select', {}, ...possibles.map((c, rang) => element('option', { value: String(rang) }, nomDuContratPossible(c))));
  const volume = element('input', { type: 'text', inputmode: 'numeric', size: '8' });
  const duree = element('select', {}, ...reglesDesContrats.dureesAnnees.map((ans) => element('option', { value: String(ans) }, `${ans} an${ans > 1 ? 's' : ''}`)));
  const detail = element('div', { 'aria-live': 'polite' });
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Signer');
  const champ = (intitule: string, ...saisie: (HTMLElement | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));

  const montrer = () => {
    choisi = possibles[Number(choix.value)];
    volume.value = String(choisi.maxTrimestreM3);
    detail.replaceChildren(lignes(detailDuContratPossible(choisi)));
  };
  choix.addEventListener('change', montrer);
  montrer();

  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, element('div', { class: 'consigne-reglages' }, champ('Bois', choix), champ('Volume par trimestre', volume, 'm³'), champ('Durée', duree)), detail, message, envoyer);
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const m3 = lireVolume(volume.value, choisi.maxTrimestreM3);
    if (m3 === null) {
      message.textContent = `Écrivez un volume entier, ${choisi.maxTrimestreM3.toLocaleString('fr-FR')} m³ au plus.`;
      return;
    }
    envoyer.disabled = true;
    const { scierie, vendeur, essence } = choisi;
    void commander({ type: 'signer_un_contrat', scierie, vendeur, essence, volumeTrimestreM3: m3, dureeAns: Number(duree.value) }).then((refus) => {
      if (refus === null) formulaire.replaceWith(aide(EN_ATTENTE));
      message.textContent = refus ?? '';
      envoyer.disabled = false;
    });
  });
  return formulaire;
}
