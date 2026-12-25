// Module « exploitation » : les coupes vendues passent par les entreprises de travaux.
//
// D-0154 : file d'attente, puis un rendement journalier par équipe ; U-0054, D-0012 : moins
// de travail pendant l'hiver. Le bois d'industrie se vend au bord de la route.

import { appliquerTaux, type Centimes } from '../argent/argent';
import { equipesDeRenfort, prixAvecRenfort, renfortsPresents, renfortsRepartent } from '../bots/chantiers-etf';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { affecterMesEquipes, avancerUnJour, type Chantier, type Equipe, type EtatExploitation, type SortieDuJour } from '../recolte/exploitation';
import { enRalentissement, facteurCapacite } from '../recolte/hiver';
import type { ChaineExploitation, NomDeChaine } from '../recolte/operations';
import type { ClasseQualite } from '../supply/stocks';
import type { EtatDesAleas } from './aleas-de-la-partie';
import type { LireModule } from './commandes-de-foret';
import { volumeTotal, type Composant } from './coupes';
import { creerMateriel, equipesDuJoueur, peutTravailler } from './materiel-du-joueur';
import { capaciteAnnuelleM3, type Monde } from './monde';
import { annoncer, EXTERIEUR, payer, tirage } from './ordres';
import type { Arrivage } from './stocks-et-transport';

// Le bois d'un chantier : à qui il est, et ce qu'il reste à sortir.
export interface BoisDuChantier {
  id: number;
  unite: number;
  acheteur: string;
  composants: Composant[];
  coutM3: Centimes;
  // Ce que coûte sur pied chaque m³ à scier ; absent quand l'industrie achète.
  prixDuBoisM3?: Centimes;
  entame?: true;
  // Confié aux équipes du joueur, et non aux ETF.
  enPropre?: true;
  // Remis en vente par son acheteur : le chantier attend de savoir pour qui il travaille.
  enVente?: true;
}

export type OrdreDExploitation =
  | { type: 'ouvrir_un_chantier'; chantier: BoisDuChantier }
  | { type: 'remettre_en_vente'; id: number }
  | { type: 'reprendre'; id: number }
  | { type: 'ceder'; id: number; acheteur: string; prixDuBoisM3?: Centimes };

// Le joueur choisit qui fait un de ses chantiers, tant qu'il n'a pas commencé (D-0272 point 3).
export interface CommandeDeChantier {
  type: 'confier_un_chantier';
  chantier: number;
  aMesEquipes: boolean;
}

export type RefusDeChantier = 'chantier_inconnu' | 'chantier_commence' | 'chantier_en_vente' | 'pas_d_equipe';

type Jour = number;

