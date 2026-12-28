// Une encyclopédie de remplissage (D-0329 P2) : la vraie structure (domaines, niveaux, sources,
// renvois), et du faux texte à la place des fiches, qui restent à rédiger. Elle ne sert que tant
// que client/encyclopedie.json, tiré du dépôt de contenu, n'existe pas.

const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';
const PARAGRAPHES = { sensibilisation: 2, college: 3, bts: 5, master: 7 };

// Les notions données en exemple pour chaque domaine (B-0003, D-0075). Le deuxième champ est la
// discipline ; le troisième, l'objectif du jeu dont parle la fiche.
const DOMAINES = [
  [['Les essences', 'biologie'], ['La croissance d’un arbre', 'biologie'], ['Les cernes du bois', 'biologie'], ['La physiologie de l’arbre', 'biologie']],
  [['Le sol forestier', 'ecologie'], ['Le climat', 'ecologie'], ['Les habitats', 'ecologie'], ['La végétation indicatrice', 'ecologie']],
  [['L’éclaircie', 'techniques', 'commander_coupe'], ['La futaie régulière', 'techniques'], ['La futaie irrégulière', 'techniques'], ['Le taillis', 'techniques'], ['L’élagage', 'techniques']],
  [['Les tempêtes', 'ecologie'], ['Les feux de forêt', 'ecologie'], ['Les scolytes', 'biologie'], ['Les sécheresses', 'ecologie']],
  [['Les propriétaires forestiers', 'droit', 'acheter_foret'], ['Le plan simple de gestion', 'droit'], ['Les autorisations de coupe', 'droit'], ['Le défrichement', 'droit']],
  [['L’abattage', 'techniques', 'monter_son_equipe'], ['Le débardage', 'techniques', 'faire_exploiter'], ['Le transport du bois', 'techniques', 'vendre_premier_voyage'], ['La desserte', 'techniques'], ['Le câble', 'techniques']],
  [['La vente sur pied', 'economie', 'vendre_premiere_coupe'], ['La vente au bord de la route', 'economie', 'vendre_par_qualite'], ['La qualité des bois', 'economie'], ['La formation des prix', 'economie']],
  [['La ligne de sciage', 'techniques', 'acheter_petite_scierie'], ['Le rendement matière', 'techniques'], ['Le séchage', 'techniques'], ['Les connexes', 'economie']],
  [['La construction bois', 'techniques'], ['L’emballage', 'economie'], ['Les panneaux', 'techniques'], ['Le bois énergie', 'economie']],
  [['Les experts forestiers', 'droit'], ['Les coopératives', 'economie'], ['Les exploitants forestiers', 'economie'], ['Les interprofessions', 'economie']],
  [['La biodiversité', 'ecologie'], ['Le carbone', 'ecologie'], ['La forêt et l’eau', 'ecologie'], ['Le gibier', 'ecologie']],
  [['Les grandes lois forestières', 'histoire'], ['Les reboisements', 'histoire'], ['Les métiers d’hier', 'histoire'], ['La toponymie', 'histoire']],
  [['Dosse', 'techniques'], ['Grume', 'techniques'], ['Billon', 'techniques'], ['Houppier', 'biologie']],
];

// Dans chaque domaine : une fiche complète, une jusqu'au BTS, et les autres jusqu'au collège, pour
// que les trois raretés de cartes se rencontrent. Le lexique n'a que des fiches courtes.
const NIVEAUX = ['sensibilisation', 'college', 'bts', 'master'];
function niveauxDe(domaine, rang) {
  if (domaine === DOMAINES.length) return NIVEAUX.slice(0, 1);
  return NIVEAUX.slice(0, rang === 0 ? 4 : rang === 1 ? 3 : 2);
}

const texte = (niveau) => Array.from({ length: PARAGRAPHES[niveau] }, () => LOREM).join('\n\n');
const identifiant = (domaine, rang) => `remplissage-${domaine}-${rang + 1}`;

export function encyclopedieDeRemplissage() {
  const notions = DOMAINES.flatMap((fiches, d) => fiches.map(([titre, discipline, action], rang) => ({
    id: identifiant(d + 1, rang),
    titre,
    domaine: d + 1,
    disciplines: [discipline],
    textes: Object.fromEntries(niveauxDe(d + 1, rang).map((niveau) => [niveau, texte(niveau)])),
    sources: ['Source à venir'],
    statut: 'publiee',
    renvois: [{ relation: 'voir_aussi', vers: identifiant(d + 1, (rang + 1) % fiches.length) }],
    ...(action === undefined ? {} : { action }),
  })));
  const sansArticle = (titre) => titre.replace(/^(Les|Le|La) |^L’/, '').replace(/^./, (c) => c.toUpperCase());
  const termes = notions.map(({ id, titre }) => ({ reference: sansArticle(titre), definition: 'Lorem ipsum dolor sit amet.', variantes: [], notion: id }));
  return { notions, termes };
}
