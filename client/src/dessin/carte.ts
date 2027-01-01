// Dessin de V1 : la carte du bassin en plein écran, et autour d'elle le bandeau, les calques,
// mes actifs et ce qui est sélectionné (D-0195, D-0253, D-0264).

import croix from 'lucide-static/icons/x.svg';
import iconeScierie from 'lucide-static/icons/factory.svg';
import moins from 'lucide-static/icons/minus.svg';
import iconeConsignes from 'lucide-static/icons/sliders-horizontal.svg';
import iconeMarche from 'lucide-static/icons/chart-line.svg';
import iconeDepot from 'lucide-static/icons/warehouse.svg';
import iconeFlotte from 'lucide-static/icons/truck.svg';
import iconeEquipes from 'lucide-static/icons/hard-hat.svg';
import iconeFinances from 'lucide-static/icons/wallet.svg';
import iconeScenario from 'lucide-static/icons/wind.svg';
import iconeCompte from 'lucide-static/icons/circle-user-round.svg';
import iconeEncyclopedie from 'lucide-static/icons/book-open.svg';
import iconeJournal from 'lucide-static/icons/scroll-text.svg';
import plus from 'lucide-static/icons/plus.svg';
import fleche from 'lucide-static/icons/navigation.svg';
import toutVoir from 'lucide-static/icons/maximize.svg';
import { foretsDOrigine, type Cadastre, type Redessin } from '../../../noyau/src/bassin/redessins';
import { CALQUES_DE_COULEUR, nombreHa, type Bassin, type CalqueDeCouleur } from '../vues/bassin';
import { longueurDeLEchelle } from '../vues/carte';
import { type VueDeParcelle } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import type { MarcheDesForets } from '../vues/forets-a-vendre';
import { planDeDecoupe, type PlanDeDecoupe } from '../vues/redessin';
import { phraseDuRetard } from '../vues/finances';
import type { Journal } from '../vues/journal';
import type { Retour } from '../vues/retour';
import type { Commander } from './actions-de-parcelle';
import { dessin, element } from './elements';
import { regrouperLaSelection } from './redessin';
import { ficheDeParcelle, ficheDeSelection } from './panneau-parcelle';
import { ouvrirAvantDePartir, type AccesAuDepart } from './avant-de-partir';
import iconeBoutique from 'lucide-static/icons/shopping-bag.svg';
import { ouvrirLaBoutique, type AccesALaBoutique } from './boutique';
import type { AccesAuxCartes } from './cartes';
import { ouvrirLeCompte, type AccesAuCompte } from './compte';
import { ouvrirLesConsignes, type AccesAuxConsignes } from './consignes';
import { ouvrirLEncyclopedie } from './encyclopedie';
import type { Encyclopedie } from '../vues/encyclopedie';
import { ouvrirLeDepot, type AccesAuDepot } from './depot';
import { emplacementLePlusProche, OU_POSER_LE_DEPOT } from '../vues/depot';
import { ouvrirLaFlotte, type AccesALaFlotte } from './flotte';
import { ouvrirLesEquipes, type AccesAuxEquipes } from './equipes';
import { ouvrirLesFinances, type AccesAuxFinances } from './finances';
import { ouvrirLesForetsAVendre } from './forets-a-vendre';
import { niveauDAlerte, ouvrirLeJournal } from './journal';
import { montrerSiNouvelle, ouvrirLaFicheDuScenario } from './scenario';
import type { Scenario } from '../vues/scenario';
import { encartDesObjectifs, type SuiviDesObjectifs } from './objectifs';
import { ouvrirLeRetour } from './retour';
import { ouvrirLeMarche, type AccesAuMarche } from './marche';
import { ouvrirLesScieries, type AccesAuxScieries } from './scieries';
import { nomDeLaScierie } from '../vues/evenements';
import { phraseDuTemps, type VitessesDuTemps } from '../vues/temps';
import { choixDeLaVitesse } from './temps';
import { revoirLesTutoriels, tutorielDe } from './tutoriel';
import { SceneDeLaCarte } from './scene-carte';

const CLIC_JUSQU_A_PX = 4; // au-delà, le geste est un glissement
const PAS_DU_ZOOM = 1.5;
const PAS_DU_CLAVIER_PX = 120;
const DECALAGE_POUR_LE_PANNEAU_PX = 130;
const LARGEUR_VUE_SUR_UN_ACTIF_M = 2000;
const ECHELLE_MAX_PX = 110;
// Le bassin n'atteint pas les coins de sa fenêtre : la mini-carte la montre recadrée.
const CADRAGE_DE_LA_MINI_CARTE = 0.76;
const MINI_CARTE = { largeurPx: 208, pasCellules: 4 };
const PARCELLES_DETAILLEES_MAX = 200; // au-delà, seules les surfaces s'additionnent
const ETIQUETTE_PX = { largeur: 110, hauteur: 34 }; // en dessous, deux étiquettes se recouvrent

