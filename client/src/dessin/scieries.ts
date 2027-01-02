// Dessin de V4 (D-0271, U-0099) : les scieries du bassin, à acheter, puis la scierie du joueur.

import goulot from 'lucide-static/icons/triangle-alert.svg';
import type { CommandeDeScierie, RemplacementDeLigne } from '../../../noyau/src/partie-assemblee/scierie-du-joueur';
import type { OrdreDuCarnet } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import type { OrdreDeProduction } from '../../../noyau/src/partie-assemblee/plan-de-production';
import type { OrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import type { CommandeDeTransfert } from '../../../noyau/src/partie-assemblee/transferts-entre-parcs';
import type { BoisDuBassin } from '../../../noyau/src/supply/consignes';
import { nomDeLaScierie } from '../vues/evenements';
import { lireMontant } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import {
  alerteDeSaisie, alerteDuParc, avisSurUneProposition, boisAuParc, CE_QU_EST_LE_CARNET, CE_QUE_FAIT_LE_NEGOCIANT, CE_QUE_COUTE_UN_ENVOI, CE_QUE_LA_SCIERIE_GARDE, CE_QUI_VIENT_AVEC, dernierMoisDeSciage, detailDuCout, etatDeLaCommande, etatDeLaScierie, grumesAEnvoyer, intituleDeLaLigneNeuve, intituleDuCredit, ligneDeLaCommande, lignesDeLaLigneNeuve, lignesDeLOffre, lignesDesAchats, moisDeProduction, nomDeLaLigne, phraseDeLaDestination, phraseDeLaReponse,
  phraseDesAchats, phraseDesEncheres, phraseDuBesoinDeTresorerie, phraseDuChantier, phrasesDeLInstallation, phraseDuBoisAPayer, phraseDuBoisDuDehors, phraseDuGoulot, phraseDuPretPourLaScierie, reglagesDeLaLigne, remplissageDuParc, rendementsEnClair, schemaDuFlux, sortiesDeLaLigne, volume,
  CE_QUE_FAIT_LE_SECHAGE_A_L_AIR, CE_QUE_FAIT_LE_STOCK, lignesDuStock, offreDuNegociant, phraseDesRetards, phraseDesSechoirs, phraseDuStockDeSciages, type Commande, type Etape, type MaScierie, type ScierieDuBassin, type Scieries,
} from '../vues/scieries';
import { aide, bloc, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { maChaine } from './chaine';
import { ouvrirEcran } from './ecran';
import { dessin, element } from './elements';
import { table } from './finances';
import { onglets } from './onglets';
import { planDeProduction } from './plan-de-production';
import { planDAchats } from './plans-du-joueur';
import { previsionsDeMaScierie, type LirePrevisions } from './previsions';

export type OffreDeScierie = Omit<CommandeDeScierie, 'scieurDeDepart'>;

export interface AccesAuxScieries {
  lire(): Promise<Scieries>;
  previsions: LirePrevisions;
  // Rend null si l'offre est reçue, sinon la phrase à montrer.
  offrir(offre: OffreDeScierie): Promise<string | null>;
  transferer(commande: CommandeDeTransfert): Promise<string | null>;
  ordonner(ordre: OrdreDuCarnet): Promise<string | null>;
  remplacerLaLigne(commande: RemplacementDeLigne): Promise<string | null>;
  planifier(ordre: OrdreDeProduction | OrdreDePlan): Promise<string | null>;
}

export interface LiensDesScieries {
  voirSurLaCarte(rang: number): void;
  voirLesConsignes(): void;
}

// `rang` : la scierie à montrer d'abord, si le joueur l'a choisie sur la carte.
export function ouvrirLesScieries(acces: AccesAuxScieries, liens: LiensDesScieries, rang: number | null = null): Promise<void> {
  return ouvrirEcran('Scieries', 'Chargement des scieries…', 'Les scieries n’ont pas pu être chargées.', acces.lire, (lues, fermer) => {
    const puis = <A extends unknown[]>(action: (...a: A) => void) => (...a: A) => {
      fermer();
      action(...a);
    };
    const { miennes } = lues;
    const voir = puis(liens.voirSurLaCarte);
    const mienne = rang === null ? miennes[0] : miennes.find((s) => s.rang === rang);
    const page = element('div', {});
    const montrerLesAutres = () => page.replaceChildren(...lesScieries(lues, rang, acces.offrir, voir, montrer));
    if (mienne === undefined) montrerLesAutres();
    else montrer(mienne);
    return [page];

    // D-0329 P5 : le joueur passe d'une de ses scieries à l'autre, et peut en acheter une de plus.
    function montrer(choisie: MaScierie): void {
      const choix = miennes.map((s) => {
        const b = bouton(nomDeLaScierie(s.rang), () => montrer(s));
        b.setAttribute('aria-pressed', String(s === choisie));
        return b;
      });
      page.replaceChildren(
        element('nav', { class: 'mes-scieries', 'aria-label': 'Mes scieries' }, ...(miennes.length > 1 ? choix : []), bouton('Toutes les scieries du bassin', montrerLesAutres)),
        ...maScierie(choisie, lues.bois, voir, puis(liens.voirLesConsignes), acces));
    }
  });
}

function bouton(texte: string, action: () => void): HTMLElement {
  const b = element('button', { class: 'bouton-retour', type: 'button' }, texte);
  b.addEventListener('click', action);
  return b;
}

// ---------------------------------------------------------------- acheter

function lesScieries({ scieries, miennes, demandeEnAttente }: Scieries, rang: number | null, offrir: AccesAuxScieries['offrir'], voir: (rang: number) => void, montrerLaMienne: (scierie: MaScierie) => void): HTMLElement[] {
  const fiche = element('section', { class: 'scieries-fiche', 'aria-live': 'polite' });
  const boutons = scieries.map((s) => {
    const choisir = element('button', { class: 'scieries-choix', type: 'button' },
      element('strong', {}, nomDeLaScierie(s.rang)), element('span', {}, nomDeLaLigne(s.ligne)), element('span', {}, miennes.some((m) => m.rang === s.rang) ? 'À vous' : etatDeLaScierie(s)));
    choisir.addEventListener('click', () => montrer(s.rang));
    return choisir;
  });
  montrer(rang ?? scieries.find((s) => s.aVendre !== null)?.rang ?? 0);
  return [element('div', { class: 'scieries' }, element('nav', { class: 'scieries-liste', 'aria-label': 'Scieries du bassin' }, ...boutons), fiche)];

  function montrer(choisie: number): void {
    boutons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === choisie)));
    const scierie = scieries[choisie];
    fiche.replaceChildren(
      element('h2', {}, nomDeLaScierie(choisie)),
      lignes(lignesDeLOffre(scierie)),
      ...(scierie.encheres === null ? [] : [element('p', { class: 'message' }, phraseDesEncheres(scierie.encheres))]),
      ...pourLAcheter(scierie),
      bouton('Voir sur la carte', () => voir(choisie)));
  }

  function pourLAcheter(scierie: ScierieDuBassin): HTMLElement[] {
    if (scierie.fermee) return [aide('Cette scierie a fermé. Elle n’achète plus de bois et n’est plus à vendre.')];
    const mienne = miennes.find((s) => s.rang === scierie.rang);
    if (mienne !== undefined) return [element('p', {}, 'Cette scierie est à vous. ', bouton('L’ouvrir', () => montrerLaMienne(mienne)))];
    return demandeEnAttente ? [aide(EN_ATTENTE)] : [offre(scierie, scierie.aVendre!)];
  }

  function offre({ rang: scierie, encheres }: ScierieDuBassin, aVendre: NonNullable<ScierieDuBassin['aVendre']>): HTMLElement {
    const { pretMaximumCentimes, prixDemandeCentimes, negociation, dureeDuPretAnnees: [min, max] } = aVendre;
    const prix = champDeMontant('Votre offre', encheres?.offreCentimes ?? negociation?.contrePropositionCentimes ?? prixDemandeCentimes);
    const pret = champDeMontant('Prêt de la banque', pretMaximumCentimes === 0 ? null : pretMaximumCentimes);
    const duree = choixDeLaDuree(min, max);
    duree.value = String(max);
    const credit = element('input', { type: 'checkbox' });
    const reponse = phraseDeLaReponse(aVendre);
    return bloc<OffreDeScierie>(encheres === null ? 'Faire une offre' : 'Enchérir', [
      ...(reponse === null ? [] : [element('p', { class: 'fiche-reponse' }, reponse)]),
      element('div', { class: 'consigne-reglages' }, prix.bloc,
        ...(pretMaximumCentimes === 0 ? [] : [pret.bloc, element('label', { class: 'consigne-champ' }, element('span', {}, 'Durée du prêt'), element('span', { class: 'consigne-saisie' }, duree))])),
      aide(phraseDuPretPourLaScierie(aVendre)),
      aide(CE_QUI_VIENT_AVEC),
      element('p', { class: 'message' }, phraseDuBesoinDeTresorerie(aVendre)),
      ...(aVendre.creditDeTresorerie.montantCentimes === 0 ? [] : [element('label', { class: 'case-a-cocher' }, credit, element('span', {}, intituleDuCredit(aVendre)))]),
    ], 'Faire cette offre', async (demande) => {
      const refus = await offrir(demande);
      if (refus === null) fiche.replaceChildren(element('h2', {}, nomDeLaScierie(scierie)), aide(EN_ATTENTE));
      return refus;
    }, () => {
      const montant = lireMontant(prix.saisie.value);
      const sansPret = pret.saisie.value.trim() === '';
      const emprunte = sansPret ? null : lireMontant(pret.saisie.value);
      if (montant === null || (!sansPret && emprunte === null)) return null;
      return {
        type: encheres === null ? 'offrir_pour_une_scierie' : 'encherir_pour_une_scierie', scierie, prix: montant, credit: credit.checked,
        pret: emprunte === null ? null : { montant: emprunte, dureeAnnees: Number(duree.value) },
      };
    });
  }
}

