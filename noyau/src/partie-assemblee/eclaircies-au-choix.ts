// Les éclaircies entre lesquelles le joueur choisit, chez lui ou à son calendrier (U-0019, D-0403 P2), et ce que
// chacune donnerait d'après son expertise.

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { UniteForestiere } from '../foret/module-croissance';
import { prixMinimumParDefaut } from '../marche/invendus';
import { lireNombre, type Parametres } from '../parametres';
import { arbresDeLaCoupe, boisParDiametre, type BoisParDiametre } from './bois-par-diametre';
import { boisDeLaCoupe, eclaircieParDefaut, eclairciesAuChoix, gainDeQualite, volumeTotal, type ChoixDEclaircie } from './coupes';
import { coupeDuJoueur } from './coupes-du-joueur';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import type { creerValeurDesForets } from './valeur-des-forets';

export interface EclaircieAuChoix extends ChoixDEclaircie {
  parDefaut: boolean;
  // Part du volume restant qui gagne une classe de qualité (D-0202 E6).
  gainDeQualite: number;
  // null sans expertise.
  estimation: { volumeM3: number; valeurCentimes: Centimes; prixMinimumCentimes: Centimes; rapportObtenu: number; cibleManquee: boolean; parDiametre: BoisParDiametre | null } | null;
}

export const creerEclairciesAuChoix = (monde: () => Monde, p: Parametres, valeurs: ReturnType<typeof creerValeurDesForets>) =>
  // `connue` : la forêt telle que l'expertise la montre.
  function eclairciesDe(rang: number, connue: UniteForestiere | null, indices: EtatDuMarche['indices'], scieries: Scierie[]): EclaircieAuChoix[] {
    const defaut = eclaircieParDefaut(p);
    return eclairciesAuChoix(p).map((choix) => {
      const coupe = connue === null ? null : coupeDuJoueur('entretien', connue, monde(), p, choix);
      const bois = coupe === null ? [] : boisDeLaCoupe(coupe, connue!, monde());
      const valeurCentimes = valeurs.valeurDesComposants(bois, rang, indices);
      const prixMinimumCentimes = prixMinimumParDefaut(Math.max(0, valeurCentimes), lireNombre(p, 'prix_minimum_defaut'));
      return {
        ...choix,
        parDefaut: choix.mode === defaut.mode && choix.taux === defaut.taux,
        gainDeQualite: gainDeQualite(choix.mode, p),
        estimation: coupe?.eclaircie === undefined ? null : { volumeM3: versM3(volumeTotal(bois)), valeurCentimes, prixMinimumCentimes, rapportObtenu: coupe.eclaircie.rapportObtenu, cibleManquee: coupe.eclaircie.cibleManquee, parDiametre: boisParDiametre(arbresDeLaCoupe(coupe, connue!), bois, scieries, monde()) },
      };
    });
  };
