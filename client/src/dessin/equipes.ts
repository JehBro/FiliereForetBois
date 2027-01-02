// Dessin de V18 (D-0272) : mes équipes, l'assistant pour en monter une, mes chantiers.

import type { CommandeDEquipe, MontageDEquipe } from '../../../noyau/src/partie-assemblee/equipes-du-joueur';
import type { CommandeDeChantier } from '../../../noyau/src/partie-assemblee/chantiers';
import type { OrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import {
  AUCUN_CHANTIER, chargesDuModele, commencerAvant, COMMENT_CA_MARCHE, coutAPleinTravail, coutDuModele, descriptionDeLaChaine, etatDeLEquipe, POURQUOI_TOUT_EST_ARRETE, lignesDeLaRevente, lignesDeLEquipe, lignesDuMateriel, MACHINES_NEUVES, machinesDuModele, nomDeLaChaine, nomDeLEquipe,
  offreDAvance, ouEnEst, phraseDuPret, phraseDuRecrutement, quiFait, REVENDRE_AU_TRAVAIL, semainesDesEquipes, SI_RIEN_NE_S_ARRETE, type Chantier, type Equipe, type Equipes,
} from '../vues/equipes';
import { nomDeLaParcelle } from '../vues/evenements';
import { lireMontant } from '../vues/fiche-de-parcelle';
import { volume } from '../vues/scieries';
import { dessinerLesDiametres } from './bois-par-diametre';
import { aide, bloc, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { table } from './finances';
import { onglets } from './onglets';
import { planDesChantiers } from './plans-du-joueur';

export interface AccesAuxEquipes {
  lire(): Promise<Equipes>;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  commander(commande: CommandeDEquipe | CommandeDeChantier | OrdreDePlan): Promise<string | null>;
}

export function ouvrirLesEquipes(acces: AccesAuxEquipes, voirLaParcelle: (unite: number) => void): Promise<void> {
  return ouvrirEcran('Exploitation', 'Chargement de vos équipes…', 'Vos équipes n’ont pas pu être chargées.', acces.lire, (lues, fermer) => {
    const voir = (unite: number) => {
      const bouton = element('button', { class: 'ventes-voir', type: 'button' }, nomDeLaParcelle(unite));
      bouton.addEventListener('click', () => {
        fermer();
        voirLaParcelle(unite);
      });
      return bouton;
    };
    return onglets('Exploitation', 'equipes', [
      { nom: 'Mes équipes', contenu: () => mesEquipes(lues, acces.commander, voir) },
      { nom: 'Monter une équipe', contenu: () => [assistant(lues, acces.commander)] },
      { nom: 'Mes chantiers', contenu: () => mesChantiers(lues, acces.commander, voir) },
    ], { rang: lues.equipes.length === 0 ? 1 : 0 });
  });
}

// D-0326 P5 : machines vendues et salariés licenciés, en une décision.
function revente(equipe: Equipe, { demandeEnAttente }: Equipes, commander: AccesAuxEquipes['commander']): HTMLElement {
  const page = element('details', { class: 'revente' }, element('summary', {}, 'Revendre cette équipe'));
  if (demandeEnAttente) page.append(aide(EN_ATTENTE));
  else if (equipe.unite !== null) page.append(aide(REVENDRE_AU_TRAVAIL));
  else page.append(bloc<CommandeDEquipe>(null, [lignes(lignesDeLaRevente(equipe))], 'Vendre les machines et licencier', async (commande) => {
    const refus = await commander(commande);
    if (refus === null) page.replaceChildren(aide(EN_ATTENTE));
    return refus;
  }, () => ({ type: 'revendre_une_equipe', equipe: equipe.id })));
  return page;
}

function mesEquipes(lues: Equipes, commander: AccesAuxEquipes['commander'], voir: (unite: number) => HTMLElement): HTMLElement[] {
  if (lues.equipes.length === 0) return [element('p', {}, 'Vous n’avez pas encore d’équipe. Les entreprises du bassin font vos chantiers.')];
  const carte = (equipe: Equipe) => element('article', { class: 'equipe' },
    element('header', {}, element('h2', {}, nomDeLEquipe(equipe.id)), element('span', {}, nomDeLaChaine(equipe.chaine)), element('strong', { class: `equipe-etat equipe-${equipe.etat}` }, etatDeLEquipe(equipe))),
    ...(equipe.unite === null ? [] : [element('p', {}, 'Chantier en cours : ', voir(equipe.unite))]),
    ...(equipe.etat === 'incomplete' ? [element('p', { class: 'message' }, phraseDuRecrutement(lues, equipe.salariesVoulus - equipe.salaries))] : []),
    lignes(lignesDeLEquipe(equipe)),
    table(['Matériel', 'Acheté le', 'Prix', 'Valeur comptable'], lignesDuMateriel(equipe), 2),
    revente(equipe, lues, commander));
  return [element('div', { class: 'equipes' }, ...lues.equipes.map(carte))];
}

// ---------------------------------------------------------------- l'assistant

const ETAPES = ['Méthode de travail', 'Machines', 'Salariés'];

function assistant({ modeles, demandeEnAttente, dureeDuPretAnnees: [min, max], ...lues }: Equipes, commander: AccesAuxEquipes['commander']): HTMLElement {
  const page = element('div', { class: 'assistant' });
  if (demandeEnAttente) {
    page.append(aide(EN_ATTENTE));
    return page;
  }
  let modele = modeles[0];
  let pret: MontageDEquipe['pret'] = null;
  montrer(0);
  return page;

  function montrer(etape: number): void {
    const [precedent, suivant] = [bouton('Étape précédente', 'bouton-retour', () => montrer(etape - 1)), bouton('Étape suivante', 'bouton', () => montrer(etape + 1))];
    page.replaceChildren(
      element('p', { class: 'assistant-etape' }, `Étape ${etape + 1} sur 3`),
      element('h2', { tabindex: '-1' }, ETAPES[etape]),
      ...[methodes, machines, salaries][etape](suivant),
      ...(etape === 0 ? [] : [precedent]));
    if (page.isConnected) page.querySelector('h2')!.focus();
  }

  function bouton(texte: string, classe: string, action: () => void): HTMLElement {
    const b = element('button', { class: classe, type: 'button' }, texte);
    b.addEventListener('click', action);
    return b;
  }

  function methodes(suivant: HTMLElement): HTMLElement[] {
    const choix = modeles.map((m) => {
      const saisie = element('input', { type: 'radio', name: 'chaine', value: m.chaine, ...(m === modele ? { checked: '' } : {}) });
      saisie.addEventListener('change', () => {
        modele = m;
        pret = null;
      });
      return element('label', { class: 'assistant-choix' }, saisie, element('strong', {}, nomDeLaChaine(m.chaine)), element('span', {}, descriptionDeLaChaine(m.chaine)),
        element('span', { class: 'assistant-chiffres' }, `${volume(m.capaciteM3ParMois)} par mois au plus, ${coutDuModele(m)[2][1]} à payer`));
    });
    return [element('fieldset', { class: 'assistant-methodes' }, element('legend', {}, 'Comment votre équipe travaillera-t-elle ?'), ...choix), suivant];
  }

  function machines(suivant: HTMLElement): HTMLElement[] {
    const contenu = [table(['Matériel', 'Prix à l’unité', 'Total'], machinesDuModele(modele), 1), aide(MACHINES_NEUVES), lignes(coutDuModele(modele)), aide(phraseDuPret(modele))];
    if (modele.pretMaximumCentimes === 0) return [...contenu, suivant];
    const montant = champDeMontant('Prêt de la banque', pret?.montant ?? modele.pretMaximumCentimes);
    const duree = choixDeLaDuree(min, max);
    duree.value = String(pret?.dureeAnnees ?? max);
    const erreur = element('p', { class: 'message', role: 'alert' });
    const suite = bouton('Étape suivante', 'bouton', () => {
      const vide = montant.saisie.value.trim() === '';
      const emprunte = vide ? null : lireMontant(montant.saisie.value);
      if (!vide && emprunte === null) {
        erreur.textContent = 'Écrivez un montant en euros, ou laissez vide pour ne pas emprunter.';
        return;
      }
      pret = emprunte === null ? null : { montant: emprunte, dureeAnnees: Number(duree.value) };
      montrer(2);
    });
    return [...contenu, element('div', { class: 'consigne-reglages' }, montant.bloc, element('label', { class: 'consigne-champ' }, element('span', {}, 'Durée du prêt'), element('span', { class: 'consigne-saisie' }, duree))), erreur, suite];
  }

  function salaries(): HTMLElement[] {
    const { chaine } = modele;
    return [
      element('p', {}, phraseDuRecrutement(lues, modele.salaries)),
      lignes(chargesDuModele(modele)),
      aide(coutAPleinTravail(modele)),
      lignes(coutDuModele(modele).slice(2)),
      bloc<CommandeDEquipe>(null, [], 'Acheter les machines et ouvrir les postes', async (commande) => {
        const refus = await commander(commande);
        if (refus === null) page.replaceChildren(aide(EN_ATTENTE));
        return refus;
      }, () => ({ type: 'monter_une_equipe', chaine, pret })),
    ];
  }
}

// ---------------------------------------------------------------- les chantiers

function mesChantiers(lues: Equipes, commander: AccesAuxEquipes['commander'], voir: (unite: number) => HTMLElement): HTMLElement[] {
  const { chantiers, arret, demandeEnAttente } = lues;
  if (chantiers.length === 0) return [element('p', {}, AUCUN_CHANTIER)];
  const reponse = element('p', { class: 'message', role: 'status' });
  const demander = (texte: string, commande: CommandeDeChantier) => {
    const b = element('button', { class: 'bouton-retour', type: 'button' }, texte);
    b.addEventListener('click', () => {
      b.disabled = true;
      void commander(commande).then((refus) => {
        reponse.textContent = refus ?? EN_ATTENTE;
        b.disabled = refus === null;
      });
    });
    return b;
  };
  const choix = ({ id, aMesEquipes, peutChangerDeMains, peutEtreDecale, avance }: Chantier) => element('div', { class: 'boutons-de-vente' }, ...(demandeEnAttente ? [] : [
    ...(peutChangerDeMains ? [demander(aMesEquipes ? 'Confier à une entreprise' : 'Prendre avec mes équipes', { type: 'confier_un_chantier', chantier: id, aMesEquipes: !aMesEquipes })] : []),
    ...(peutEtreDecale ? [demander('Décaler d’un mois', { type: 'decaler_un_chantier', chantier: id })] : []),
    ...(avance === null ? [] : [demander(offreDAvance(avance), { type: 'avancer_un_chantier', chantier: id })]),
  ]));
  const semaines = semainesDesEquipes(lues);
  return [
    ...(arret === null ? [] : [element('p', { class: 'message' }, POURQUOI_TOUT_EST_ARRETE[arret])]),
    table(['Parcelle', 'Reste à couper', 'Qui', 'Où en est-on', 'À commencer avant le', ''], chantiers.map((c) => [voir(c.unite), volume(c.volumeM3), quiFait(c), ouEnEst(c), commencerAvant(c), choix(c)]), 6),
    reponse,
    ...chantiers.filter((c) => c.parDiametre !== null).map((c) => element('details', {}, element('summary', {}, `${nomDeLaParcelle(c.unite)} : le bois à couper par diamètre`), ...dessinerLesDiametres(c.parDiametre))),
    aide(COMMENT_CA_MARCHE),
    ...(arret !== null || semaines.lignes.length === 0 ? [] : [element('section', {}, element('h2', {}, 'Vos équipes, semaine par semaine'), table(semaines.entetes, semaines.lignes, semaines.entetes.length), aide(SI_RIEN_NE_S_ARRETE))]),
    ...planDesChantiers(lues, commander),
  ];
}
