// Dessin de V7 (D-0273 point 6) : prix, coupes à vendre, séances, forêts à vendre.

import type { CommandeDeCertificat } from '../../../noyau/src/partie-assemblee/chaine-de-controle';
import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { CommandeDeContrat } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { CommandeDeCoupe } from '../../../noyau/src/partie-assemblee/coupes-achetees-par-le-joueur';
import type { CommandeDeVente, LieuDeVente } from '../../../noyau/src/partie-assemblee/ventes-au-bord-de-la-route';
import { dateEnClair, type Bassin } from '../vues/bassin';
import { nomDeLaParcelle, nomDeLaScierie } from '../vues/evenements';
import { scierieALAchat } from '../vues/scieries';
import { lireMontant, nomDeLEssence } from '../vues/fiche-de-parcelle';
import { repereDeLaCourbe } from '../vues/finances';
import type { MarcheDesForets } from '../vues/forets-a-vendre';
import {
  A_QUOI_SERT_LE_CERTIFICAT, AUCUN_BOIS_COUPE, boisDeLaCoupe, COMMENT_SE_VEND_MON_BOIS, ligneDeMonBois, nomDeMonBois, seVendHorsDuBassin, type MonBois, CE_QU_EST_L_INDICE, CE_QU_EST_L_INDUSTRIE, CE_QU_EST_LE_COURS, CE_QUI_SE_PAIE_PLUS_TARD, commentElleSeVend, coursDesSciages, coursDuBoisSurPied, detailDeLaCoupe, filtrerLesCoupes, ligneDeLaCoupe, ligneDuResultat,
  lignesDesSeances, lignesDuCertificat, nomDeLaCoupe, phraseDesSeances, phraseDuResultat, prixDeLIndustrie, reponseDuVendeur, type Coupe, type CoursDUnProduit, type FiltreDeCoupes, type Marche, type TriDeCoupes,
} from '../vues/marche';
import { montantExact } from '../vues/montants';
import { MESSAGES_DE_REFUS } from '../vues/premier-lancement';
import { aide, bloc, champDeMontant, EN_ATTENTE, lignes } from './champs';
import { mesContrats } from './contrats';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { table } from './finances';
import { listeDesForetsAGerer } from './gestion';
import { listeDesForetsAVendre } from './forets-a-vendre';
import { courbeDansLeTemps, DEMI_ECRAN } from './graphiques';
import { onglets } from './onglets';
import { dessinerLesDiametres } from './bois-par-diametre';
import { calendrierDuMarche, previsionsDuMarche, type LirePrevisions } from './previsions';

export interface AccesAuMarche {
  lire(): Promise<Marche>;
  previsions: LirePrevisions;
  // Rend null si l'offre est reçue, sinon la phrase à montrer.
  offrir(demande: CommandeDeCoupe | CommandeDeVente | CommandeDeContrat | CommandeDeCertificat | CommandeDeForet): Promise<string | null>;
}

const LIGNES_AFFICHEES_MAX = 100;

export function ouvrirLeMarche(acces: AccesAuMarche, lireLesForets: () => Promise<MarcheDesForets>, bassin: Bassin, voirSurLaCarte: (unite: number) => void): Promise<void> {
  return ouvrirEcran('Marché', 'Chargement du marché…', 'Le marché n’a pas pu être chargé.', async () => ({ marche: await acces.lire(), forets: await lireLesForets() }), ({ marche, forets }, fermer) => {
    const voir = (unite: number) => {
      fermer();
      voirSurLaCarte(unite);
    };
    return onglets('Marché', 'marche', [
      { nom: 'Prix', contenu: () => prix(marche) },
      { nom: 'Coupes à vendre', contenu: () => [coupes(marche, acces.offrir, voir)] },
      { nom: 'Prévisions', contenu: () => previsionsDuMarche(acces.previsions) },
      { nom: 'Mon calendrier de coupes', contenu: () => calendrierDuMarche(acces.previsions, acces.offrir, voir) },
      { nom: 'Mon bois coupé', contenu: () => monBois(marche.monBois, acces.offrir) },
      { nom: 'Contrats', contenu: () => mesContrats(marche, acces.offrir) },
      { nom: 'Certification', contenu: () => [certification(marche, acces.offrir)] },
      { nom: 'Séances', contenu: () => seances(marche, voir) },
      { nom: 'Forêts à vendre', contenu: () => listeDesForetsAVendre(forets.forets, bassin, voir) },
      { nom: 'Forêts à gérer', contenu: () => listeDesForetsAGerer(forets.aGerer, voir) },
    ]);
  });
}