export interface EtatDeLExploitation {
  chantiers: EtatExploitation;
  bois: BoisDuChantier[];
  // D-0297 P1 : jour où la file a dépassé le seuil ; null quand elle est en dessous.
  fileLongueDepuis: Jour | null;
  // Cumuls depuis le début de la partie.
  abattu: Volume;
  consommeParLIndustrie: Volume;
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const CHAINES: NomDeChaine[] = ['mecanisee', 'cable', 'manuelle', 'cheval'];

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeChantier(recu: unknown): CommandeDeChantier | null {
  const { type, chantier, aMesEquipes } = (recu ?? {}) as Record<string, unknown>;
  return type === 'confier_un_chantier' && Number.isSafeInteger(chantier) && typeof aMesEquipes === 'boolean' ? { type, chantier: chantier as number, aMesEquipes } : null;
}

// Les règles d'une journée de chantier, pour le module et pour les prévisions de l'écran.
export function creerReglesDeChantier(monde: () => Monde, p: Parametres) {
  const { estComplete } = creerMateriel(p);
  const capacites = lireTable(p, 'capacite_chantiers_mois');
  const chaines: ChaineExploitation[] = CHAINES.map((nom) => ({ nom, postes: [], rendementM3ParJour: (valeurDeLaTable(capacites, nom, 'capacite_chantiers_mois') * MOIS_PAR_AN) / JOURS_PAR_AN }));

  // Les ETF sont numérotées à partir de 1 : les équipes du joueur prennent les nombres négatifs.
  const mesEquipes = (lire: LireModule) => equipesDuJoueur(lire).filter(estComplete).map(({ id, chaine }) => ({ id: -id, chaine }));

  const jeSaisFaire = (lire: LireModule, unite: number): boolean => mesEquipes(lire).some((e) => peutTravailler(e.chaine, monde().unites[unite].terrain));

  const chaineDesETF = (unite: number): NomDeChaine => (monde().unites[unite].terrain === 'cable' ? 'cable' : 'mecanisee');

  return {
    jeSaisFaire,
    chaineDesETF,

    // Sans aucune équipe pour ce terrain, même à compléter, le chantier passe aux ETF.
    rendreAuxETF(bois: BoisDuChantier[], lire: LireModule): BoisDuChantier[] {
      if (!bois.some((b) => b.enPropre)) return bois;
      const equipes = equipesDuJoueur(lire);
      return bois.map(({ enPropre, ...b }) => (enPropre && equipes.some((e) => peutTravailler(e.chaine, monde().unites[b.unite].terrain)) ? { ...b, enPropre } : b));
    },

    capaciteDuJour(lire: LireModule, jour: Jour): number {
      const { hiver } = lire<EtatDesAleas>('aleas');
      return hiver === null ? 1 : facteurCapacite(jour, hiver, { tauxReduction: 1 - lireNombre(p, 'taux_reduction_hiver') });
    },

    // D-0289 P3, D-0293 P8 : sans desserte, on ne travaille pas quand le sol est humide. Le
    // chantier attend son tour, et l'équipe en prend un autre.
    suspendus({ bois }: EtatDeLExploitation, lire: LireModule, jour: Jour): Set<number> {
      const { recolte, unites } = monde();
      const humide = recolte.estEnPeriodeHumide(enRalentissement(jour, lire<EtatDesAleas>('aleas').hiver));
      return new Set(bois.filter((b) => b.enVente || (humide && !recolte.chantierPossible(unites[b.unite].desserte, humide))).map((b) => b.id));
    },

    // Les ETF d'un côté, les équipes du joueur de l'autre.
    journee({ equipes, chantiers }: EtatExploitation, bois: Map<number, BoisDuChantier>, lire: LireModule, jour: Jour, capacite: number): { etat: EtatExploitation; sorties: SortieDuJour[] } {
      const enPropre = (c: Chantier) => bois.get(c.id)!.enPropre === true;
      // Rendu par une équipe du joueur disparue, un chantier attend une ETF.
      const pourLesETF = chantiers.filter((c) => !enPropre(c)).map((chantier): Chantier => {
        const { equipe, ...c } = chantier;
        return equipe === undefined || equipe > 0 ? chantier : { ...c, chaine: chaineDesETF(bois.get(c.id)!.unite) };
      });
      const etf = avancerUnJour({ equipes, chantiers: pourLesETF }, jour, chaines, capacite);
      const siens = chantiers.filter(enPropre);
      if (siens.length === 0) return etf;
      const equipesPresentes = mesEquipes(lire);
      // Une équipe revendue ou saisie laisse son chantier à la suivante.
      const attribues = siens.map(({ equipe, ...c }): Chantier => (equipesPresentes.some((e) => e.id === equipe) ? { ...c, equipe } : c));
      const affectes = affecterMesEquipes(attribues, equipesPresentes, (chaine, c) => peutTravailler(chaine, monde().unites[bois.get(c.id)!.unite].terrain));
      const joueur = avancerUnJour({ equipes: [], chantiers: affectes }, jour, chaines, capacite);
      return { etat: { equipes, chantiers: [...etf.etat.chantiers, ...joueur.etat.chantiers] }, sorties: [...etf.sorties, ...joueur.sorties] };
    },

    refus({ chantier, aMesEquipes }: CommandeDeChantier, lire: LireModule): RefusDeChantier | null {
      const { bois, chantiers } = lire<EtatDeLExploitation>('exploitation');
      const vise = bois.find((b) => b.id === chantier && b.acheteur === monde().joueur);
      if (vise === undefined) return 'chantier_inconnu';
      if (vise.enVente) return 'chantier_en_vente';
      if (vise.entame || chantiers.chantiers.some((c) => c.id === chantier && c.equipe !== undefined)) return 'chantier_commence';
      return aMesEquipes && !jeSaisFaire(lire, vise.unite) ? 'pas_d_equipe' : null;
    },
  };
}

export function creerExploitation(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const regles = creerReglesDeChantier(monde, p);

  // Un chantier du joueur va d'abord à ses équipes, si l'une d'elles sait le faire.
  function confier({ enPropre: _, ...bois }: BoisDuChantier, lire: LireModule): BoisDuChantier {
    return bois.acheteur === monde().joueur && regles.jeSaisFaire(lire, bois.unite) ? { ...bois, enPropre: true } : bois;
  }

  function qualiteTiree(essence: string, contexte: ContexteDePas): ClasseQualite {
    const { qualites } = monde().essences[essence];
    let reste = tirage(contexte).uniforme();
    for (const classe of ['Q1', 'Q2', 'Q3'] as const) {
      if (reste < qualites[classe]) return classe;
      reste -= qualites[classe];
    }
    return 'rebut';
  }

  // Le bois sorti aujourd'hui, composant par composant dans l'ordre du chantier.
  function sortir(bois: BoisDuChantier, volume: Volume): { sorti: Composant[]; reste: Composant[] } {
    let aSortir = volume;
    const sorti: Composant[] = [];
    const reste: Composant[] = [];
    for (const c of bois.composants) {
      const pris = Math.min(aSortir, c.volume);
      aSortir -= pris;
      if (pris > 0) sorti.push({ ...c, volume: pris });
      if (c.volume > pris) reste.push({ ...c, volume: c.volume - pris });
    }
    return { sorti, reste };
  }

  const estUnRenfort = (equipe: number) => equipe > monde().equipes.length;

  // D-0297 P1 : des équipes d'autres régions viennent quand la file dure, et repartent
  // quand elle est résorbée, chacune une fois son chantier fini.
  function ajusterLesRenforts(etat: EtatDeLExploitation, jour: Jour): EtatDeLExploitation {
    const { equipes, chantiers } = etat.chantiers;
    const mecanisees = equipes.filter((e) => e.chaine === 'mecanisee').length;
    const enPropre = new Set(etat.bois.filter((b) => b.enPropre).map((b) => b.id));
    const enFileM3 = versM3(chantiers.filter((c) => c.chaine === 'mecanisee' && !enPropre.has(c.id)).reduce((s, c) => s + c.volumeRestant, 0));
    const fileEnMois = enFileM3 / ((mecanisees * capaciteAnnuelleM3('mecanisee', p)) / MOIS_PAR_AN);
    const seuil = lireNombre(p, 'seuil_file_renfort_mois');
    const depuis = fileEnMois > seuil ? (etat.fileLongueDepuis ?? jour) : null;
    let presentes = equipes;
    if (depuis !== null && renfortsPresents(fileEnMois, seuil, jour - depuis, lireNombre(p, 'delai_renfort_etf_jours'))) {
      const premier = equipes.reduce((max, e) => Math.max(max, e.id), 0) + 1;
      const renforts = Array.from({ length: equipesDeRenfort(fileEnMois, mecanisees, seuil) }, (_, i): Equipe => ({ id: premier + i, chaine: 'mecanisee', region: monde().region }));
      presentes = [...equipes, ...renforts];
    } else if (renfortsRepartent(fileEnMois, lireNombre(p, 'seuil_depart_renfort_mois'))) {
      presentes = equipes.filter((e) => !estUnRenfort(e.id) || chantiers.some((c) => c.equipe === e.id));
    }
    return { ...etat, fileLongueDepuis: depuis, chantiers: { equipes: presentes, chantiers } };
  }

  // D-0293 P2 : gazole, assurance et transferts de machines.
  const annexes = (montant: Centimes): Centimes => Math.round(monde().recolte.chargesAnnexesETF(montant));

  function payerLesTravaux(contexte: ContexteDePas, { acheteur, enPropre }: BoisDuChantier, equipe: number, montant: Centimes): void {
    // Les salaires et l'entretien de ses équipes se paient au mois.
    if (enPropre) {
      payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: annexes(montant), motif: { poste: 'travaux_en_foret' } });
      return;
    }
    if (estUnRenfort(equipe)) {
      payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: prixAvecRenfort(montant, lireNombre(p, 'surcout_renfort_etf')), motif: { poste: 'travaux_en_foret' } });
      return;
    }
    const { etf } = monde().equipes[equipe - 1];
    payer(contexte, { de: acheteur, vers: etf, montant, motif: { poste: 'travaux_en_foret' } });
    payer(contexte, { de: etf, vers: EXTERIEUR, montant: appliquerTaux(montant, monde().tauxCvo.etf) });
    payer(contexte, { de: etf, vers: EXTERIEUR, montant: annexes(montant) });
  }

  function agir(precedent: EtatDeLExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    const ajuste = ajusterLesRenforts(precedent, contexte.jourDeJeu);
    const etat = { ...ajuste, bois: regles.rendreAuxETF(ajuste.bois, contexte.lire) };
    const parId = new Map(etat.bois.map((b) => [b.id, b]));
    const enAttente = regles.suspendus(etat, contexte.lire, contexte.jourDeJeu);
    const ouverts = etat.chantiers.chantiers.filter((c) => !enAttente.has(c.id));
    const { etat: avances, sorties } = regles.journee({ ...etat.chantiers, chantiers: ouverts }, parId, contexte.lire, contexte.jourDeJeu, regles.capaciteDuJour(contexte.lire, contexte.jourDeJeu));
    const arretes = etat.chantiers.chantiers.filter((c) => enAttente.has(c.id)).map(({ equipe: _, ...chantier }) => chantier);
    const chantiers = { ...avances, chantiers: [...avances.chantiers, ...arretes] };
    const arrivages: Arrivage[] = [];
    let { abattu, consommeParLIndustrie } = etat;
    for (const { chantier, volume, equipe } of sorties) {
      const bois = parId.get(chantier)!;
      const { sorti, reste } = sortir(bois, volume);
      parId.set(chantier, { ...bois, composants: reste, entame: true });
      abattu += volume;
      // Les travaux d'un bot sont payés à leur coût (D-0131 point 4).
      payerLesTravaux(contexte, bois, equipe, Math.round(versM3(volume) * bois.coutM3));
      for (const c of sorti) {
        const qualite = c.usage === 'sciage' ? qualiteTiree(c.essence, contexte) : 'rebut';
        // Un rebut ne se scie pas : il part avec le bois d'industrie.
        if (qualite !== 'rebut') {
          arrivages.push({ proprietaire: bois.acheteur, unite: bois.unite, essence: c.essence, volume: c.volume, qualite, mortLe: c.mortLe, attaque: c.attaque, ...(bois.prixDuBoisM3 === undefined ? {} : { coutM3: bois.prixDuBoisM3 + (bois.enPropre ? annexes(bois.coutM3) : bois.coutM3) }) });
          continue;
        }
        consommeParLIndustrie += c.volume;
        const prix = Math.round(versM3(c.volume) * monde().essences[c.essence].prixIndustrieM3);
        const industriel = monde().industriels[chantier % monde().industriels.length];
        if (industriel !== bois.acheteur) payer(contexte, { de: industriel, vers: bois.acheteur, montant: prix, motif: { poste: 'vente_de_bois_d_industrie' } });
      }
    }
    if (arrivages.length > 0) contexte.ordonner('stocks', { type: 'deposer_au_bord_de_route', arrivages });
    return { ...etat, chantiers, bois: [...parId.values()].filter((b) => b.composants.length > 0), abattu, consommeParLIndustrie };
  }

  function ouvrir(etat: EtatDeLExploitation, bois: BoisDuChantier, contexte: ContexteDePas): EtatDeLExploitation {
    const volumeRestant = volumeTotal(bois.composants);
    // Tout est mort avant la coupe : pas de chantier.
    if (volumeRestant === 0) return etat;
    const chantier = { id: bois.id, chaine: regles.chaineDesETF(bois.unite), region: monde().region, entreEnFile: contexte.jourDeJeu, volumeRestant };
    return { ...etat, chantiers: { ...etat.chantiers, chantiers: [...etat.chantiers.chantiers, chantier] }, bois: [...etat.bois, confier(bois, contexte.lire)] };
  }

  function executer(etat: EtatDeLExploitation, ordre: OrdreDExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    if (ordre.type === 'ouvrir_un_chantier') return ouvrir(etat, ordre.chantier, contexte);
    const changer = (bois: BoisDuChantier): BoisDuChantier => {
      if (bois.id !== ordre.id) return bois;
      if (ordre.type === 'remettre_en_vente') return { ...bois, enVente: true };
      const { enVente: _, ...repris } = bois;
      if (ordre.type === 'reprendre') return repris;
      const { prixDuBoisM3: __, ...cede } = confier({ ...repris, acheteur: ordre.acheteur }, contexte.lire);
      // Un industriel ne scie pas.
      return ordre.prixDuBoisM3 === undefined ? { ...cede, composants: cede.composants.map((c) => ({ ...c, usage: 'industrie' })) } : { ...cede, prixDuBoisM3: ordre.prixDuBoisM3 };
    };
    return { ...etat, bois: etat.bois.map(changer) };
  }

  // Rendu aux ETF, il garde sa place dans leur file : il y est entré le jour de l'achat.
  function changerDeMains(etat: EtatDeLExploitation, { chantier, aMesEquipes }: CommandeDeChantier): EtatDeLExploitation {
    return { ...etat, bois: etat.bois.map(({ enPropre, ...b }) => ((b.id === chantier ? aMesEquipes : enPropre) ? { ...b, enPropre: true } : b)) };
  }

  return {
    nom: 'exploitation',
    rythme: 'jour',
    etape: 'exploitation',
    etatInitial: (): EtatDeLExploitation => ({
      chantiers: { equipes: monde().equipes.map(({ id, chaine }) => ({ id, chaine, region: monde().region })), chantiers: [] },
      bois: [],
      fileLongueDepuis: null,
      abattu: depuisM3(0),
      consommeParLIndustrie: depuisM3(0),
    }),
    agir: (etat, contexte) => agir(etat as EtatDeLExploitation, contexte),
    // Le contenu a été lu à la réception (lireCommandeDeChantier).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const demande = commande as unknown as CommandeDeChantier;
      if (regles.refus(demande, contexte.lire) === null) return changerDeMains(recu as EtatDeLExploitation, demande);
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return recu;
    },
    executerOrdre: (etat, ordre: Ordre, contexte) => executer(etat as EtatDeLExploitation, ordre as unknown as OrdreDExploitation, contexte),
  };
}
