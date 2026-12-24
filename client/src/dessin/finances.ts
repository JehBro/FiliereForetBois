// Dessin de V8 : trésorerie, patrimoine, emprunts et scores (D-0270).

import type { CommandeDePret } from '../../../noyau/src/partie-assemblee/emprunts';
import type { PretDemande } from '../../../noyau/src/partie-assemblee/proprietes';
import type { SimulationDePret } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { dateEnClair, nombreHa } from '../vues/bassin';
import { nomDeLaParcelle } from '../vues/evenements';
import { lireMontant } from '../vues/fiche-de-parcelle';
import { lignesDuPret, moisEnClair, nomDuPoste, phraseDuCarbone, phraseDuRetard, phraseDesCreances, phraseDesReserves, phraseDuPlafond, phraseDuPret, repereDeLaCourbe, type Finances } from '../vues/finances';
import { ecart, montantExact } from '../vues/montants';
import { niveauDAlerte } from './journal';
import { choixDeLaDuree } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { courbeDansLeTemps } from './graphiques';
import { onglets } from './onglets';

export interface AccesAuxFinances {
  lire(): Promise<Finances>;
  // Rend une phrase si la demande est impossible.
  simuler(montantCentimes: number, annees: number): Promise<SimulationDePret | string>;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  demander(commande: CommandeDePret): Promise<string | null>;
}

export interface LiensDesFinances {
  voirLaParcelle(unite: number): void;
  voirLesForetsAVendre(): void;
}

export function ouvrirLesFinances(acces: AccesAuxFinances, liens: LiensDesFinances, surLesEmprunts = false): Promise<void> {
  return ouvrirEcran('Finances et scores', 'Chargement de vos finances…', 'Vos finances n’ont pas pu être chargées.', acces.lire, (finances, fermer) => {
    const puis = <A extends unknown[]>(action: (...a: A) => void) => (...a: A) => {
      fermer();
      action(...a);
    };
    return onglets('Finances et scores', 'finances', [
      { nom: 'Trésorerie', contenu: () => tresorerie(finances, puis(liens.voirLaParcelle)) },
      { nom: 'Patrimoine', contenu: () => patrimoine(finances, puis(liens.voirLaParcelle), puis(liens.voirLesForetsAVendre)) },
      { nom: 'Emprunts', contenu: () => emprunts(finances, acces, puis(liens.voirLaParcelle)) },
      { nom: 'Scores', contenu: () => scores(finances) },
    ], { rang: surLesEmprunts ? RANG_DES_EMPRUNTS : 0 });
  });
}

const RANG_DES_EMPRUNTS = 2;

const grandNombre = (intitule: string, valeur: string, precision: string | null) =>
  element('p', { class: 'finances-grand' }, element('span', {}, intitule), element('strong', {}, valeur), ...(precision === null ? [] : [element('span', {}, precision)]));

function courbe(titre: string, finances: Finances, valeur: (point: Finances['courbe'][number]) => number): HTMLElement {
  return courbeDansLeTemps(titre, 'premier jour de chaque mois', finances.courbe.map((point, rang) => ({
    repere: repereDeLaCourbe(point.jour, rang === finances.courbe.length - 1),
    valeur: valeur(point),
    texte: montantExact(valeur(point)),
  })));
}

function table(entetes: string[], lignes: (string | HTMLElement)[][], chiffresDes: number): HTMLElement {
  const classe = (rang: number): Record<string, string> => (rang >= chiffresDes ? { class: 'chiffre' } : {});
  return element('table', { class: 'ventes' },
    element('thead', {}, element('tr', {}, ...entetes.map((t, rang) => element('th', { scope: 'col', ...classe(rang) }, t)))),
    element('tbody', {}, ...lignes.map((l) => element('tr', {}, ...l.map((c, rang) => element('td', classe(rang), c))))));
}

function lienVersLaParcelle(unite: number, voir: (unite: number) => void): HTMLElement {
  const bouton = element('button', { class: 'ventes-voir', type: 'button' }, nomDeLaParcelle(unite));
  bouton.addEventListener('click', () => voir(unite));
  return bouton;
}