function bouton(texte: string, classe: string, action: () => void): HTMLElement {
  const b = element('button', { class: classe, type: 'button' }, texte);
  b.addEventListener('click', action);
  return b;
}

// ---------------------------------------------------------------- les prix

function prix(marche: Marche): HTMLElement[] {
  return [
    coursAvecCourbe('Bois sur pied', CE_QU_EST_LE_COURS, ['Essence', 'Prix par m³', 'Sur un an'], coursDuBoisSurPied(marche), marche, 'par m³ sur pied'),
    coursAvecCourbe('Sciages', CE_QU_EST_L_INDICE, ['Famille', 'Indice', 'Sur un an'], coursDesSciages(marche), marche, 'indice, 100 au départ'),
    element('section', {}, element('h2', {}, 'Bois d’industrie et de chauffage'), aide(CE_QU_EST_L_INDUSTRIE), element('div', { class: 'marche-etroit' }, table(['Essence', 'Prix par m³'], prixDeLIndustrie(marche), 1))),
  ];
}

// Un clic sur une ligne montre sa courbe.
function coursAvecCourbe(titre: string, explication: string, entetes: string[], liste: CoursDUnProduit[], { releves }: Marche, unite: string): HTMLElement {
  const courbe = element('div', { class: 'marche-courbe', 'aria-live': 'polite' });
  const boutons = liste.map((c) => bouton(c.nom, 'ventes-voir', () => montrer(c)));
  montrer(liste[0]);
  return element('section', {}, element('h2', {}, titre), aide(explication),
    element('div', { class: 'marche-cours' }, table(entetes, liste.map((c, rang) => [boutons[rang], ...c.ligne]), 1), courbe));

  function montrer(choisi: CoursDUnProduit): void {
    boutons.forEach((b, rang) => b.setAttribute('aria-pressed', String(liste[rang] === choisi)));
    courbe.replaceChildren(courbeDansLeTemps(`${choisi.nom}, ${unite}`, 'premier jour de chaque mois', choisi.valeurs.map((valeur, rang) => ({
      repere: repereDeLaCourbe(releves[rang].jour, rang === releves.length - 1), valeur, texte: choisi.ecrire(valeur),
    })), DEMI_ECRAN));
  }
}

// ---------------------------------------------------------------- les coupes à vendre

