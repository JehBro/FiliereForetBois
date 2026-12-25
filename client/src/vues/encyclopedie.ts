// L'encyclopédie dans le jeu (V12, U-0067, U-0106, D-0075, D-0274 point 2), sans dessin. Le
// classement et la publication sont dans le noyau ; ici, la recherche et les mots cliquables.

import { indexAlphabetique, indexThematique, lienCliquable, niveauxProposes, visiblesDesJoueurs, type Discipline, type EntreeDIndex, type Niveau, type Notion, type Terme } from '../../../noyau/src/encyclopedie/encyclopedie';

export interface ContenuDeLEncyclopedie {
  notions: Notion[];
  termes: Terme[];
}

export const NOMS_DES_NIVEAUX: Record<Niveau, string> = { sensibilisation: 'Découverte', college: 'Collège', bts: 'BTS', master: 'Master' };
export const NOMS_DES_DISCIPLINES: Record<Discipline, string> = { ecologie: 'Écologie', biologie: 'Biologie', economie: 'Économie', techniques: 'Techniques', droit: 'Droit', histoire: 'Histoire' };

const sansAccent = (texte: string) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LETTRE = /[\p{L}\p{N}]/u;

export interface Morceau {
  texte: string;
  // La notion à ouvrir si le joueur clique ; null pour du texte ordinaire.
  notion: string | null;
}

export class Encyclopedie {
  readonly notions: Notion[];
  readonly termes: Terme[];
  // Les mots qui ouvrent une fiche, les plus longs d'abord : « bois rond » avant « bois ».
  private readonly mots: { mot: string; notion: string }[];

  // U-0067, U-0069 : une fiche vide ou non publiée n'existe pas pour le joueur.
  constructor({ notions, termes }: ContenuDeLEncyclopedie) {
    this.notions = visiblesDesJoueurs(notions).filter(lienCliquable);
    const connues = new Set(this.notions.map((n) => n.id));
    this.termes = termes.filter((t) => connues.has(t.notion));
    const formes = this.termes.flatMap((t) => [t.reference, ...t.variantes.map((v) => v.forme)].map((mot) => ({ mot: sansAccent(mot), notion: t.notion })));
    this.mots = formes.sort((a, b) => b.mot.length - a.mot.length);
  }

  estVide(): boolean {
    return this.notions.length === 0;
  }

  notion(id: string): Notion | undefined {
    return this.notions.find((n) => n.id === id);
  }

  niveaux(id: string): Niveau[] {
    const notion = this.notion(id);
    return notion === undefined ? [] : niveauxProposes(notion);
  }

  index(recherche = ''): (EntreeDIndex & { notion: string })[] {
    const cherche = sansAccent(recherche.trim());
    return indexAlphabetique(this.termes)
      .filter((e) => sansAccent(e.forme).includes(cherche))
      .map((e) => ({ ...e, notion: this.termes.find((t) => t.reference === e.renvoieA)!.notion }));
  }

  parDiscipline(): { nom: string; notions: Notion[] }[] {
    return Object.entries(indexThematique(this.notions))
      .map(([discipline, ids]) => ({ nom: NOMS_DES_DISCIPLINES[discipline as Discipline], notions: ids.map((id) => this.notion(id)!) }))
      .filter(({ notions }) => notions.length > 0);
  }

  // Le texte découpé autour des mots qui ont une fiche ; chaque fiche n'y est signalée qu'une fois.
  decouper(texte: string): Morceau[] {
    const morceaux: Morceau[] = [];
    const dejaVues = new Set<string>();
    // Lettre à lettre, pour que les positions restent celles du texte affiché.
    const simple = [...texte].map((c) => sansAccent(c)[0] ?? c);
    const lettres = [...texte];
    let debut = 0;
    let i = 0;
    while (i < lettres.length) {
      const enDebutDeMot = i === 0 || !LETTRE.test(lettres[i - 1]);
      const trouve = enDebutDeMot ? this.mots.find(({ mot, notion }) => !dejaVues.has(notion) && commenceIci(simple, i, mot)) : undefined;
      if (trouve === undefined) {
        i++;
        continue;
      }
      const fin = finDuMot(lettres, i + [...trouve.mot].length);
      if (i > debut) morceaux.push({ texte: lettres.slice(debut, i).join(''), notion: null });
      morceaux.push({ texte: lettres.slice(i, fin).join(''), notion: trouve.notion });
      dejaVues.add(trouve.notion);
      debut = i = fin;
    }
    if (debut < lettres.length) morceaux.push({ texte: lettres.slice(debut).join(''), notion: null });
    return morceaux;
  }
}

// Le pluriel compte comme le même mot.
function finDuMot(lettres: string[], fin: number): number {
  return ['s', 'x'].includes(lettres[fin]) ? fin + 1 : fin;
}

function commenceIci(simple: string[], debut: number, mot: string): boolean {
  const lettres = [...mot];
  if (!lettres.every((c, k) => simple[debut + k] === c)) return false;
  const suite = simple[finDuMot(simple, debut + lettres.length)];
  return suite === undefined || !LETTRE.test(suite);
}

// Une source est un texte ; l'adresse qu'elle contient devient un lien vers l'extérieur.
export function sourceEtAdresse(source: string): { texte: string; adresse: string | null } {
  const adresse = /https?:\/\/[^\s<>"]+[^\s<>".,;)]/.exec(source)?.[0] ?? null;
  return { texte: adresse === null ? source : source.replace(adresse, '').trim(), adresse };
}
