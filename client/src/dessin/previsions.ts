// Dessin des prévisions (U-0129 à U-0131), chacune dans son écran : Marché, Scieries, Flotte.

import {
  ARRIVEES, AUCUN_BOIS_ABATTU, AUCUNE_COUPE_PREVUE, boisAbattus, CE_QUI_EST_PREVU, CE_QUI_SE_TRANSPORTE, COMMENT_LIRE_LES_ZONES, COMMENT_LIRE_MA_SCIERIE, essencesPrevues, ligneDeMaCoupe, ligneDesTransports, ligneDuMois, lignesDeLaScierie, moisDeMaScierie,
  nomDeLaQualite, phraseDeLaMarge, QUALITES, repereDuMois, trajets, transportsParMois, ventesParMois, ZONES, type Arrivee, type FiltreDeTransports, type FiltreDeVentes, type Previsions,
} from '../vues/previsions';
import { nomDeLEssence, volumeEstime } from '../vues/fiche-de-parcelle';
import { calendrierDeCoupes, type CommanderUneCoupe } from './calendrier-de-coupes';
import { aide, lignes } from './champs';
import { element } from './elements';
import { table } from './finances';
import { histogramme } from './graphiques';

export type LirePrevisions = () => Promise<Previsions>;

// Le calcul porte sur tout le bassin : on ne le demande qu'à l'ouverture de l'onglet.
function quandCEstLu(lire: LirePrevisions, dessiner: (previsions: Previsions) => HTMLElement[]): HTMLElement[] {
  const page = element('div', { 'aria-live': 'polite' }, element('p', {}, 'Calcul des prévisions…'));
  lire().then((previsions) => page.replaceChildren(...dessiner(previsions)), () => page.replaceChildren(element('p', { class: 'message' }, 'Les prévisions n’ont pas pu être chargées.')));
  return [page];
}

const TOUT = '';

function choix<C extends string>(intitule: string, tout: string, possibles: [C, string][], retenir: (valeur: C | null) => void): HTMLElement {
  const liste = element('select', {}, element('option', { value: TOUT }, tout), ...possibles.map(([valeur, nom]) => element('option', { value: valeur }, nom)));
  liste.addEventListener('change', () => retenir(liste.value === TOUT ? null : (liste.value as C)));
  return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, liste));
}

const entrees = <C extends string>(noms: Record<C, string>) => Object.entries(noms) as [C, string][];
const filtres = (...champs: HTMLElement[]) => element('div', { class: 'consigne-reglages ventes-filtres' }, ...champs);

export const calendrierDuMarche = (lire: LirePrevisions, commander: CommanderUneCoupe, voir: (unite: number) => void): HTMLElement[] => quandCEstLu(lire, (previsions) => calendrierDeCoupes(previsions, commander, voir));

export const previsionsDuMarche = (lire: LirePrevisions): HTMLElement[] => quandCEstLu(lire, ({ ventes }) => {
  const filtre: FiltreDeVentes = { essence: null, secteur: null, qualite: null, classe: null };
  const resultat = element('div', { class: 'previsions', 'aria-live': 'polite' });
  const montrer = () => {
    const parMois = ventesParMois(ventes, filtre);
    resultat.replaceChildren(
      table(['Mois', 'Au catalogue', 'Estimation'], parMois.map(ligneDuMois), 1),
      histogramme('Bois qui se vendra, en m³, catalogue et estimation ensemble', 'mois', parMois.map(({ mois, auCatalogueM3, estimeM3 }) => ({ repere: repereDuMois(mois), valeur: auCatalogueM3 + estimeM3, texte: volumeEstime(auCatalogueM3 + estimeM3).replace(' m³', '') }))));
  };
  const retenir = <N extends keyof FiltreDeVentes>(nom: N) => (valeur: FiltreDeVentes[N]) => {
    filtre[nom] = valeur;
    montrer();
  };
  montrer();
  return [
    element('section', {}, element('h2', {}, 'Le bois qui se vendra dans les douze prochains mois'), aide(CE_QUI_EST_PREVU),
      filtres(
        choix('Essence', 'Toutes', essencesPrevues(ventes).map((e): [string, string] => [e, nomDeLEssence(e)]), retenir('essence')),
        choix('Qualité', 'Toutes', QUALITES.map((q): [typeof q, string] => [q, nomDeLaQualite(q)]), retenir('qualite')),
        choix('Zone', 'Tout le bassin', entrees(ZONES), retenir('secteur'))),
      resultat, aide(phraseDeLaMarge(ventes, 'les douze mois'))),
    element('section', {}, element('h2', {}, 'Mes coupes'),
      ventes.mesCoupes.length === 0 ? element('p', {}, AUCUNE_COUPE_PREVUE) : table(['Parcelle', 'Coupe', 'Où elle en est', 'Quand', 'Volume'], ventes.mesCoupes.map(ligneDeMaCoupe), 4)),
  ];
});