// ---------------------------------------------------------------- la sienne

function maScierie(scierie: MaScierie, bois: BoisDuBassin, voir: (rang: number) => void, consignes: () => void, ordres: Pick<AccesAuxScieries, 'previsions' | 'transferer' | 'ordonner' | 'remplacerLaLigne' | 'planifier'>): HTMLElement[] {
  const saisie = alerteDeSaisie(scierie);
  return [
    ...(saisie === null ? [] : [element('p', { class: 'message', role: 'alert' }, saisie)]),
    element('p', { class: 'chapeau' }, `Votre scierie, ${nomDeLaScierie(scierie.rang).toLowerCase()} de la carte. `, bouton('Voir sur la carte', () => voir(scierie.rang))),
    schema(scierie),
    ...onglets('Ma scierie', 'scierie', [
      { nom: 'Chaîne', contenu: () => maChaine(scierie) },
      { nom: 'Plan', contenu: () => planDeProduction(scierie, ordres.planifier) },
      { nom: 'Ligne', contenu: () => ligneDeSciage(scierie, ordres.remplacerLaLigne) },
      { nom: 'Parc', contenu: () => parc(scierie, ordres.transferer) },
      { nom: 'Carnet', contenu: () => carnet(scierie, ordres.ordonner) },
      { nom: 'Production', contenu: () => production(scierie) },
      { nom: 'Achats de bois', contenu: () => achats(scierie, bois, consignes, ordres.planifier) },
      { nom: 'Bois à venir', contenu: () => previsionsDeMaScierie(ordres.previsions, scierie.rang) },
    ]),
  ];
}