function tresorerie(finances: Finances, voir: (unite: number) => void): HTMLElement[] {
  const mois = finances.mois.map(moisEnClair).map(({ titre, lignes, solde }) =>
    element('section', {}, element('h2', {}, titre), table(['Poste', 'Entrées', 'Sorties'], [...lignes.map((l) => [l.nom, l.entree, l.sortie]), [element('strong', {}, 'Solde du mois'), '', element('strong', {}, solde)]], 1)));
  const { aVenir } = finances;
  const lignesAVenir = aVenir.map((a) => [dateEnClair(a.jour), nomDuPoste(a.poste), a.unite === null ? '' : lienVersLaParcelle(a.unite, voir), ecart(a.montantCentimes)]);
  return [
    grandNombre('En caisse', montantExact(finances.tresorerieCentimes), phraseDesReserves(finances)),
    courbe('Trésorerie sur douze mois', finances, (point) => point.tresorerieCentimes),
    ...(mois.length === 0 ? [element('p', {}, 'Aucune entrée ni sortie d’argent ces deux derniers mois.')] : [element('div', { class: 'finances-mois' }, ...mois)]),
    element('section', {},
      element('h2', {}, 'À venir sur 60 jours'),
      ...(aVenir.length === 0 ? [element('p', {}, 'Aucun paiement prévu.')] : [table(['Date', 'Poste', 'Parcelle', 'Montant'], lignesAVenir, 3)]),
      element('p', { class: 'aide' }, phraseDesCreances(finances))),
  ];
}

function patrimoine({ patrimoine: biens }: Finances, voir: (unite: number) => void, acheter: () => void): HTMLElement[] {
  const versLesForets = element('button', { class: 'bouton', type: 'button' }, 'Acheter une forêt');
  versLesForets.addEventListener('click', acheter);
  if (biens.length === 0) return [element('p', {}, 'Vous ne possédez encore ni forêt ni usine.'), versLesForets];
  const lignes = biens.map((f) => [
    lienVersLaParcelle(f.unite, voir), nombreHa(f.surfaceHa), dateEnClair(f.acheteeLe), montantExact(f.prixDAchatCentimes), montantExact(f.valeurComptableCentimes), f.saisie ? `${montantExact(f.valeurDeMarcheCentimes)}, saisie` : montantExact(f.valeurDeMarcheCentimes),
  ]);
  return [
    table(['Forêt', 'Surface', 'Achetée le', 'Prix d’achat', 'Valeur comptable', 'Valeur de marché'], lignes, 3),
    element('p', { class: 'aide' }, 'La valeur de marché suit le prix moyen à l’hectare des forêts comparables vendues ces dernières années : même type, même classe d’âge, même difficulté d’exploitation. Sans vente comparable, c’est votre propre estimation. Seule une expertise mesure le bois de votre parcelle.'),
    versLesForets,
  ];
}

function emprunts(finances: Finances, { simuler, demander }: AccesAuxFinances, voir: (unite: number) => void): HTMLElement[] {
  const { prets, impayeCentimes } = finances.emprunts;
  return [
    ...(impayeCentimes === 0 ? [] : [retard(finances, demander, voir)]),
    ...(prets.length === 0 ? [element('p', {}, 'Vous n’avez aucun emprunt en cours.')] : [table(['Signé le', 'Montant', 'Taux et durée', 'Reste à rembourser', 'Prochaine échéance'], prets.map(lignesDuPret), 1)]),
    element('p', {}, phraseDuPlafond(finances)),
    ...(impayeCentimes === 0 ? [element('h2', {}, 'Demander un prêt'), ...demandeDePret(finances, simuler, demander)] : []),
  ];
}

// Le joueur choisit la forêt qu'il cède en premier, tant que la banque n'a pas saisi (D-0064).
function retard({ emprunts: { impayeCentimes, saisieLe, choix }, patrimoine: biens }: Finances, demander: AccesAuxFinances['demander'], voir: (unite: number) => void): HTMLElement {
  const libres = biens.filter((f) => !f.saisie);
  const lignes = libres.map((f) => {
    const ceder = element('button', { class: 'bouton-retour', type: 'button' }, choix.includes(f.unite) ? 'Choisie' : 'Céder celle-ci d’abord');
    ceder.disabled = choix.includes(f.unite);
    ceder.addEventListener('click', () => {
      ceder.disabled = true;
      void demander({ type: 'choisir_la_saisie', unite: f.unite }).then((refus) => (ceder.textContent = refus ?? 'Demande envoyée'));
    });
    return [lienVersLaParcelle(f.unite, voir), montantExact(f.valeurDeMarcheCentimes), ceder];
  });
  return element('section', { class: 'finances-alerte' },
    niveauDAlerte('urgent'),
    element('p', {}, phraseDuRetard({ impayeCentimes, saisieLe })),
    ...(saisieLe === null || libres.length === 0 ? [] : [table(['Forêt', 'Valeur de marché', 'Votre choix'], lignes, 3)]));
}