type Lieu = { x: number; y: number };
interface Pixel {
  px: number;
  py: number;
}

// Ce qui change d'un jour de jeu à l'autre autour de la carte.
export interface Situation {
  date: string;
  tresorerieCentimes: number;
  disponibleCentimes: number;
  valeurNetteCentimes: number;
  miennes: number[];
  redessins: Redessin[];
  gerees: number[];
  objectifsAtteints: string[];
  // Un monde d'essai d'administrateur (D-0139).
  essai: boolean;
  // Rangs des scieries du joueur, et de celles dont le parc est plein.
  scieries: number[];
  parcsSatures: number[];
  retardDePret: Parameters<typeof phraseDuRetard>[0] | null;
  // null dans une partie ordinaire (U-0088).
  scenario: Scenario | null;
}

export interface AccesAuxForets {
  parcelles(unites: number[]): Promise<VueDeParcelle[]>;
  marche(): Promise<MarcheDesForets>;
  // Les parcelles cadastrales des forêts du premier jour qu'on lui nomme.
  cadastre(forets: number[]): Promise<Cadastre>;
  commander: Commander;
}

export interface AccesAuTemps {
  vitesses: VitessesDuTemps;
  // Rend null si c'est réglé, sinon la phrase à montrer.
  regler(vitesse: number): Promise<string | null>;
}

export interface AccesAuRetour {
  journal(): Promise<Journal>;
  // Le joueur a lu le résumé de son absence.
  resumeLu(): void;
}

export interface CarteOuverte {
  // Quand la partie avance.
  actualiser(situation: Situation): Promise<void>;
  // V10 : à chaque tranche du rattrapage, puis pour le résumé.
  montrerLeRetour(retour: Retour, termine: boolean): void;
  // Sa fiche du moment, si le joueur ne l'a pas encore lue.
  montrerLeScenario(): void;
}