// D-0271 : le schéma en tête, le volume du jour sur les flèches, ce qui limite en orange.
function schema(scierie: MaScierie): HTMLElement {
  const { goulot: limite } = scierie.flux;
  const rangQuiLimite = { achats: 0, coupe: 0, transport: 1, ligne: 3 }[limite];
  const etape = ({ nom, valeur, precision, versLaSuite }: Etape, rang: number) => [
    element('li', { class: rang === rangQuiLimite ? 'schema-etape schema-goulot' : 'schema-etape' },
      element('span', {}, nom, ...(rang === rangQuiLimite ? [dessin(goulot, 'icone')] : [])), element('strong', {}, valeur), element('span', {}, precision)),
    ...(versLaSuite === null ? [] : [element('li', { class: 'schema-fleche' }, versLaSuite)]),
  ];
  const sorties = element('li', { class: 'schema-etape schema-sorties' }, ...sortiesDeLaLigne(scierie).flatMap(({ nom, valeur }) => [element('span', {}, nom), element('strong', {}, valeur)]));
  return element('figure', { class: 'schema' },
    element('ol', {}, ...schemaDuFlux(scierie).flatMap(etape), element('li', { class: 'schema-fleche' }, ''), sorties),
    element('figcaption', {}, phraseDuGoulot(scierie)));
}