function coupes(marche: Marche, offrir: AccesAuMarche['offrir'], voir: (unite: number) => void): HTMLElement {
  const page = element('div', {});
  const filtre: FiltreDeCoupes = { canal: null, essence: null, pourMaScierie: false, mesOffres: false };
  let tri: TriDeCoupes = 'date';
  const { coupes: toutes, lotsEnAttente } = marche;
  if (toutes.length === 0) return element('p', {}, 'Aucune coupe n’est à vendre en ce moment.');
  const possedeUneScierie = toutes.some((c) => c.versMesScieries.length > 0);
  const nombre = element('p', { class: 'aide', role: 'status' });
  const cadre = element('div', {});

  const essences = [...new Set(toutes.map((c) => c.essencePrincipale))].sort((a, b) => nomDeLEssence(a).localeCompare(nomDeLEssence(b)));
  const filtres = element('div', { class: 'consigne-reglages ventes-filtres' },
    champListe('Vente', [['', 'Toutes'], ['seance', 'En séance'], ['gre_a_gre', 'De gré à gré']], (v) => (filtre.canal = v === '' ? null : (v as FiltreDeCoupes['canal']))),
    champListe('Essence principale', [['', 'Toutes'], ...essences.map((e): [string, string] => [e, nomDeLEssence(e)])], (v) => (filtre.essence = v === '' ? null : v)),
    champListe('Trier par', [['date', 'Date de vente'], ['volume', 'Volume, les grandes d’abord'], ['essence', 'Essence'], ...(possedeUneScierie ? [['distance', 'Distance de ma scierie'] as [string, string]] : [])], (v) => (tri = v as TriDeCoupes)),
    ...(possedeUneScierie ? [caseACocher('Que ma scierie peut scier', (c) => (filtre.pourMaScierie = c))] : []),
    caseACocher('Avec une offre de moi', (c) => (filtre.mesOffres = c)));
  montrerLaListe();
  return page;

  function montrerLaListe(): void {
    remplir();
    page.replaceChildren(filtres, nombre, cadre);
  }

  function remplir(): void {
    const gardees = filtrerLesCoupes(toutes, filtre, tri);
    const visibles = gardees.slice(0, LIGNES_AFFICHEES_MAX);
    nombre.textContent = `${gardees.length} coupe${gardees.length > 1 ? 's' : ''}${visibles.length < gardees.length ? `, les ${visibles.length} premières affichées` : ''}.`;
    cadre.replaceChildren(table(['Coupe', 'Essence principale', 'Vente', 'Mon offre', 'Volume', 'Valeur au cours', ...(possedeUneScierie ? ['Distance'] : [])],
      visibles.map((c) => [bouton(nomDeLaCoupe(c, toutes), 'ventes-voir', () => montrer(c)), ...ligneDeLaCoupe(c)]), 4));
  }

  function montrer(coupe: Coupe): void {
    page.replaceChildren(
      bouton('Retour aux coupes à vendre', 'bouton-retour', montrerLaListe),
      element('section', { class: 'assistant' },
        element('h2', { tabindex: '-1' }, `${nomDeLaCoupe(coupe, toutes)} : coupe à vendre`),
        lignes(detailDeLaCoupe(coupe)),
        table(['Essence', 'Bois à scier', 'Bois d’industrie'], boisDeLaCoupe(coupe), 1),
        ...dessinerLesDiametres(coupe.parDiametre),
        aide(commentElleSeVend(coupe)),
        faireUneOffre(coupe),
        bouton('Voir sur la carte', 'bouton-retour', () => voir(coupe.unite))));
    page.querySelector('h2')?.focus();
  }

  function faireUneOffre(coupe: Coupe): HTMLElement {
    if (lotsEnAttente.includes(coupe.lot)) return aide(EN_ATTENTE);
    if (coupe.empechement !== null) return aide(MESSAGES_DE_REFUS[coupe.empechement]);
    const reponse = reponseDuVendeur(coupe);
    const { negociation, prixDemandeCentimes, offreCentimes } = coupe;
    const montant = champDeMontant('Votre offre', offreCentimes ?? negociation?.contrePropositionCentimes ?? prixDemandeCentimes);
    const possibles = coupe.versMesScieries.filter((s) => s.empechement === null).map((s) => String(s.scierie));
    // D-0329 P5 : une seule scierie possible se prend sans question.
    const destination = scierieALAchat(possibles);
    const choix = element('select', {}, ...possibles.map((rang) => element('option', { value: rang }, nomDeLaScierie(Number(rang)))));
    const formulaire = bloc<CommandeDeCoupe>('Faire une offre', [
      ...(reponse === null ? [] : [element('p', { class: 'fiche-reponse' }, reponse)]),
      element('div', { class: 'consigne-reglages' }, montant.bloc,
        ...(destination !== null && 'aChoisir' in destination ? [element('label', { class: 'consigne-champ' }, element('span', {}, 'Pour ma scierie'), element('span', { class: 'consigne-saisie' }, choix))] : [])),
      aide(`Vous pouvez engager ${montantExact(marche.disponibleCentimes)}, une fois compté ce que vous devez déjà. ${CE_QUI_SE_PAIE_PLUS_TARD}`),
    ], 'Faire cette offre', async (offre) => {
      const refus = await offrir(offre);
      if (refus !== null) return refus;
      lotsEnAttente.push(coupe.lot);
      formulaire.replaceWith(aide(EN_ATTENTE));
      return null;
    }, () => {
      const lu = lireMontant(montant.saisie.value);
      return lu === null ? null : { type: 'offrir_pour_une_coupe', lot: coupe.lot, prix: lu, scierie: destination === null ? null : Number(choix.value) };
    });
    return formulaire;
  }

  function champListe(intitule: string, choix: [string, string][], retenir: (valeur: string) => void): HTMLElement {
    const select = element('select', {}, ...choix.map(([valeur, nom]) => element('option', { value: valeur }, nom)));
    select.addEventListener('change', () => {
      retenir(select.value);
      remplir();
    });
    return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, select));
  }

  function caseACocher(intitule: string, retenir: (cochee: boolean) => void): HTMLElement {
    const saisie = element('input', { type: 'checkbox' });
    saisie.addEventListener('change', () => {
      retenir(saisie.checked);
      remplir();
    });
    return element('label', { class: 'case-a-cocher' }, saisie, element('span', {}, intitule));
  }
}

