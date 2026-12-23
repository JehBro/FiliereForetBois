// Module « exploitation » : les coupes vendues passent par les entreprises de travaux.
//
// D-0154 : file d'attente, puis un rendement journalier par équipe ; U-0054, D-0012 : moins
// de travail pendant l'hiver. Le bois d'industrie se vend au bord de la route.

import { appliquerTaux, type Centimes } from '../argent/argent';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { avancerUnJour, type EtatExploitation } from '../recolte/exploitation';
import { enRalentissement, facteurCapacite } from '../recolte/hiver';
import type { ChaineExploitation, NomDeChaine } from '../recolte/operations';
import type { ClasseQualite } from '../supply/stocks';
import type { EtatDesAleas } from './aleas-de-la-partie';
import { volumeTotal, type Composant } from './coupes';
import type { Monde } from './monde';
import { EXTERIEUR, payer, tirage } from './ordres';
import type { Arrivage } from './stocks-et-transport';

// Le bois d'un chantier : à qui il est, et ce qu'il reste à sortir.
export interface BoisDuChantier {
  id: number;
  unite: number;
  acheteur: string;
  composants: Composant[];
  coutM3: Centimes;
}

export interface EtatDeLExploitation {
  chantiers: EtatExploitation;
  bois: BoisDuChantier[];
  // Cumuls depuis le début de la partie.
  abattu: Volume;
  consommeParLIndustrie: Volume;
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const CHAINES: NomDeChaine[] = ['mecanisee', 'cable'];

export function creerExploitation(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const chaines = (): ChaineExploitation[] => {
    const capacites = lireTable(p, 'capacite_chantiers_mois');
    return CHAINES.map((nom) => ({ nom, postes: [], rendementM3ParJour: (valeurDeLaTable(capacites, nom, 'capacite_chantiers_mois') * MOIS_PAR_AN) / JOURS_PAR_AN }));
  };

  function capaciteDuJour(contexte: ContexteDePas): number {
    const { hiver } = contexte.lire<EtatDesAleas>('aleas');
    return hiver === null ? 1 : facteurCapacite(contexte.jourDeJeu, hiver, { tauxReduction: 1 - lireNombre(p, 'taux_reduction_hiver') });
  }

  // D-0289 P3, D-0293 P8 : sans desserte, on ne travaille pas quand le sol est humide. Le
  // chantier attend son tour, et l'équipe en prend un autre.
  function suspendus(etat: EtatDeLExploitation, contexte: ContexteDePas): Set<number> {
    const { recolte, unites } = monde();
    const humide = recolte.estEnPeriodeHumide(enRalentissement(contexte.jourDeJeu, contexte.lire<EtatDesAleas>('aleas').hiver));
    return new Set(humide ? etat.bois.filter((b) => !recolte.chantierPossible(unites[b.unite].desserte, humide)).map((b) => b.id) : []);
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

  function agir(etat: EtatDeLExploitation, contexte: ContexteDePas): EtatDeLExploitation {
    const enAttente = suspendus(etat, contexte);
    const ouverts = etat.chantiers.chantiers.filter((c) => !enAttente.has(c.id));
    const { etat: avances, sorties } = avancerUnJour({ ...etat.chantiers, chantiers: ouverts }, contexte.jourDeJeu, chaines(), capaciteDuJour(contexte));
    const arretes = etat.chantiers.chantiers.filter((c) => enAttente.has(c.id)).map(({ equipe: _, ...chantier }) => chantier);
    const chantiers = { ...avances, chantiers: [...avances.chantiers, ...arretes] };
    const parId = new Map(etat.bois.map((b) => [b.id, b]));
    const arrivages: Arrivage[] = [];
    let { abattu, consommeParLIndustrie } = etat;
    for (const { chantier, volume, equipe } of sorties) {
      const bois = parId.get(chantier)!;
      const { sorti, reste } = sortir(bois, volume);
      parId.set(chantier, { ...bois, composants: reste });
      abattu += volume;
      // Les travaux d'un bot sont payés à leur coût (D-0131 point 4).
      const etf = monde().equipes.find((e) => e.id === equipe)!.etf;
      const travaux = Math.round(versM3(volume) * bois.coutM3);
      payer(contexte, { de: bois.acheteur, vers: etf, montant: travaux });
      payer(contexte, { de: etf, vers: EXTERIEUR, montant: appliquerTaux(travaux, monde().tauxCvo.etf) });
      payer(contexte, { de: etf, vers: EXTERIEUR, montant: Math.round(monde().recolte.chargesAnnexesETF(travaux)) });
      for (const c of sorti) {
        const qualite = c.usage === 'sciage' ? qualiteTiree(c.essence, contexte) : 'rebut';
        // Un rebut ne se scie pas : il part avec le bois d'industrie.
        if (qualite !== 'rebut') {
          arrivages.push({ proprietaire: bois.acheteur, unite: bois.unite, essence: c.essence, volume: c.volume, qualite });
          continue;
        }
        consommeParLIndustrie += c.volume;
        const prix = Math.round(versM3(c.volume) * monde().essences[c.essence].prixIndustrieM3);
        const industriel = monde().industriels[chantier % monde().industriels.length];
        if (industriel !== bois.acheteur) payer(contexte, { de: industriel, vers: bois.acheteur, montant: prix });
      }
    }
    if (arrivages.length > 0) contexte.ordonner('stocks', { type: 'deposer_au_bord_de_route', arrivages });
    return { chantiers, bois: [...parId.values()].filter((b) => b.composants.length > 0), abattu, consommeParLIndustrie };
  }

  function ouvrir(etat: EtatDeLExploitation, bois: BoisDuChantier, contexte: ContexteDePas): EtatDeLExploitation {
    const volumeRestant = volumeTotal(bois.composants);
    // Tout est mort avant la coupe : pas de chantier.
    if (volumeRestant === 0) return etat;
    const chaine: NomDeChaine = monde().unites[bois.unite].terrain === 'cable' ? 'cable' : 'mecanisee';
    const chantier = { id: bois.id, chaine, region: monde().region, entreEnFile: contexte.jourDeJeu, volumeRestant };
    return { ...etat, chantiers: { ...etat.chantiers, chantiers: [...etat.chantiers.chantiers, chantier] }, bois: [...etat.bois, bois] };
  }

  return {
    nom: 'exploitation',
    rythme: 'jour',
    etape: 'exploitation',
    etatInitial: (): EtatDeLExploitation => ({
      chantiers: { equipes: monde().equipes.map(({ id, chaine }) => ({ id, chaine, region: monde().region })), chantiers: [] },
      bois: [],
      abattu: depuisM3(0),
      consommeParLIndustrie: depuisM3(0),
    }),
    agir: (etat, contexte) => agir(etat as EtatDeLExploitation, contexte),
    executerOrdre: (etat, ordre: Ordre, contexte) => ouvrir(etat as EtatDeLExploitation, ordre.chantier as BoisDuChantier, contexte),
  };
}