function ligneDeSciage(scierie: MaScierie, remplacer: AccesAuxScieries['remplacerLaLigne']): HTMLElement[] {
  return [
    ...(scierie.chantier === null ? [] : [element('p', { class: 'message' }, phraseDuChantier(scierie.chantier))]),
    lignes(reglagesDeLaLigne(scierie)),
    element('h2', {}, 'Ce qu’un mètre cube de bois donne en sciages'),
    lignes(rendementsEnClair(scierie)),
    aide('Le reste part en connexes : plaquettes, sciures et écorces, vendus aux industriels.'),
    ...(scierie.saisieVendueLe !== null || scierie.chantier !== null ? [] : [ligneNeuve(scierie, remplacer)]),
  ];
}

function ligneNeuve(scierie: MaScierie, remplacer: AccesAuxScieries['remplacerLaLigne']): HTMLElement {
  const { lignesNeuves, dureeDuPretAnnees: [min, max] } = scierie;
  const taille = element('select', {}, ...lignesNeuves.map((l) => element('option', { value: l.ligne }, intituleDeLaLigneNeuve(scierie, l))));
  const choisie = () => lignesNeuves.find((l) => l.ligne === taille.value)!;
  const detail = element('div', { 'aria-live': 'polite' });
  const reglagesDuPret = element('div', { class: 'consigne-reglages' });
  let pret = champDeMontant('Prêt de la banque', null);
  const duree = choixDeLaDuree(min, max);
  duree.value = String(max);
  taille.addEventListener('change', montrer);
  montrer();
  const cadre = bloc<RemplacementDeLigne>('Installer une ligne neuve', [
    element('label', { class: 'consigne-champ' }, element('span', {}, 'Taille'), element('span', { class: 'consigne-saisie' }, taille)),
    detail,
    reglagesDuPret,
  ], 'Acheter cette ligne', async (commande) => {
    const refus = await remplacer(commande);
    if (refus === null) cadre.replaceChildren(aide(EN_ATTENTE));
    return refus;
  }, () => {
    const sansPret = pret.saisie.value.trim() === '';
    const montant = sansPret ? null : lireMontant(pret.saisie.value);
    if (!sansPret && montant === null) return null;
    return { type: 'remplacer_la_ligne', scierie: scierie.rang, ligne: choisie().ligne, pret: montant === null ? null : { montant, dureeAnnees: Number(duree.value) } };
  });
  return cadre;

  function montrer(): void {
    const neuve = choisie();
    detail.replaceChildren(lignes(lignesDeLaLigneNeuve(scierie, neuve)), ...phrasesDeLInstallation(neuve).map((phrase) => element('p', {}, phrase)));
    pret = champDeMontant('Prêt de la banque', neuve.pretMaximumCentimes === 0 ? null : neuve.pretMaximumCentimes);
    reglagesDuPret.replaceChildren(...(neuve.pretMaximumCentimes === 0 ? [] : [pret.bloc, element('label', { class: 'consigne-champ' }, element('span', {}, 'Durée du prêt'), element('span', { class: 'consigne-saisie' }, duree))]));
  }
}

