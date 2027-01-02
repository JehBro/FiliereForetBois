// Dessin de l'onglet Actions : acheter la forêt (V3, D-0273), y vendre une coupe (U-0018).
// Le serveur vérifie tout ; un refus s'affiche sous le bouton.

import type { CommandeDeForet, DemandeDeDecoupe } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { dateEnClair } from '../vues/bassin';
import {
  ORDRES_DE_JARDINAGE, PHRASE_DU_JARDINAGE, SEULEMENT_DU_BOIS_D_INDUSTRIE, coutDeLAchat, effetDeLaCoupe, fenetreDeLaCoupeSansAutorisation, nomDuChangement, nomDuTraitement, phraseDuChangement, enPourCent, lignesDeLaCoupe, lireMontant, montantEstime, nomDeLaCoupe, choixDeGarantie, PHRASE_DE_L_AIDE, PHRASE_DE_L_ASSURANCE, PHRASE_DU_DEBROUSSAILLEMENT, phraseDeLAssurance, phraseDeLEntretien, phraseDeLaVente, phraseDuDegagement, phraseDeNegociation,
  avertissementDeCertification, phraseDeLaCertification, phraseDeLaVenteDeForet, phraseDeLEngagement, phraseDesFraisDeVente, REFERENTIELS, type Referentiel,
  phraseDuPretPourLAchat, phraseDuPrixDUneExpertise, PHRASE_DE_LA_LIVRAISON, PHRASE_DU_RATTACHEMENT, scierieProposee, type Ligne, type VueDeParcelle,
} from '../vues/fiche-de-parcelle';
import { nomDeLaScierie } from '../vues/evenements';
import { avertissementDeVolume, type VueDeGestion } from '../vues/gestion';
import { montantExact } from '../vues/montants';
import { messageDeRefus } from '../vues/premier-lancement';
import { dessinerLesDiametres } from './bois-par-diametre';
import { aide, bloc, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { choisirUneEclaircie, eclaircieDemandee, prixAuChamp, type ChoixALEcran } from './choix-d-eclaircie';
import { element } from './elements';
import { decouperLaForet, reunirLaForet, type LireLePlan } from './redessin';
import { gererEnSerie } from './series';
import { planDeMesForets } from './plan-de-gestion';
import { confierMesForets, gererCetteForet } from './gestion';

// Rend null si la demande est reçue, sinon la phrase à montrer.
export type Commander = (commande: Exclude<CommandeDeForet, { type: 'decouper_la_foret' }> | DemandeDeDecoupe) => Promise<string | null>;

export function demanderUneExpertise(p: VueDeParcelle, commander: Commander): HTMLElement {
  if (p.expertiseRendueLe !== null) return aide(`Expertise commandée, rendue le ${dateEnClair(p.expertiseRendueLe)}.`);
  if (p.demandeEnAttente !== null) return aide(EN_ATTENTE);
  const nom = p.expertise === null ? 'Faire expertiser' : 'Mettre l’expertise à jour';
  return bloc<CommandeDeForet>(null, [aide(phraseDuPrixDUneExpertise(p))], `${nom} pour ${montantExact(p.prixDUneExpertiseCentimes)}`, commander, () => ({ type: 'commander_une_expertise', unite: p.unite }));
}

export function actionsDeLaParcelle(p: VueDeParcelle, commander: Commander, lireLePlan: LireLePlan): HTMLElement[] {
  if (p.demandeEnAttente !== null) return [aide(EN_ATTENTE)];
  if (p.achat !== null) return achatPromis(p.achat);
  const gestion = p.gestion === null ? [] : gererCetteForet(p.unite, p.gestion, commander);
  if (p.aVendre !== null) return [faireUneOffre(p, p.aVendre, commander), ...gestion];
  if (p.saisie) return [aide('La banque a saisi cette forêt et cherche un acheteur. Le prix paiera votre dette ; ce qui dépasse sera à vous.')];
  if (p.gestion !== null) return p.gestion.contrat === null ? gestion : [...vendreSesCoupes(p, commander), ...gestion];
  if (p.proprietaire !== 'moi') return [aide('Cette forêt n’est ni à vous, ni à vendre. Vous pouvez seulement la faire expertiser.')];
  // Une forêt à vendre ne change plus : seule la vente se montre.
  if (p.venteDeMaForet !== null && phraseDeLaVenteDeForet(p.venteDeMaForet) !== null) return vendreLaForet(p, commander);
  const degagement = p.degagement === null ? [] : deciderDuDegagement(p.unite, p.degagement, commander);
  return [...demanderLAide(p, commander), ...degagement, ...vendreSesCoupes(p, commander), ...rattacherLaForet(p, commander), ...(p.gestionnaire === null ? [] : confierMesForets(p.unite, p.gestionnaire, commander)), ...(p.plan === null ? [] : planDeMesForets(p.unite, p.plan, commander)), ...changerLeTraitement(p, commander), ...reglerLesCoupes(p, commander), ...debroussaillerLaForet(p, commander), ...assurerLaForet(p, commander), ...certifierLaForet(p, commander), ...gererEnSerie(p, commander), ...reunirLaForet(p, commander), ...decouperLaForet(p, commander, lireLePlan), ...vendreLaForet(p, commander)];
}

function vendreSesCoupes(p: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (p.enVente !== null) {
    return [bloc<CommandeDeForet>(p.enVente.livreeA === null ? 'Coupe en vente' : 'Coupe pour votre scierie', [element('p', {}, phraseDeLaVente(p)!)], p.enVente.livreeA === null ? 'Retirer de la vente' : 'Renoncer à cette coupe', commander, () => ({ type: 'retirer_la_coupe', unite: p.unite }))];
  }
  if (p.coupes.length === 0) return [aide('Il n’y a rien à couper ici pour l’instant.')];
  if (p.empechement !== null) return [aide(messageDeRefus(p.empechement))];
  return p.coupes.flatMap((c) => {
    const choix = c.eclaircies.length === 0 ? null : choisirUneEclaircie(c.eclaircies);
    return [...vendreUneCoupe(p, c, choix, commander), ...livrerASaScierie(p, c, choix, commander)];
  });
}

const choixDeScierie = (rangs: number[], choisie: number | null): HTMLOptionElement[] =>
  rangs.map((rang) => element('option', { value: String(rang), ...(rang === choisie ? { selected: '' } : {}) }, nomDeLaScierie(rang)));

// U-0155 : le bois de ses forêts pour ses scieries.
function livrerASaScierie(p: VueDeParcelle, { sorte, scieriesPossibles, amendeEncourueCentimes }: VueDeParcelle['coupes'][number], choix: ChoixALEcran | null, commander: Commander): HTMLElement[] {
  if (scieriesPossibles.length === 0) return [];
  const scierie = element('select', {}, ...choixDeScierie(scieriesPossibles, scierieProposee(p, scieriesPossibles)));
  return [bloc<CommandeDeForet>(null, [
    aide(PHRASE_DE_LA_LIVRAISON),
    ...(choix === null ? [] : [aide('Avec l’éclaircie choisie ci-dessus.')]),
    ...(scieriesPossibles.length === 1 ? [] : [element('label', { class: 'consigne-champ' }, element('span', {}, 'Scierie'), element('span', { class: 'consigne-saisie' }, scierie))]),
  ], amendeEncourueCentimes === null ? 'Livrer à ma scierie' : 'Demander l’autorisation, puis livrer à ma scierie', commander, () => ({ type: 'livrer_une_coupe', unite: p.unite, coupe: sorte, scierie: Number(scierie.value), ...eclaircieDemandee(choix) }))];
}

function rattacherLaForet({ unite, mesScieries, rattacheeA }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (mesScieries.length === 0) return [];
  const choix = element('select', {}, element('option', { value: '' }, 'Aucune'), ...choixDeScierie(mesScieries, rattacheeA));
  return [bloc<CommandeDeForet>('Forêt au service d’une scierie', [
    aide(PHRASE_DU_RATTACHEMENT),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Scierie'), element('span', { class: 'consigne-saisie' }, choix)),
  ], 'Enregistrer', commander, () => ({ type: 'rattacher_la_foret', unite, scierie: choix.value === '' ? null : Number(choix.value) }))];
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

// U-0020 : sans objet dans une futaie régulière, qui s'éclaircit puis se coupe.
function reglerLesCoupes({ unite, jardinage }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (jardinage === null) return [];
  const { reglage, rotation, prelevementMax, prochainPassageLe } = jardinage;
  const annees = Array.from({ length: rotation.max - rotation.min + 1 }, (_, i) => rotation.min + i);
  const choixDe = <T extends string | number>(valeurs: [T, string][], actuel: T) =>
    element('select', {}, ...valeurs.map(([value, nom]) => element('option', { value: String(value), ...(value === actuel ? { selected: '' } : {}) }, nom)));
  const tousLes = choixDe(annees.map((n) => [n, `${n} ans`]), reglage.rotationAnnees);
  const ordre = choixDe(Object.entries(ORDRES_DE_JARDINAGE) as [typeof reglage.ordre, string][], reglage.ordre);
  const taux = element('input', { type: 'number', min: '1', max: String(Math.round(prelevementMax * 100)), step: '1', value: String(Math.round(reglage.prelevementMax * 100)) });
  const champ = (nom: string, ...saisie: (Node | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, nom), element('span', { class: 'consigne-saisie' }, ...saisie));
  return [bloc<CommandeDeForet>('Rythme des coupes', [
    lignes([['Prochain passage', `vers le ${dateEnClair(prochainPassageLe)}`]]),
    champ('Une coupe tous les', tousLes),
    champ(`Part du bois enlevée, ${enPourCent(prelevementMax)} au plus`, taux, ' %'),
    champ('Arbres choisis', ordre),
    aide(PHRASE_DU_JARDINAGE),
  ], 'Enregistrer', commander, () => ({ type: 'regler_le_jardinage', unite, reglage: { rotationAnnees: Number(tousLes.value), prelevementMax: Number(taux.value) / 100, ordre: ordre.value as typeof reglage.ordre } }))];
}

// U-0078.
function debroussaillerLaForet({ unite, debroussaillement }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (debroussaillement === null) return [];
  const { premierPassageCentimes, entretienAnnuelCentimes, entretien } = debroussaillement;
  if (entretien === null) {
    return [bloc<CommandeDeForet>('Protéger du feu', [
      aide(PHRASE_DU_DEBROUSSAILLEMENT),
      lignes([['Premier passage', montantExact(premierPassageCentimes)], ['Puis chaque année', montantExact(entretienAnnuelCentimes)]]),
    ], 'Débroussailler', commander, () => ({ type: 'debroussailler_une_foret', unite }))];
  }
  const phrase = element('p', {}, phraseDeLEntretien(entretienAnnuelCentimes, entretien));
  if (entretien.arrete) return [element('h3', {}, 'Protéger du feu'), phrase];
  return [bloc<CommandeDeForet>('Protéger du feu', [phrase], 'Arrêter l’entretien', commander, () => ({ type: 'arreter_le_debroussaillement', unite }))];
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

// U-0136.
function certifierLaForet({ unite, certification }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (certification === null) return [];
  const engagement = phraseDeLEngagement(certification);
  if (engagement !== null) {
    if (certification.engagement!.arretee) return [element('h3', {}, 'Certification'), element('p', {}, engagement)];
    return [bloc<CommandeDeForet>('Certification', [element('p', {}, engagement)], 'Arrêter à l’échéance', commander, () => ({ type: 'arreter_la_certification', unite }))];
  }
  const choix = element('select', {}, ...Object.entries(REFERENTIELS).map(([value, nom]) => element('option', { value }, nom)));
  return [bloc<CommandeDeForet>('Certifier cette forêt', [
    element('p', {}, phraseDeLaCertification(certification)),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Référentiel'), element('span', { class: 'consigne-saisie' }, choix)),
  ], `Certifier pour ${montantExact(certification.coutParAnCentimes)} par an`, commander, () => ({ type: 'certifier_la_foret', unite, referentiel: choix.value as Referentiel }))];
}

// U-0045, D-0353 P1 : sur le marché des forêts, comme toutes les autres.
function vendreLaForet({ unite, venteDeMaForet: vente }: VueDeParcelle, commander: Commander): HTMLElement[] {
  if (vente === null) return [];
  const enCours = phraseDeLaVenteDeForet(vente);
  if (vente.promesse !== null) return [element('h3', {}, 'Vente de la forêt'), element('p', {}, enCours!)];
  if (enCours !== null) return [bloc<CommandeDeForet>('Vente de la forêt', [element('p', {}, enCours)], 'La garder', commander, () => ({ type: 'garder_la_foret', unite }))];
  if (vente.empechement !== null) return [element('h3', {}, 'Vendre cette forêt'), aide(messageDeRefus(vente.empechement))];
  const minimum = champDeMontant('Prix minimum', vente.valeurCentimes);
  return [bloc<CommandeDeForet>('Vendre cette forêt', [
    lignes([['Valeur estimée', vente.valeurCentimes === null ? 'Inconnue sans expertise' : montantEstime(vente.valeurCentimes)]]),
    minimum.bloc,
    aide(phraseDesFraisDeVente(vente)),
  ], 'Mettre la forêt en vente', commander, () => {
    const prixMinimum = lireMontant(minimum.saisie.value);
    return prixMinimum === null ? null : { type: 'vendre_la_foret', unite, prixMinimum };
  })];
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

function vendreUneCoupe(p: VueDeParcelle, coupe: VueDeParcelle['coupes'][number], choix: ChoixALEcran | null, commander: Commander): HTMLElement[] {
  const canal = element('select', {}, ...(coupe.seanceOuverte ? [element('option', { value: 'seance' }, 'En séance, aux enchères')] : []), element('option', { value: 'gre' }, 'De gré à gré, dès que possible'));
  const minimum = champDeMontant('Prix minimum', coupe.prixMinimumCentimes);
  choix?.suivre(({ estimation }) => { minimum.saisie.value = prixAuChamp(estimation); });
  const demande = (enPlus: { sansAutorisation?: true; auDelaDuVolume?: true }) => (): CommandeDeForet | null => {
    const prixMinimum = lireMontant(minimum.saisie.value);
    return prixMinimum === null ? null : { type: 'vendre_une_coupe', unite: p.unite, coupe: coupe.sorte, enSeance: canal.value === 'seance', prixMinimum, ...eclaircieDemandee(choix), ...enPlus };
  };
  const avertissement = avertissementDeCertification(coupe);
  const vente = bloc<CommandeDeForet>(nomDeLaCoupe(coupe.sorte), [
    element('p', {}, effetDeLaCoupe(coupe.sorte)),
    ...(choix === null ? [] : [choix.bloc]),
    lignes(lignesDeLaCoupe(coupe)),
    // Une éclaircie montre la sienne avec le choix de son type.
    ...(choix === null ? dessinerLesDiametres(coupe.parDiametre) : []),
    ...(avertissement === null ? [] : [element('p', { class: 'fiche-reponse' }, avertissement)]),
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Vente'), element('span', { class: 'consigne-saisie' }, canal)),
    ...(coupe.seanceOuverte ? [] : [aide(SEULEMENT_DU_BOIS_D_INDUSTRIE)]),
    minimum.bloc,
    aide('Un expert compte et marque les arbres avant la vente. Sous votre minimum, la coupe reste invendue.'),
  ], coupe.amendeEncourueCentimes === null ? 'Mettre en vente' : 'Demander l’autorisation, puis vendre', commander, demande({}));
  if (p.gestion !== null) return [vente, vendreAuDelaDuVolume(p.gestion, commander, demande({ auDelaDuVolume: true }))];
  return coupe.amendeEncourueCentimes === null ? [vente] : [vente, vendreSansAutorisation(coupe.amendeEncourueCentimes, commander, demande({ sansAutorisation: true }))];
}

// D-0226 G3 : le joueur peut dépasser, une fois averti.
function vendreAuDelaDuVolume(gestion: VueDeGestion, commander: Commander, demande: () => CommandeDeForet | null): HTMLElement {
  return element('details', { class: 'fiche-infraction' }, element('summary', {}, 'Vendre même au-delà du volume permis'),
    bloc<CommandeDeForet>(null, [element('p', {}, avertissementDeVolume(gestion))], 'Vendre quand même', commander, demande));
}

// U-0152 : l'avertissement se lit avant de voir le bouton.
function vendreSansAutorisation(amendeEncourueCentimes: number, commander: Commander, demande: () => CommandeDeForet | null): HTMLElement {
  const { motif, sanction } = fenetreDeLaCoupeSansAutorisation(amendeEncourueCentimes);
  return element('details', { class: 'fiche-infraction' }, element('summary', {}, 'Vendre sans attendre l’autorisation'),
    bloc<CommandeDeForet>(null, [element('p', {}, motif), element('p', {}, sanction), aide('Si personne ne contrôle, il ne se passe rien.')], 'Vendre quand même', commander, demande));
}
