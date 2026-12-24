// Dessin de l'onglet Actions : acheter la forêt (V3, D-0273), y vendre une coupe (U-0018).
// Le serveur vérifie tout ; un refus s'affiche sous le bouton.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { dateEnClair } from '../vues/bassin';
import {
  coutDeLAchat, effetDeLaCoupe, enPourCent, lignesDeLaCoupe, lireMontant, montantEstime, nomDeLaCoupe, phraseDeLaVente, phraseDeNegociation,
  phraseDuPretPourLAchat, phraseDuPrixDUneExpertise, type Ligne, type VueDeParcelle,
} from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { messageDeRefus } from '../vues/premier-lancement';
import { choixDeLaDuree } from './champs';
import { element } from './elements';

// Rend null si la demande est reçue, sinon la phrase à montrer.
export type Commander = (commande: CommandeDeForet) => Promise<string | null>;

const EN_ATTENTE = 'Demande envoyée. La réponse arrive au prochain jour de jeu, dans quelques minutes.';
const MONTANT_ILLISIBLE = 'Écrivez un montant en euros, par exemple 25 000.';

const aide = (texte: string) => element('p', { class: 'aide' }, texte);
const lignes = (contenu: Ligne[]) =>
  element('dl', { class: 'fiche-lignes' }, ...contenu.map(([intitule, valeur]) => element('div', {}, element('dt', {}, intitule), element('dd', {}, valeur))));

export function demanderUneExpertise(p: VueDeParcelle, commander: Commander): HTMLElement {
  if (p.expertiseRendueLe !== null) return aide(`Expertise commandée, rendue le ${dateEnClair(p.expertiseRendueLe)}.`);
  if (p.demandeEnAttente !== null) return aide(EN_ATTENTE);
  const nom = p.expertise === null ? 'Faire expertiser' : 'Mettre l’expertise à jour';
  return bloc(null, [aide(phraseDuPrixDUneExpertise(p))], `${nom} pour ${montantExact(p.prixDUneExpertiseCentimes)}`, commander, () => ({ type: 'commander_une_expertise', unite: p.unite }));
}

export function actionsDeLaParcelle(p: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (p.demandeEnAttente !== null) return [aide(EN_ATTENTE)];
  if (p.achat !== null) return achatPromis(p.achat);
  if (p.aVendre !== null) return [faireUneOffre(p, p.aVendre, commander)];
  if (p.saisie) return [aide('La banque a saisi cette forêt et cherche un acheteur. Le prix paiera votre dette ; ce qui dépasse sera à vous.')];
  if (p.proprietaire !== 'moi') return [aide('Cette forêt n’est ni à vous, ni à vendre. Vous pouvez seulement la faire expertiser.')];
  if (p.enVente !== null) {
    return [bloc('Votre coupe', [element('p', {}, phraseDeLaVente(p)!)], 'Retirer de la vente', commander, () => ({ type: 'retirer_la_coupe', unite: p.unite }))];
  }
  if (p.coupes.length === 0) return [aide('Il n’y a rien à couper ici pour l’instant.')];
  if (p.empechement !== null) return [aide(messageDeRefus(p.empechement))];
  return p.coupes.map((c) => vendreUneCoupe(p, c, commander));
}

function achatPromis({ prixCentimes, fraisCentimes, pretCentimes, signatureLe }: NonNullable<VueDeParcelle['achat']>): HTMLElement[] {
  return [
    element('h3', {}, 'Achat en cours'),
    lignes([['Prix accepté', montantExact(prixCentimes)], ['Taxes et notaire', montantExact(fraisCentimes)], ...(pretCentimes === 0 ? [] : [['Prêt accordé', montantExact(pretCentimes)] as Ligne]), ['Signature', dateEnClair(signatureLe)]]),
    aide(pretCentimes === 0 ? 'Cette somme est réservée jusqu’à la signature.' : 'Ce que le prêt ne paie pas est réservé jusqu’à la signature.'),
  ];
}