function parc(scierie: MaScierie, transferer: AccesAuxScieries['transferer']): HTMLElement[] {
  const { flux, parc: { capaciteM3 } } = scierie;
  const alerte = alerteDuParc(scierie);
  const remplissage = `${volume(flux.auParcM3)} sur ${volume(capaciteM3)}`;
  return [
    element('p', {}, `Le parc contient ${remplissage}.`),
    element('progress', { class: 'retour-barre', max: '1', value: String(remplissageDuParc(scierie)), 'aria-label': remplissage }),
    ...(scierie.parc.bois.length === 0 ? [element('p', {}, 'Aucun bois au parc.')] : [table(['Essence', 'Volume', 'Le plus vieux, depuis l’abattage', 'Déclassé'], boisAuParc(scierie), 1)]),
    ...(alerte === null ? [] : [element('p', { class: 'message' }, alerte)]),
    ...(scierie.autresScieries.length === 0 || scierie.saisieVendueLe !== null ? [] : [envoyerDesGrumes(scierie, transferer)]),
  ];
}

// D-0341 P2.
function envoyerDesGrumes(scierie: MaScierie, transferer: AccesAuxScieries['transferer']): HTMLElement {
  const reponse = element('p', { role: 'status' });
  const lignesDuParc = grumesAEnvoyer(scierie).map(({ essence, classe, texte, enPartance }) => {
    const envoyer = (vers: number, intitule: string) => bouton(intitule, () => void transferer({ type: 'transferer_des_grumes', de: scierie.rang, vers, essence, classe }).then((refus) => {
      reponse.textContent = refus ?? EN_ATTENTE;
    }));
    const actions = enPartance === null ? scierie.autresScieries.map((s) => envoyer(s.rang, `Envoyer à la ${nomDeLaScierie(s.rang).toLowerCase()}`)) : [`${enPartance}. `, envoyer(scierie.rang, 'Garder ici')];
    return element('tr', {}, ...texte.map((t) => element('td', {}, t)), element('td', {}, ...actions));
  });
  return element('section', {},
    element('h2', {}, 'Envoyer des grumes à une autre de vos scieries'),
    element('ul', {}, ...scierie.autresScieries.map((s) => element('li', {}, phraseDeLaDestination(s)))),
    element('table', { class: 'ventes' }, element('thead', {}, element('tr', {}, ...['Essence', 'Diamètre', 'Volume', ''].map((t) => element('th', { scope: 'col' }, t)))), element('tbody', {}, ...lignesDuParc)),
    reponse,
    aide(CE_QUE_COUTE_UN_ENVOI));
}

// D-0338, U-0140.
function carnet(scierie: MaScierie, ordonner: AccesAuxScieries['ordonner']): HTMLElement[] {
  const { propositions, acceptees } = scierie.carnet;
  const choix = (commande: Commande) => {
    const cadre = element('div', { class: 'boutons-de-vente' });
    const envoyer = (accepter: boolean, intitule: string) => bouton(intitule, () => void ordonner({ type: 'repondre_a_une_commande', scierie: scierie.rang, commande: commande.id, accepter }).then((refus) => cadre.replaceChildren(aide(refus ?? EN_ATTENTE))));
    cadre.append(envoyer(true, 'Accepter'), envoyer(false, 'Refuser'));
    return cadre;
  };
  const acheter = (commande: Commande) => {
    const offre = offreDuNegociant(commande);
    if (offre === null) return '';
    const cadre = element('div', { class: 'boutons-de-vente' });
    cadre.append(bouton(offre, () => void ordonner({ type: 'acheter_des_sciages', scierie: scierie.rang, commande: commande.id }).then((refus) => cadre.replaceChildren(aide(refus ?? EN_ATTENTE)))));
    return cadre;
  };
  return [
    aide(CE_QU_EST_LE_CARNET),
    reglerLeCarnet(scierie, ordonner),
    element('h2', {}, 'Commandes à livrer'),
    acceptees.length === 0 ? element('p', {}, 'Aucune commande à livrer.') : table(['Sciages', 'Volume', 'Prix par m³', 'À livrer le', 'Avancement', ''], acceptees.map((c) => [...ligneDeLaCommande(c), etatDeLaCommande(c), acheter(c)]), 1),
    ...(acceptees.length === 0 ? [] : [aide(CE_QUE_FAIT_LE_NEGOCIANT)]),
    element('p', {}, phraseDesRetards(scierie)),
    element('h2', {}, 'Stock de sciages'),
    element('p', {}, phraseDesSechoirs(scierie)),
    element('p', {}, phraseDuStockDeSciages(scierie)),
    ...(scierie.carnet.stock.length === 0 ? [] : [table(['Sciages sans commande', 'Volume'], lignesDuStock(scierie), 1)]),
    element('h2', {}, 'Commandes proposées cette semaine'),
    propositions.length === 0 ? element('p', {}, 'Aucune pour l’instant. Il faut avoir scié la semaine passée.') : table(['Sciages', 'Volume', 'Prix par m³', 'À livrer le', '', ''], propositions.map((c) => [...ligneDeLaCommande(c), avisSurUneProposition(c), choix(c)]), 1),
  ];
}