// D-0270 point 4 : la mensualité se lit avant de signer.
function demandeDePret({ emprunts: { dureeAnnees: [min, max] } }: Finances, simuler: AccesAuxFinances['simuler'], demander: AccesAuxFinances['demander']): HTMLElement[] {
  const montant = element('input', { type: 'text', inputmode: 'decimal', size: '9', required: '' });
  const duree = choixDeLaDuree(min, max);
  const reponse = element('p', { class: 'finances-pret', role: 'status' });
  const signer = element('button', { class: 'bouton', type: 'button' }, 'Signer ce prêt');
  signer.hidden = true;
  let simule: PretDemande | null = null;
  const champ = (intitule: string, ...saisie: (Node | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));
  const formulaire = element('form', { class: 'consigne-reglages' }, champ('Montant du prêt', montant, '€'), champ('Durée', duree), element('button', { class: 'bouton', type: 'submit' }, 'Calculer la mensualité'));
  // Un montant changé après le calcul ne se signe pas sans nouveau calcul.
  formulaire.addEventListener('input', () => (signer.hidden = true));
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const centimes = lireMontant(montant.value);
    if (centimes === null) {
      reponse.textContent = 'Écrivez un montant en euros, par exemple 50 000.';
      return;
    }
    const demande = { montant: centimes, dureeAnnees: Number(duree.value) };
    void simuler(demande.montant, demande.dureeAnnees).then((pret) => {
      reponse.textContent = typeof pret === 'string' ? pret : phraseDuPret(pret);
      simule = typeof pret === 'string' ? null : demande;
      signer.hidden = simule === null;
    });
  });
  signer.addEventListener('click', () => {
    if (simule === null) return;
    signer.hidden = true;
    void demander({ type: 'signer_un_pret', ...simule }).then((refus) => (reponse.textContent = refus ?? 'Demande envoyée. L’argent arrive au prochain jour de jeu, dans quelques minutes.'));
  });
  return [formulaire, reponse, signer, element('p', { class: 'aide' }, 'Une échéance par mois de jeu, à taux fixe. Si votre caisse ne peut pas la payer, la banque peut saisir une de vos forêts.')];
}

function scores(finances: Finances): HTMLElement[] {
  const forets = finances.patrimoine.reduce((s, f) => s + f.valeurDeMarcheCentimes, 0);
  const { prets, impayeCentimes } = finances.emprunts;
  const dette = prets.reduce((s, x) => s + x.restantDuCentimes, impayeCentimes);
  const detail = [`${montantExact(finances.tresorerieCentimes)} en caisse`, `${montantExact(forets)} de forêts`];
  if (finances.creancesCentimes > 0) detail.push(`${montantExact(finances.creancesCentimes)} de ventes à encaisser`);
  if (dette > 0) detail.push(`moins ${montantExact(dette)} de dettes`);
  return [
    grandNombre('Valeur nette', montantExact(finances.valeurNetteCentimes), detail.join(', ')),
    courbe('Valeur nette sur douze mois', finances, (point) => point.valeurNetteCentimes),
    element('p', { class: 'aide' }, 'Vos forêts comptent au prix moyen des forêts comparables vendues ces dernières années. Une vente de bois compte dès qu’elle est signée, une dette aussi.'),
    grandNombre('Carbone gardé dans vos arbres', phraseDuCarbone(finances), 'une tonne de CO₂ par mètre cube de bois sur pied'),
    element('p', { class: 'aide' }, 'Ce score ne s’ajoute pas à la valeur nette. Sans expertise, il repose sur ce que vous avez jugé à l’œil en achetant.'),
  ];
}
