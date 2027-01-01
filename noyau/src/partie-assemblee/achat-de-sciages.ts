// Acheter des sciages à un négociant quand la scierie du joueur ne finira pas une commande à temps (U-0146, D-0160 S6).
// Il achète ce qui manque à cette commande, au prix du marché plus la marge du négoce.

import type { Centimes } from '../argent/argent';
import { lireNombre, type Parametres } from '../parametres';
import type { CommandeDeSciages } from './carnet-de-commandes';
import { creerMarcheDesSciages, type EtatDesSciages } from './marche-des-sciages';
import type { Monde } from './monde';
import type { QualiteSciable } from './valeurs';

export function creerAchatDeSciages(monde: () => Monde, p: Parametres) {
  const marge = lireNombre(p, 'marge_negoce_sciages');
  const marche = creerMarcheDesSciages(monde, p);

  // Un produit peut mêler plusieurs qualités : le négociant les vend dans la proportion où l'essence les donne.
  function prixDuMarcheM3({ famille, essence, certifie }: CommandeDeSciages, sciages: EtatDesSciages): number {
    const { qualites: parts, scie } = monde().essences[essence];
    const qualites = (Object.keys(scie!.familles) as QualiteSciable[]).filter((q) => scie!.familles[q] === famille);
    const poids = (q: QualiteSciable) => (qualites.length === 1 ? 1 : parts[q]);
    return qualites.reduce((s, q) => s + poids(q) * marche.debouche(scie!, q, certifie, sciages).prixDeVenteM3, 0) / qualites.reduce((s, q) => s + poids(q), 0);
  }

  // Ce que coûtent les sciages qui manquent à la commande.
  return (commande: CommandeDeSciages, sciages: EtatDesSciages): Centimes => Math.round((commande.volumeM3 - commande.pretM3) * prixDuMarcheM3(commande, sciages) * (1 + marge));
}