// D-0344 : ce que la scierie fait sans attendre le joueur.
function reglerLeCarnet({ rang, carnet: { reglages, decoteComptant, sechageALAir } }: MaScierie, ordonner: AccesAuxScieries['ordonner']): HTMLElement {
  const caseACocher = (intitule: string, cochee: boolean) => {
    const saisie = element('input', { type: 'checkbox' });
    saisie.checked = cochee;
    return { saisie, bloc: element('label', { class: 'case-a-cocher' }, saisie, element('span', {}, intitule)) };
  };
  const accepter = caseACocher('Accepter chaque semaine les commandes que ma scierie peut tenir, avec les grumes de son parc et son stock de sciages', reglages.accepterCeQuiTient);
  const garder = caseACocher('Garder en stock les sciages sans commande', reglages.garderEnStock);
  const secher = caseACocher('Quand le séchoir est plein, sécher à l’air au lieu de vendre vert', reglages.secherALAir);
  return bloc<OrdreDuCarnet>('Vos consignes', [accepter.bloc, garder.bloc, aide(CE_QUE_FAIT_LE_STOCK(decoteComptant)), secher.bloc, aide(CE_QUE_FAIT_LE_SECHAGE_A_L_AIR(sechageALAir.semaines))], 'Appliquer', async (ordre) => (await ordonner(ordre)) ?? EN_ATTENTE,
    () => ({ type: 'regler_le_carnet', scierie: rang, accepterCeQuiTient: accepter.saisie.checked, garderEnStock: garder.saisie.checked, secherALAir: secher.saisie.checked }));
}

function production(scierie: MaScierie): HTMLElement[] {
  const dernier = dernierMoisDeSciage(scierie);
  if (dernier === null) return [element('p', {}, 'Votre scierie n’a encore rien scié pour vous. Le premier bois arrive après l’achat d’une coupe, le chantier et le transport.')];
  return [
    table(['Mois', 'Bois scié', 'Sciages', 'Dont certifiés', 'Coût par m³', 'Vente par m³', 'Marge par m³'], scierie.mois.map(moisDeProduction), 1),
    element('h2', {}, `${moisDeProduction(dernier)[0]} : le détail par m³ de sciages`),
    lignes(detailDuCout(dernier)),
    aide('Un mois où la scierie tourne peu coûte plus cher au mètre cube : l’entretien se paie de toute façon. Les échéances de votre prêt n’entrent pas dans ce calcul.'),
  ];
}

function achats(scierie: MaScierie, bois: BoisDuBassin, consignes: () => void, planifier: AccesAuxScieries['planifier']): HTMLElement[] {
  const demandes = lignesDesAchats(scierie);
  return [
    element('p', {}, phraseDesAchats(scierie)),
    ...(demandes.length === 0 ? [] : [table(['Essence', 'Diamètre', 'Par semaine', 'Prix maximal par m³', 'Reste à acheter'], demandes, 2)]),
    element('p', {}, phraseDuBoisDuDehors(scierie)),
    aide(CE_QUE_LA_SCIERIE_GARDE),
    element('p', {}, phraseDuBoisAPayer(scierie)),
    aide('Le bois certifié que vous achetez garde son label si votre entreprise est certifiée : écran Marché, onglet Certification.'),
    bouton('Régler les achats dans mes consignes', consignes),
    ...(scierie.saisieVendueLe !== null ? [] : planDAchats(scierie, bois, planifier)),
  ];
}