function faireUneOffre(p: VueDeParcelle, vente: NonNullable<VueDeParcelle['aVendre']>, commander: Commander): HTMLElement {
  const depart = p.negociation?.contrePropositionCentimes ?? vente.prixDemandeCentimes;
  const champ = champDeMontant('Votre offre', depart);
  const pret = champDeMontant('Prêt de la banque', null);
  const [dureeMin, dureeMax] = vente.dureeDuPretAnnees;
  const duree = choixDeLaDuree(dureeMin, dureeMax);
  const cout = element('div', {}, lignes(coutDeLAchat(p, depart)));
  champ.saisie.addEventListener('input', () => {
    const offre = lireMontant(champ.saisie.value);
    if (offre !== null) cout.replaceChildren(lignes(coutDeLAchat(p, offre)));
  });
  const reponse = phraseDeNegociation(p);
  return bloc('Acheter cette forêt', [
    lignes([
      ['Prix demandé', montantExact(vente.prixDemandeCentimes)],
      ['Valeur estimée', p.expertise === null ? 'Inconnue sans expertise' : `${montantEstime(p.expertise.valeurDeLaForetCentimes)}, à ${enPourCent(p.expertise.marge)} près`],
    ]),
    ...(reponse === null ? [] : [element('p', { class: 'fiche-reponse' }, reponse)]),
    champ.bloc,
    cout,
    ...(vente.pretMaximumCentimes === 0 ? [] : [pret.bloc, element('label', { class: 'consigne-champ' }, element('span', {}, 'Durée du prêt'), element('span', { class: 'consigne-saisie' }, duree))]),
    aide(phraseDuPretPourLAchat(vente)),
    ...(vente.droitDePriorite ? [aide('Moins de 4 ha : un voisin, la commune ou l’État peut prendre votre place au même prix. Vous ne payez alors rien.')] : []),
  ], 'Faire cette offre', commander, () => {
    const prix = lireMontant(champ.saisie.value);
    const sansPret = pret.saisie.value.trim() === '';
    const emprunte = sansPret ? null : lireMontant(pret.saisie.value);
    if (prix === null || (!sansPret && emprunte === null)) return null;
    return { type: 'faire_une_offre', unite: p.unite, prix, pret: emprunte === null ? null : { montant: emprunte, dureeAnnees: Number(duree.value) } };
  });
}

function vendreUneCoupe(p: VueDeParcelle, coupe: VueDeParcelle['coupes'][number], commander: Commander): HTMLElement {
  const canal = element('select', {}, element('option', { value: 'seance' }, 'En séance, aux enchères'), element('option', { value: 'gre' }, 'De gré à gré, dès que possible'));
  const minimum = champDeMontant('Prix minimum', coupe.prixMinimumCentimes);
  return bloc(nomDeLaCoupe(coupe.sorte), [
    element('p', {}, effetDeLaCoupe(coupe.sorte)),
    lignes(lignesDeLaCoupe(coupe)),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Vente'), element('span', { class: 'consigne-saisie' }, canal)),
    minimum.bloc,
    aide('Un expert compte et marque les arbres avant la vente. Sous votre minimum, la coupe reste invendue.'),
  ], 'Mettre en vente', commander, () => {
    const prixMinimum = lireMontant(minimum.saisie.value);
    return prixMinimum === null ? null : { type: 'vendre_une_coupe', unite: p.unite, coupe: coupe.sorte, enSeance: canal.value === 'seance', prixMinimum };
  });
}

function champDeMontant(intitule: string, centimes: number | null): { bloc: HTMLElement; saisie: HTMLInputElement } {
  const valeur = centimes === null ? '' : montantExact(centimes).replace(/\s?€/, '');
  const saisie = element('input', { type: 'text', inputmode: 'numeric', size: '10', value: valeur });
  return { saisie, bloc: element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, saisie, '€')) };
}

// Une décision : ce qu'elle coûte et ce qu'elle fait, puis un seul bouton (U-0097).
function bloc(titre: string | null, contenu: HTMLElement[], bouton: string, commander: Commander, preparer: () => CommandeDeForet | null): HTMLElement {
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, bouton);
  const message = element('p', { class: 'message', role: 'alert' });
  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, ...(titre === null ? [] : [element('h3', {}, titre)]), ...contenu, message, envoyer);
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const commande = preparer();
    if (commande === null) {
      message.textContent = MONTANT_ILLISIBLE;
      return;
    }
    envoyer.disabled = true;
    // Reçue, la fiche se redessine et dit que la demande est partie.
    void commander(commande).then((refus) => {
      message.textContent = refus ?? '';
      envoyer.disabled = refus === null;
    });
  });
  return formulaire;
}