export const previsionsDeMaScierie = (lire: LirePrevisions, rang: number): HTMLElement[] => quandCEstLu(lire, (previsions) => {
  const scierie = previsions.scieries.find((s) => s.rang === rang)!;
  const filtre: FiltreDeVentes = { essence: null, secteur: null, qualite: null, classe: null };
  const surPied = element('div', { 'aria-live': 'polite' });
  const abattu = element('div', { 'aria-live': 'polite' });
  const montrer = () => {
    surPied.replaceChildren(table(['Mois', 'Vos coupes', 'Vos contrats', 'À vendre, au catalogue', 'À vendre, estimation'], moisDeMaScierie(previsions, scierie, filtre), 1));
    const coupes = boisAbattus(scierie, filtre);
    abattu.replaceChildren(coupes.length === 0 ? element('p', {}, AUCUN_BOIS_ABATTU) : table(['Coupé en', 'Essence', 'Qualité', 'Zone', '', 'Volume'], coupes, 5));
  };
  const retenir = <N extends keyof FiltreDeVentes>(nom: N) => (valeur: FiltreDeVentes[N]) => {
    filtre[nom] = valeur;
    montrer();
  };
  const { classesDeDiametre } = previsions.ventes;
  const essences = essencesPrevues(previsions.ventes).filter((e) => scierie.essences.includes(e));
  montrer();
  return [
    lignes(lignesDeLaScierie(scierie, previsions)),
    filtres(
      choix('Essence', 'Celles que la scierie peut scier', essences.map((e): [string, string] => [e, nomDeLEssence(e)]), retenir('essence')),
      choix('Diamètre du bois sur pied', 'Tous', classesDeDiametre.map((c): [string, string] => [c, c === classesDeDiametre.at(-1) ? `${c} cm et plus` : `${c} cm`]), retenir('classe')),
      choix('Zone', 'Tout le bassin', entrees(ZONES), retenir('secteur'))),
    element('section', {}, element('h2', {}, 'Les douze prochains mois'), aide(COMMENT_LIRE_MA_SCIERIE), surPied, aide(phraseDeLaMarge(previsions.ventes, 'les douze mois'))),
    element('section', {}, element('h2', {}, 'Bois déjà coupé, au bord des routes'), abattu),
  ];
});

export const previsionsDesTransports = (lire: LirePrevisions): HTMLElement[] => quandCEstLu(lire, ({ transports }) => {
  const filtre: FiltreDeTransports = { de: null, vers: null };
  const resultat = element('div', { class: 'previsions', 'aria-live': 'polite' });
  const montrer = () => {
    const parMois = transportsParMois(transports, filtre);
    resultat.replaceChildren(
      table(['Mois', 'Votre bois', 'Celui des autres', 'Voyages'], parMois.map(ligneDesTransports), 1),
      histogramme('Voyages de camion, tout le bois', 'mois', parMois.map(({ mois, voyages }) => ({ repere: repereDuMois(mois), valeur: voyages, texte: Math.round(voyages).toLocaleString('fr-FR') }))));
  };
  montrer();
  return [
    element('section', {}, element('h2', {}, 'Le bois à transporter dans les six prochains mois'), aide(CE_QUI_SE_TRANSPORTE),
      filtres(
        choix('Départ', 'Tout le bassin', entrees(ZONES), (de) => { filtre.de = de; montrer(); }),
        choix<Arrivee>('Arrivée', 'Toutes', entrees(ARRIVEES), (vers) => { filtre.vers = vers; montrer(); })),
      resultat, aide(phraseDeLaMarge(transports, 'les six mois'))),
    element('section', {}, element('h2', {}, 'D’où vers où, sur les six mois'), table(['Départ', ...Object.values(ARRIVEES)], trajets(transports), 1), aide(COMMENT_LIRE_LES_ZONES)),
  ];
});
