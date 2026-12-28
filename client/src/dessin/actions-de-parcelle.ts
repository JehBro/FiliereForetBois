// Dessin de l'onglet Actions : acheter la forêt (V3, D-0273), y vendre une coupe (U-0018).
// Le serveur vérifie tout ; un refus s'affiche sous le bouton.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { dateEnClair } from '../vues/bassin';
import {
  coutDeLAchat, effetDeLaCoupe, fenetreDeLaCoupeSansAutorisation, nomDuChangement, nomDuTraitement, phraseDuChangement, enPourCent, lignesDeLaCoupe, lireMontant, montantEstime, nomDeLaCoupe, choixDeGarantie, PHRASE_DE_L_AIDE, PHRASE_DE_L_ASSURANCE, phraseDeLAssurance, phraseDeLaVente, phraseDuDegagement, phraseDeNegociation,
  phraseDuPretPourLAchat, phraseDuPrixDUneExpertise, type Ligne, type VueDeParcelle,
} from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { messageDeRefus } from '../vues/premier-lancement';
import { aide, bloc, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { element } from './elements';

// Rend null si la demande est reçue, sinon la phrase à montrer.
export type Commander = (commande: CommandeDeForet) => Promise<string | null>;

export function demanderUneExpertise(p: VueDeParcelle, commander: Commander): HTMLElement {
  if (p.expertiseRendueLe !== null) return aide(`Expertise commandée, rendue le ${dateEnClair(p.expertiseRendueLe)}.`);
  if (p.demandeEnAttente !== null) return aide(EN_ATTENTE);
  const nom = p.expertise === null ? 'Faire expertiser' : 'Mettre l’expertise à jour';
  return bloc<CommandeDeForet>(null, [aide(phraseDuPrixDUneExpertise(p))], `${nom} pour ${montantExact(p.prixDUneExpertiseCentimes)}`, commander, () => ({ type: 'commander_une_expertise', unite: p.unite }));
}

export function actionsDeLaParcelle(p: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (p.demandeEnAttente !== null) return [aide(EN_ATTENTE)];
  if (p.achat !== null) return achatPromis(p.achat);
  if (p.aVendre !== null) return [faireUneOffre(p, p.aVendre, commander)];
  if (p.saisie) return [aide('La banque a saisi cette forêt et cherche un acheteur. Le prix paiera votre dette ; ce qui dépasse sera à vous.')];
  if (p.proprietaire !== 'moi') return [aide('Cette forêt n’est ni à vous, ni à vendre. Vous pouvez seulement la faire expertiser.')];
  const degagement = p.degagement === null ? [] : deciderDuDegagement(p.unite, p.degagement, commander);
  return [...demanderLAide(p, commander), ...degagement, ...vendreSesCoupes(p, commander), ...changerLeTraitement(p, commander), ...assurerLaForet(p, commander)];
}

function vendreSesCoupes(p: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (p.enVente !== null) {
    return [bloc<CommandeDeForet>('Votre coupe', [element('p', {}, phraseDeLaVente(p)!)], 'Retirer de la vente', commander, () => ({ type: 'retirer_la_coupe', unite: p.unite }))];
  }
  if (p.coupes.length === 0) return [aide('Il n’y a rien à couper ici pour l’instant.')];
  if (p.empechement !== null) return [aide(messageDeRefus(p.empechement))];
  return p.coupes.flatMap((c) => vendreUneCoupe(p, c, commander));
}

// U-0154 : elle ne vient qu'à qui la demande.
function demanderLAide({ unite, aide: dossier }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (dossier === null) return [];
  return [bloc<CommandeDeForet>('Aide pour replanter', [
    element('p', {}, PHRASE_DE_L_AIDE),
    lignes([['Montant', montantExact(dossier.montantCentimes)], ['À demander avant le', dateEnClair(dossier.jusquAu)]]),
  ], 'Demander l’aide', commander, () => ({ type: 'demander_l_aide', unite }))];
}

// U-0038 : seulement là où le type de forêt laisse le choix (D-0020).
function changerLeTraitement({ unite, traitement, enVente, chantier }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (traitement === null || traitement.autre === null || enVente !== null || chantier) return [];
  const vers = traitement.autre;
  return [bloc<CommandeDeForet>('Conduite de la forêt', [
    lignes([['Aujourd’hui', nomDuTraitement(traitement)]]),
    element('p', {}, phraseDuChangement(traitement)),
  ], nomDuChangement(traitement), commander, () => ({ type: 'changer_de_traitement', unite, vers }))];
}

// U-0153 : une prime par an, forêt par forêt.
function assurerLaForet({ unite, assurance, garantiesProposees }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (assurance !== null) {
    const phrase = element('p', {}, phraseDeLAssurance(assurance));
    if (assurance.resiliee) return [element('h3', {}, 'Assurance'), phrase];
    return [bloc<CommandeDeForet>('Assurance', [phrase], 'Arrêter à l’échéance', commander, () => ({ type: 'resilier_une_assurance', unite }))];
  }
  if (garantiesProposees.length === 0) return [];
  const choix = element('select', {}, ...garantiesProposees.map((g, rang) => element('option', { value: String(rang) }, choixDeGarantie(g))));
  return [bloc<CommandeDeForet>('Assurer cette forêt', [
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Garantie'), element('span', { class: 'consigne-saisie' }, choix)),
    aide(PHRASE_DE_L_ASSURANCE),
  ], 'Assurer', commander, () => ({ type: 'assurer_une_foret', unite, garantie: garantiesProposees[Number(choix.value)].garantie }))];
}

// D-0331 P7 : la question se pose à la plantation ; sans réponse, personne ne dégage.
function deciderDuDegagement(unite: number, { coutCentimes, jusquAu, retardAns }: NonNullable<VueDeParcelle['degagement']>, commander: Commander): HTMLElement[] {
  const repondre = (accepte: boolean) => (): CommandeDeForet => ({ type: 'decider_du_degagement', unite, accepte });
  return [
    bloc<CommandeDeForet>('Dégager les jeunes arbres ?', [
      element('p', {}, phraseDuDegagement(retardAns)),
      lignes([['Prix du dégagement', montantExact(coutCentimes)], ['Réponse avant le', dateEnClair(jusquAu)]]),
    ], 'Faire dégager', commander, repondre(true)),
    bloc<CommandeDeForet>(null, [], 'Ne pas dégager', commander, repondre(false)),
  ];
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
  return bloc<CommandeDeForet>('Acheter cette forêt', [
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

function vendreUneCoupe(p: VueDeParcelle, coupe: VueDeParcelle['coupes'][number], commander: Commander): HTMLElement[] {
  const canal = element('select', {}, element('option', { value: 'seance' }, 'En séance, aux enchères'), element('option', { value: 'gre' }, 'De gré à gré, dès que possible'));
  const minimum = champDeMontant('Prix minimum', coupe.prixMinimumCentimes);
  const demande = (enPlus: { sansAutorisation?: true }) => (): CommandeDeForet | null => {
    const prixMinimum = lireMontant(minimum.saisie.value);
    return prixMinimum === null ? null : { type: 'vendre_une_coupe', unite: p.unite, coupe: coupe.sorte, enSeance: canal.value === 'seance', prixMinimum, ...enPlus };
  };
  const vente = bloc<CommandeDeForet>(nomDeLaCoupe(coupe.sorte), [
    element('p', {}, effetDeLaCoupe(coupe.sorte)),
    lignes(lignesDeLaCoupe(coupe)),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Vente'), element('span', { class: 'consigne-saisie' }, canal)),
    minimum.bloc,
    aide('Un expert compte et marque les arbres avant la vente. Sous votre minimum, la coupe reste invendue.'),
  ], coupe.amendeEncourueCentimes === null ? 'Mettre en vente' : 'Demander l’autorisation, puis vendre', commander, demande({}));
  return coupe.amendeEncourueCentimes === null ? [vente] : [vente, vendreSansAutorisation(coupe.amendeEncourueCentimes, commander, demande({ sansAutorisation: true }))];
}

// U-0152 : l'avertissement se lit avant de voir le bouton.
function vendreSansAutorisation(amendeEncourueCentimes: number, commander: Commander, demande: () => CommandeDeForet | null): HTMLElement {
  const { motif, sanction } = fenetreDeLaCoupeSansAutorisation(amendeEncourueCentimes);
  return element('details', { class: 'fiche-infraction' }, element('summary', {}, 'Vendre sans attendre l’autorisation'),
    bloc<CommandeDeForet>(null, [element('p', {}, motif), element('p', {}, sanction), aide('Si personne ne contrôle, il ne se passe rien.')], 'Vendre quand même', commander, demande));
}