// ---------------------------------------------------------------- mon bois coupé

function monBois(lots: MonBois[], vendre: AccesAuMarche['offrir']): HTMLElement[] {
  if (lots.length === 0) return [element('p', {}, AUCUN_BOIS_COUPE)];
  return [element('section', {}, aide(COMMENT_SE_VEND_MON_BOIS), tableDeMonBois(lots, 'bord_de_route', vendre))];
}

export function tableDeMonBois(lots: MonBois[], lieu: LieuDeVente, vendre: (commande: CommandeDeVente) => Promise<string | null>): HTMLElement {
  return table(['Bois', 'Volume', 'Aux scieries, au prix du jour', 'À l’industrie', 'Hors du bassin', ''], lots.map((lot) => [nomDeMonBois(lot), ...ligneDeMonBois(lot), boutonsDeVente(lot)]), 1);

  function boutonsDeVente(lot: MonBois): HTMLElement {
    const { essence, qualite, prixAuxScieriesCentimes } = lot;
    const cadre = element('div', { class: 'boutons-de-vente' });
    const message = element('p', { class: 'message', role: 'alert' });
    const demander = async (acheteurs: CommandeDeVente['acheteurs']) => {
      const refus = await vendre({ type: 'vendre_au_bord_de_la_route', essence, qualite, acheteurs, lieu });
      if (refus === null) cadre.replaceChildren(aide(EN_ATTENTE));
      else message.textContent = refus;
    };
    cadre.append(
      ...(prixAuxScieriesCentimes === null ? [] : [bouton('Vendre aux scieries', 'bouton', () => void demander('scieries')), bouton('Vendre à l’industrie', 'bouton-retour', () => void demander('industrie'))]),
      ...(seVendHorsDuBassin(lot) ? [bouton('Vendre hors du bassin', 'bouton-retour', () => void demander('hors_du_bassin'))] : []),
      message,
    );
    return cadre;
  }
}

// ---------------------------------------------------------------- les séances

function seances(marche: Marche, voir: (unite: number) => void): HTMLElement[] {
  const { derniereSeance: derniere } = marche;
  return [
    element('section', {}, element('h2', {}, 'Prochaines séances'), aide(phraseDesSeances(marche)), table(['Date', 'Vente', 'Au catalogue'], lignesDesSeances(marche), 3)),
    ...(derniere === null ? [] : [element('section', {}, element('h2', {}, `Résultats du ${dateEnClair(derniere.jour)}`), element('p', {}, phraseDuResultat(derniere)),
      table(['Coupe', 'Essence principale', 'Mon offre', 'Volume', 'Offres', 'Prix', 'Par m³'], derniere.lots.map((l) => [bouton(nomDeLaParcelle(l.unite), 'ventes-voir', () => voir(l.unite)), ...ligneDuResultat(l)]), 3))]),
  ];
}

// ---------------------------------------------------------------- la certification de l'entreprise

function certification({ certificat }: Marche, commander: AccesAuMarche['offrir']): HTMLElement {
  const titre = 'Certifier votre entreprise';
  const contenu = [aide(A_QUOI_SERT_LE_CERTIFICAT), lignes(lignesDuCertificat(certificat))];
  if (certificat.enAttente || certificat.arrete) return element('section', {}, element('h2', {}, titre), ...contenu, ...(certificat.enAttente ? [aide(EN_ATTENTE)] : []));
  const [type, intitule] = certificat.jusquAu === null ? ['certifier_l_entreprise', 'Certifier pour un an'] as const : ['arreter_le_certificat', 'Ne pas renouveler'] as const;
  const cadre = bloc<CommandeDeCertificat>(titre, contenu, intitule, async (commande) => {
    const refus = await commander(commande);
    if (refus === null) cadre.replaceChildren(aide(EN_ATTENTE));
    return refus;
  }, () => ({ type }));
  return cadre;
}