export function afficherCarte(
  page: HTMLElement,
  bassin: Bassin,
  region: string,
  situation: Situation,
  objectifs: SuiviDesObjectifs,
  consignes: AccesAuxConsignes,
  forets: AccesAuxForets,
  finances: AccesAuxFinances,
  retour: AccesAuRetour,
  scieries: AccesAuxScieries,
  equipes: AccesAuxEquipes,
  flotte: AccesALaFlotte,
  depot: AccesAuDepot,
  marche: AccesAuMarche,
  temps: AccesAuTemps,
  depart: AccesAuDepart,
  compte: AccesAuCompte,
  encyclopedie: Encyclopedie,
  cartes: AccesAuxCartes,
  boutique: AccesALaBoutique,
): CarteOuverte {
  let selection = new Set<number>();
  // Le joueur cherche où construire son dépôt : la carte ne sert plus qu'à cela.
  let placement: { emplacements: Lieu[]; choisi: (site: number | null) => void; survole: number | null } | null = null;
  let scieriesSaturees: number[] = [];
  let { scenario } = situation;
  let calqueChoisi = CALQUES_DE_COULEUR[0].id;
  const ongletOuvert = { rang: 0 };

  const toile = element('canvas', {
    class: 'carte-toile',
    tabindex: '0',
    role: 'application',
    'aria-label': 'Carte du bassin. Flèches pour se déplacer, plus et moins pour zoomer.',
  });
  const etiquettes = element('div', { class: 'carte-etiquettes' });
  const bulle = element('div', { class: 'carte-bulle', role: 'status', hidden: '' });
  const cadre = element('div', { class: 'carte-cadre', hidden: '' });
  const panneau = element('aside', { class: 'carte-panneau', 'aria-label': 'Sélection', hidden: '' });

  const nord = element('p', { class: 'carte-nord' }, dessin(fleche, 'icone'), 'Nord');
  const echelle = element('p', { class: 'carte-echelle' });
  const courbes = element('p', {});
  const miniCarte = element('canvas', { class: 'carte-mini', title: 'Cliquer pour aller à cet endroit', 'aria-hidden': 'true' });
  let fondDeLaMiniCarte: HTMLCanvasElement | null = null;

  const date = element('p', {});
  const argent = element('button', { class: 'carte-argent', type: 'button', title: 'Ouvrir mes finances' });
  argent.addEventListener('click', () => versLesFinances());
  const alerte = element('button', { class: 'carte-alerte', type: 'button', hidden: '' });
  alerte.addEventListener('click', () => versLesFinances(true));
  let redessinerLeRetour: ReturnType<typeof ouvrirLeRetour> | null = null;
  const mesActifs = element('div', {});
  const legende = element('ul', { class: 'carte-legende' });
  const { encart, rouvrir, atteindre, rejouerLeTutoriel } = encartDesObjectifs(objectifs);
  const consigneDePlacement = element('div', { class: 'carte-placement', hidden: '' });
  const colonne = element('div', { class: 'carte-colonne' }, bandeau(), reglages(), encart);
  page.replaceChildren(
    element('main', { class: 'carte-ecran' }, toile, etiquettes, cadre, bulle, colonne, barreDAcces(rouvrir), panneau, orientation(), boutonsDeZoom(), consigneDePlacement),
  );

  const repereDuProjet = element('div', { class: 'carte-repere carte-projet', hidden: '' }, dessin(iconeDepot, 'icone'), element('span', {}, 'Mon dépôt ici'));
  etiquettes.append(repereDuProjet);

  const reperes = bassin.scieries().map((s, rang) => {
    const nom = element('span', {}, s.nom);
    const bouton = element('button', { class: 'carte-repere', type: 'button' }, dessin(iconeScierie, 'icone'), nom);
    // Un repère qui en regroupe plusieurs rapproche d'abord la carte.
    bouton.addEventListener('click', () => (nom.textContent === s.nom ? versLesScieries(rang) : allerALaScierie(rang)));
    etiquettes.append(bouton);
    return { bouton, nom, scierie: s };
  });

  const scene = new SceneDeLaCarte(toile, bassin, () => {
    placerLesReperes();
    mettreAJourLOrientation();
  });
  montrerLaSituation(situation);
  colorier(calqueChoisi);
  void chargerLeMarcheDesForets();
  voirToutLeBassin();
  brancherLaSouris();
  brancherLeClavier();
  new ResizeObserver(() => scene.redimensionner()).observe(toile);
  expliquerLaCarte();
  return { actualiser, montrerLeRetour, montrerLeScenario };

  function expliquerLaCarte(): void {
    page.querySelector('.carte-ecran > .tutoriel')?.remove();
    const tutoriel = tutorielDe('Carte');
    if (tutoriel !== null) page.querySelector('.carte-ecran')!.append(tutoriel);
  }

  async function actualiser(suivante: Situation): Promise<void> {
    const { miennes } = bassin;
    const redessinee = await bassin.suivreLesRedessins(suivante.redessins, forets.cadastre);
    montrerLaSituation(suivante);
    scenario = suivante.scenario;
    if (redessinee || suivante.miennes.length !== miennes.size) scene.montrerMesParcelles();
    if (redessinee) montrerLeRedessin();
    void chargerLeMarcheDesForets();
    // Le joueur est peut-être en train d'écrire une offre : sa fiche ne bouge pas sous ses doigts.
    if (selection.size === 1 && !panneau.contains(document.activeElement)) lireLeDetail();
  }

  // Une forêt choisie peut avoir changé de limites, ou avoir rejoint sa voisine.
  function montrerLeRedessin(): void {
    scene.redessinerLesForets();
    preparerLaMiniCarte(calqueChoisi);
    const suivies = new Set([...selection].map((unite) => bassin.rangActuel(unite)));
    if (suivies.size === selection.size && [...suivies].every((unite) => selection.has(unite))) scene.montrerLaSelection(selection);
    else choisir(suivies);
  }

  // Une fiche neuve s'ouvre d'elle-même, mais jamais par-dessus un autre écran.
  function montrerLeScenario(): void {
    if (scenario !== null && document.querySelector('dialog[open]') === null) montrerSiNouvelle(scenario);
  }

  // Tant que le joueur n'a pas refermé son résumé, c'est le même qui se met à jour.
  function montrerLeRetour(suivant: Retour, termine: boolean): void {
    redessinerLeRetour ??= ouvrirLeRetour({ lu: finDuRetour, reprendre: reprendreA, ouvrirLeJournal: () => versLeJournal(true) });
    redessinerLeRetour(suivant, termine);
  }

  function finDuRetour(): void {
    redessinerLeRetour = null;
    retour.resumeLu();
    // Après le choix du joueur : s'il ouvre son journal, la fiche attend.
    queueMicrotask(montrerLeScenario);
  }

  // D-0253 P4 : l'alerte la plus urgente, sinon mes actifs.
  function reprendreA(unite: number | null): void {
    const [premiere] = bassin.miennes;
    if (unite !== null) allerA(unite);
    else if (premiere !== undefined) scene.centrer(bassin.milieuDe(premiere), LARGEUR_VUE_SUR_UN_ACTIF_M);
  }

  function versLeJournal(depuisLAbsence = false): void {
    void ouvrirLeJournal(retour.journal, allerA, depuisLAbsence);
  }

  function versLesFinances(surLesEmprunts = false): void {
    void ouvrirLesFinances(finances, { voirLaParcelle: allerA, voirLesForetsAVendre }, surLesEmprunts);
  }

  function versLesScieries(rang: number | null = null): void {
    void ouvrirLesScieries(scieries, { voirSurLaCarte: allerALaScierie, voirLesConsignes: () => void ouvrirLesConsignes(consignes) }, rang);
  }

  function allerALaScierie(rang: number): void {
    scene.centrer(reperes[rang].scierie, LARGEUR_VUE_SUR_UN_ACTIF_M);
  }

  function voirLesForetsAVendre(): void {
    void ouvrirLesForetsAVendre(async () => (await chargerLeMarcheDesForets()).forets, bassin, allerA);
  }

  function montrerLaSituation({ date: jour, tresorerieCentimes, disponibleCentimes, valeurNetteCentimes, miennes, gerees, scieries: mesScieries, parcsSatures, objectifsAtteints, retardDePret }: Situation): void {
    bassin.miennes = new Set(miennes);
    bassin.gerees = new Set(gerees);
    date.textContent = jour;
    const reserve = tresorerieCentimes - disponibleCentimes;
    const montant = (centimes: number, precision: string) => element('span', { class: 'carte-montant' }, element('strong', {}, montantExact(centimes)), ` ${precision}`);
    argent.replaceChildren(montant(tresorerieCentimes, reserve > 0 ? `en caisse, dont ${montantExact(reserve)} réservés` : 'en caisse'), montant(valeurNetteCentimes, 'de valeur nette'));
    // D-0253 P3 : l'urgent s'affiche au bandeau.
    alerte.hidden = retardDePret === null;
    if (retardDePret !== null) alerte.replaceChildren(niveauDAlerte('urgent'), element('span', {}, phraseDuRetard(retardDePret)));
    mesActifs.replaceChildren(listeDeMesActifs(mesScieries));
    // D-0254 P3 bis : l'état d'un objet qui demande une action se voit sur la carte.
    scieriesSaturees = parcsSatures;
    reperes.forEach(({ bouton }, rang) => bouton.classList.toggle('a-decider', scieriesSaturees.includes(rang)));
    placerLesReperes();
    atteindre(objectifsAtteints);
  }

  // Le calque et l'info-bulle ; un échec laisse simplement l'ancienne liste.
  async function chargerLeMarcheDesForets(): Promise<MarcheDesForets> {
    const liste = await forets.marche();
    bassin.aVendre = new Set(liste.forets.map((f) => f.unite));
    bassin.aGerer = new Set(liste.aGerer.flatMap((f) => f.unites));
    if (calqueChoisi === 'vente' || calqueChoisi === 'propriete') colorier(calqueChoisi);
    return liste;
  }

  function colorier(calque: CalqueDeCouleur): void {
    calqueChoisi = calque;
    legende.replaceChildren(...bassin.legende(calque).map((l) => {
      const pastille = element('span', { class: 'carte-pastille', 'aria-hidden': 'true' });
      pastille.style.background = l.couleur;
      return element('li', {}, pastille, l.libelle);
    }));
    scene.colorier(calque);
    preparerLaMiniCarte(calque);
  }

  // ------------------------------------------------------------ autour de la carte

  function bandeau(): HTMLElement {
    return element('header', { class: 'carte-bandeau' }, element('h1', { tabindex: '-1' }, region), ...(situation.essai ? [element('p', { class: 'carte-essai' }, 'Monde d’essai')] : []), date, controleDuTemps(), argent, alerte);
  }

  // D-0148, D-0149 : toujours sous la main. « Je pars » n'est jamais obligatoire (D-0274).
  function controleDuTemps(): HTMLElement {
    const { connecte, maximum } = temps.vitesses;
    const liste = choixDeLaVitesse(connecte, 0, maximum, async (vitesse) => {
      const refus = await temps.regler(vitesse);
      liste.title = refus ?? phraseDuTemps(vitesse);
      return refus;
    });
    liste.title = phraseDuTemps(connecte);
    liste.setAttribute('aria-label', 'Vitesse du temps');
    const partir = element('button', { class: 'bouton-retour', type: 'button' }, 'Je pars');
    partir.addEventListener('click', () => void ouvrirAvantDePartir(depart, () => void ouvrirLesConsignes(consignes)));
    return element('div', { class: 'carte-temps' }, liste, partir);
  }

  // D-0253 P2 : la barre ne montre que les écrans déjà construits.
  function barreDAcces(rouvrirLesObjectifs: HTMLElement): HTMLElement {
    const acces = (icone: string, nom: string, ouvrir: () => void) => {
      const bouton = element('button', { type: 'button' }, dessin(icone, 'icone'), nom);
      bouton.addEventListener('click', ouvrir);
      return bouton;
    };
    return element('nav', { class: 'carte-barre', 'aria-label': 'Écrans' },
      acces(iconeMarche, 'Marché', () => void ouvrirLeMarche(marche, chargerLeMarcheDesForets, bassin, allerA)),
      acces(iconeScierie, 'Scieries', () => versLesScieries()),
      acces(iconeEquipes, 'Exploitation', () => void ouvrirLesEquipes(equipes, allerA)),
      acces(iconeFlotte, 'Flotte', () => void ouvrirLaFlotte(flotte)),
      acces(iconeDepot, 'Dépôt', () => void ouvrirLeDepot(depot, choisirUnePlace)),
      acces(iconeConsignes, 'Consignes', () => void ouvrirLesConsignes(consignes)),
      acces(iconeFinances, 'Finances', () => versLesFinances()),
      acces(iconeJournal, 'Journal', () => versLeJournal()),
      // Sans fiche publiée, il n'y a rien à ouvrir.
      ...(encyclopedie.estVide() ? [] : [acces(iconeEncyclopedie, 'Encyclopédie', () => ouvrirLEncyclopedie(encyclopedie, cartes))]),
      ...(scenario === null ? [] : [acces(iconeScenario, 'Scénario', () => ouvrirLaFicheDuScenario(scenario!))]),
      acces(iconeBoutique, 'Boutique', () => void ouvrirLaBoutique(boutique)),
      acces(iconeCompte, 'Compte', () => void ouvrirLeCompte(compte, { rejouerLeTutoriel, revoirLesTutoriels: () => { revoirLesTutoriels(); expliquerLaCarte(); } })),
      rouvrirLesObjectifs);
  }

  function reglages(): HTMLElement {
    const choix = element('fieldset', { class: 'carte-calques' }, element('legend', {}, 'Couleur des parcelles'));
    CALQUES_DE_COULEUR.forEach(({ id, libelle }, rang) => {
      const bouton = element('input', { type: 'radio', name: 'calque', value: id, ...(rang === 0 ? { checked: '' } : {}) });
      bouton.addEventListener('change', () => colorier(id));
      choix.append(element('label', {}, bouton, libelle));
    });
    const repliable = (nom: string, ...contenu: HTMLElement[]) => element('details', { open: '' }, element('summary', {}, nom), ...contenu);
    return element('nav', { class: 'carte-reglages', 'aria-label': 'Réglages de la carte' }, choix, repliable('Légende', legende), repliable('Mes actifs', mesActifs));
  }

  // D-0264 point 6 : un clic dans la liste centre la carte.
  function listeDeMesActifs(mesScieries: number[]): HTMLElement {
    if (bassin.miennes.size + bassin.gerees.size === 0 && mesScieries.length === 0) return element('p', { class: 'aide' }, 'Vous ne possédez encore ni forêt ni usine.');
    const actif = (nom: string, aller: () => void) => {
      const bouton = element('button', { type: 'button' }, nom);
      bouton.addEventListener('click', aller);
      return element('li', {}, bouton);
    };
    const usines = mesScieries.map((rang) => actif(nomDeLaScierie(rang), () => allerALaScierie(rang)));
    return element('ul', { class: 'carte-actifs' }, ...usines, ...[...bassin.miennes].map((unite) => actif(bassin.infoBulle(unite)[0], () => allerA(unite))),
      ...[...bassin.gerees].map((unite) => actif(`${bassin.infoBulle(unite)[0]}, en gestion`, () => allerA(unite))));
  }

  function allerA(ancienRang: number): void {
    const unite = bassin.rangActuel(ancienRang);
    choisir(new Set([unite]));
    scene.centrer(bassin.milieuDe(unite), LARGEUR_VUE_SUR_UN_ACTIF_M);
  }

  // Un peu à droite du centre : le panneau des calques couvre la gauche.
  function voirToutLeBassin(): void {
    scene.centrer({ x: bassin.largeurM / 2, y: bassin.hauteurM / 2 }, Infinity);
    if (toile.clientWidth > 0) scene.glisser({ px: 0, py: 0 }, { px: DECALAGE_POUR_LE_PANNEAU_PX, py: 0 });
  }

  function boutonsDeZoom(): HTMLElement {
    const bouton = (nom: string, icone: string, action: () => void) => {
      const b = element('button', { type: 'button', 'aria-label': nom, title: nom }, dessin(icone, 'icone'));
      b.addEventListener('click', action);
      return b;
    };
    return element(
      'div',
      { class: 'carte-zoom' },
      bouton('Zoomer', plus, () => scene.zoomer(1 / PAS_DU_ZOOM)),
      bouton('Dézoomer', moins, () => scene.zoomer(PAS_DU_ZOOM)),
      bouton('Voir tout le bassin', toutVoir, voirToutLeBassin),
    );
  }

  // ------------------------------------------------------------ se repérer

  function orientation(): HTMLElement {
    miniCarte.addEventListener('click', (e) => {
      const { metresParPixel, hauteur } = cadreDeLaMiniCarte();
      const [x, y] = [(e.offsetX - MINI_CARTE.largeurPx / 2) * metresParPixel, (e.offsetY - hauteur / 2) * metresParPixel];
      scene.centrer(scene.depuisAPlat({ x, y }));
    });
    return element('div', { class: 'carte-orientation' }, miniCarte, nord, echelle, courbes);
  }

  function cadreDeLaMiniCarte(): { metresParPixel: number; hauteur: number } {
    const { largeurM, hauteurM } = bassin;
    const largeur = scene.aPlat({ x: largeurM, y: hauteurM }).x - scene.aPlat({ x: 0, y: 0 }).x;
    const hauteur = scene.aPlat({ x: 0, y: hauteurM }).y - scene.aPlat({ x: largeurM, y: 0 }).y;
    const metresParPixel = (largeur * CADRAGE_DE_LA_MINI_CARTE) / MINI_CARTE.largeurPx;
    return { metresParPixel, hauteur: Math.ceil((hauteur * CADRAGE_DE_LA_MINI_CARTE) / metresParPixel) };
  }

  function preparerLaMiniCarte(calque: CalqueDeCouleur): void {
    const { largeur, hauteur, octets } = bassin.vignette(calque, MINI_CARTE.pasCellules);
    fondDeLaMiniCarte = element('canvas', { width: String(largeur), height: String(hauteur) });
    fondDeLaMiniCarte.getContext('2d')!.putImageData(new ImageData(octets, largeur, hauteur), 0, 0);
  }

  // Le bassin entier sous le même angle que la carte, et le cadre de ce qu'on regarde.
  function dessinerLaMiniCarte(): void {
    if (fondDeLaMiniCarte === null) return;
    const { metresParPixel, hauteur } = cadreDeLaMiniCarte();
    const finesse = window.devicePixelRatio;
    Object.assign(miniCarte, { width: MINI_CARTE.largeurPx * finesse, height: hauteur * finesse });
    miniCarte.style.height = `${hauteur}px`;
    const crayon = miniCarte.getContext('2d')!;
    const parMetre = finesse / metresParPixel;
    crayon.setTransform(parMetre, 0, 0, parMetre, miniCarte.width / 2, miniCarte.height / 2);
    const vue = scene.vueAPlat();
    const [coin, est, sud] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }].map((p) => scene.aPlat(p));
    crayon.save();
    crayon.transform(est.x - coin.x, est.y - coin.y, sud.x - coin.x, sud.y - coin.y, coin.x, coin.y);
    crayon.drawImage(fondDeLaMiniCarte, 0, 0, bassin.largeurM, bassin.hauteurM);
    crayon.restore();
    crayon.lineWidth = 2 * metresParPixel;
    crayon.strokeRect(vue.x, vue.y, vue.largeur, vue.hauteur);
  }

  function mettreAJourLOrientation(): void {
    // L'icône de Lucide pointe déjà à 45 degrés vers la droite.
    (nord.firstElementChild as HTMLElement).style.transform = `rotate(${scene.angleDuNord() - Math.PI / 4}rad)`;
    const longueurM = longueurDeLEchelle(ECHELLE_MAX_PX * scene.metresParPixel());
    echelle.textContent = longueurM >= 1000 ? `${longueurM / 1000} km` : `${longueurM} m`;
    echelle.style.width = `${longueurM / scene.metresParPixel()}px`;
    courbes.textContent = `Une courbe tous les ${scene.equidistance()} m`;
    miniCarte.hidden = scene.niveau() === 'bassin';
    if (!miniCarte.hidden) dessinerLaMiniCarte();
  }

  // Les repères suivent la carte ; celui qui en sort est caché. Des usines voisines à
  // l'écran partagent un seul repère, qui dit combien elles sont.
  function placerLesReperes(): void {
    placerLeProjet();
    const places: (Pixel & { nombre: number; repere: (typeof reperes)[number] })[] = [];
    for (const repere of reperes) {
      const { px, py } = scene.aLEcran(repere.scierie);
      const dehors = px < 0 || py < 0 || px > toile.clientWidth || py > toile.clientHeight;
      const voisin = places.find((q) => Math.abs(q.px - px) < ETIQUETTE_PX.largeur && Math.abs(q.py - py) < ETIQUETTE_PX.hauteur);
      repere.bouton.hidden = dehors || voisin !== undefined;
      if (dehors) continue;
      if (voisin === undefined) places.push({ px, py, nombre: 1, repere });
      else voisin.nombre++;
    }
    for (const { px, py, nombre, repere } of places) {
      const { bouton, nom, scierie } = repere;
      nom.textContent = nombre === 1 ? scierie.nom : `${nombre} scieries`;
      const sature = scieriesSaturees.includes(reperes.indexOf(repere)) ? ', parc plein : elle ne reçoit plus de bois' : '';
      bouton.title = nombre === 1 ? `${scierie.nom}, taille ${scierie.detail}${sature}` : 'Zoomer pour les séparer';
      bouton.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    }
  }

  // ------------------------------------------------------------ sélection

  function choisir(unites: Set<number>): void {
    selection = unites;
    scene.montrerLaSelection(selection);
    panneau.hidden = selection.size === 0;
    if (selection.size === 0) return;
    ongletOuvert.rang = 0;
    panneau.replaceChildren(boutonFermer(), ...contenuDuPanneau());
    if (selection.size <= PARCELLES_DETAILLEES_MAX) lireLeDetail();
  }

  function boutonFermer(): HTMLElement {
    const fermer = element('button', { class: 'carte-fermer', type: 'button', 'aria-label': 'Fermer' }, dessin(croix, 'icone'));
    fermer.addEventListener('click', () => {
      choisir(new Set());
      toile.focus();
    });
    return fermer;
  }

  // Le détail vient du serveur ; une autre parcelle a pu être choisie entre-temps.
  function lireLeDetail(): void {
    const attendue = selection;
    void forets.parcelles([...selection]).then(
      (parcelles) => {
        if (selection !== attendue) return;
        const [parcelle] = parcelles;
        panneau.replaceChildren(boutonFermer(), ...(parcelles.length === 1 ? ficheDeParcelle(parcelle, bassin, commander, ongletOuvert, () => parcellesADecouper(parcelle.unite)) : [...contenuDuPanneau(), ...ficheDeSelection(parcelles), ...regrouperLaSelection(parcelles, commander)]));
      },
      () => {
        if (selection === attendue) panneau.append(element('p', { class: 'message' }, 'Le détail n’a pas pu être chargé. Cliquez de nouveau sur la parcelle.'));
      },
    );
  }

  // U-0167 : lues seulement si le joueur ouvre la découpe.
  async function parcellesADecouper(unite: number): Promise<PlanDeDecoupe> {
    const cadastre = await forets.cadastre(foretsDOrigine(bassin.redessins, unite));
    return planDeDecoupe(cadastre, bassin.redessins, unite, bassin.fond.largeur);
  }

  async function commander(commande: Parameters<Commander>[0]): Promise<string | null> {
    const refus = await forets.commander(commande);
    if (refus === null) lireLeDetail();
    return refus;
  }

  function contenuDuPanneau(): HTMLElement[] {
    if (selection.size === 1) {
      const [titreDeLUnite, ...lignes] = bassin.infoBulle([...selection][0]);
      return [element('h2', {}, titreDeLUnite), ...lignes.map((l) => element('p', {}, l)), aide('Maj + clic, ou Maj + glisser, pour en choisir plusieurs.')];
    }
    const s = bassin.selection(selection);
    return [
      element('h2', {}, `${s.nombre} parcelles`),
      element('p', {}, `${nombreHa(s.surfaceHa)} au total`),
      element('ul', { class: 'carte-repartition' }, ...s.parType.map((t) => element('li', {}, element('span', {}, t.libelle), element('span', {}, nombreHa(t.surfaceHa))))),
    ];
  }

  function aide(texte: string): HTMLElement {
    return element('p', { class: 'aide' }, texte);
  }

  // ------------------------------------------------------------ souris et clavier

  function brancherLaSouris(): void {
    let depart: (Pixel & { avecMaj: boolean }) | null = null;
    let dernier: Pixel = { px: 0, py: 0 };
    let aBouge = false;
    const ou = (e: MouseEvent): Pixel => {
      const { left, top } = toile.getBoundingClientRect();
      return { px: e.clientX - left, py: e.clientY - top };
    };

    toile.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      depart = { ...ou(e), avecMaj: e.shiftKey };
      dernier = depart;
      aBouge = false;
      toile.setPointerCapture(e.pointerId);
    });
    toile.addEventListener('pointermove', (e) => {
      const ici = ou(e);
      if (depart === null) return placement === null ? montrerLaBulle(ici) : survolerUnePlace(ici);
      bulle.hidden = true;
      aBouge ||= Math.hypot(ici.px - depart.px, ici.py - depart.py) > CLIC_JUSQU_A_PX;
      if (!aBouge) return;
      if (depart.avecMaj) tracerLeCadre(depart, ici);
      else {
        scene.glisser(dernier, ici);
        dernier = ici;
      }
    });
    toile.addEventListener('pointerup', (e) => {
      if (depart === null) return;
      const [debut, fin] = [depart, ou(e)];
      depart = null;
      cadre.hidden = true;
      if (aBouge && debut.avecMaj) choisir(new Set([...selection, ...scene.unitesDansLeRectangle(debut, fin)]));
      if (!aBouge) cliquer(fin, debut.avecMaj);
    });
    toile.addEventListener('pointercancel', () => {
      depart = null;
      cadre.hidden = true;
    });
    toile.addEventListener('pointerleave', () => (bulle.hidden = true));
    toile.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const { px, py } = ou(e);
        scene.zoomer(Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) * 0.0025), px, py);
      },
      { passive: false },
    );
  }

  // ------------------------------------------------------------ poser un dépôt

  function choisirUnePlace(emplacements: Lieu[], choisi: (site: number | null) => void): void {
    placement = { emplacements, choisi, survole: null };
    choisir(new Set());
    const renoncer = element('button', { class: 'bouton-retour', type: 'button' }, 'Renoncer');
    renoncer.addEventListener('click', () => finirLePlacement(null));
    consigneDePlacement.replaceChildren(element('p', { role: 'status' }, OU_POSER_LE_DEPOT), renoncer);
    consigneDePlacement.hidden = false;
  }

  function finirLePlacement(site: number | null): void {
    const { choisi } = placement!;
    placement = null;
    consigneDePlacement.hidden = true;
    placerLeProjet();
    choisi(site);
  }

  // Le repère du futur dépôt suit la souris, d'un emplacement possible à l'autre.
  function survolerUnePlace(ici: Pixel): void {
    placement!.survole = emplacementLePlusProche(placement!.emplacements, scene.terrainSous(ici.px, ici.py));
    placerLeProjet();
  }

  function placerLeProjet(): void {
    const lieu = placement === null || placement.survole === null ? null : placement.emplacements[placement.survole];
    repereDuProjet.hidden = lieu === null;
    if (lieu === null) return;
    const { px, py } = scene.aLEcran(lieu);
    repereDuProjet.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
  }

  function cliquer(ici: Pixel, ajouter: boolean): void {
    if (placement !== null) {
      survolerUnePlace(ici);
      return finirLePlacement(placement.survole);
    }
    const { x, y } = scene.terrainSous(ici.px, ici.py);
    const unite = bassin.uniteEn(x, y);
    if (unite === null) return ajouter ? undefined : choisir(new Set());
    if (!ajouter) return choisir(new Set([unite]));
    const suivante = new Set(selection);
    if (!suivante.delete(unite)) suivante.add(unite);
    choisir(suivante);
  }

  function montrerLaBulle(ici: Pixel): void {
    const { x, y } = scene.terrainSous(ici.px, ici.py);
    const unite = bassin.uniteEn(x, y);
    const occupation = bassin.occupationEn(x, y);
    bulle.hidden = false;
    const lignes = unite === null ? [occupation] : bassin.infoBulle(unite);
    lignes.push(`Altitude ${Math.round(bassin.altitudeEn(x, y))} m`);
    bulle.replaceChildren(...lignes.map((l) => element('p', {}, l)));
    const aGauche = ici.px > toile.clientWidth / 2;
    bulle.style.transform = `translate(${ici.px + (aGauche ? -14 : 14)}px, ${ici.py + 14}px)${aGauche ? ' translateX(-100%)' : ''}`;
  }

  function tracerLeCadre(a: Pixel, b: Pixel): void {
    cadre.hidden = false;
    Object.assign(cadre.style, {
      left: `${Math.min(a.px, b.px)}px`,
      top: `${Math.min(a.py, b.py)}px`,
      width: `${Math.abs(a.px - b.px)}px`,
      height: `${Math.abs(a.py - b.py)}px`,
    });
  }

  function brancherLeClavier(): void {
    const glisserDe = (dx: number, dy: number) => () => {
      const milieu = { px: toile.clientWidth / 2, py: toile.clientHeight / 2 };
      scene.glisser(milieu, { px: milieu.px - dx * PAS_DU_CLAVIER_PX, py: milieu.py - dy * PAS_DU_CLAVIER_PX });
    };
    const actions: Record<string, () => void> = {
      ArrowLeft: glisserDe(-1, 0),
      ArrowRight: glisserDe(1, 0),
      ArrowUp: glisserDe(0, -1),
      ArrowDown: glisserDe(0, 1),
      '+': () => scene.zoomer(1 / PAS_DU_ZOOM),
      '-': () => scene.zoomer(PAS_DU_ZOOM),
      Enter: () => cliquer({ px: toile.clientWidth / 2, py: toile.clientHeight / 2 }, false),
      Escape: () => choisir(new Set()),
    };
    toile.addEventListener('keydown', (e) => {
      const action = actions[e.key];
      if (action === undefined) return;
      e.preventDefault();
      action();
    });
  }
}
