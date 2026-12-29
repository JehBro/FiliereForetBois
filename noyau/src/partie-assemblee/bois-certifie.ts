// Le bois certifié : quel bois porte la mention, qui la garde, et quelles scieries n'achètent que
// celui-là (U-0137, U-0138, D-0158 C3, D-0244 P4, D-0365).
//
// Le jeu ne fixe aucune prime : ces scieries offrent ce que valent les sciages certifiés, dont le prix suit
// l'offre et la demande (marche-des-sciages.ts).

import { botCertifie, mentionDuBoisAchete, mentionTransmise, scierieBotCertifieeChaineDeControle } from '../marche/certification';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { creerCertifications } from './certifications-des-forets';
import { entrepriseCertifiee } from './chaine-de-controle';
import { exploitantDe } from './exploitants';
import type { Monde, Scierie } from './monde';
import { tirageDUnActeur } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import type { LotDeBois } from './stocks-et-transport';

export type Lecture = Pick<ContexteDePas, 'lire' | 'jourDeJeu' | 'graine'>;

// Du bois sur pied, ou coupé : sa mention est alors écrite sur le lot.
export type BoisAVendre = { unite: number; vendeur: string } | Pick<LotDeBois, 'unite' | 'proprietaire' | 'certifie'>;

export function creerBoisCertifie(monde: () => Monde, p: Parametres) {
  const { estCertifiee } = creerCertifications(monde, p);
  const partExigeante = lireNombre(p, 'part_scieries_bots_certifie');

  const exigeDuCertifie = (scierie: Scierie, { lire, graine }: Lecture): boolean =>
    exploitantDe(lire, monde(), scierie) === scierie.id && tirageDUnActeur(`bois_certifie:${scierie.id}`, graine) < partExigeante;

  // Celui qui revend du bois sans certificat à lui en fait perdre la mention (R07-16).
  function gardeLaMention(vendeur: string, contexte: Lecture): boolean {
    if (vendeur === monde().joueur) return entrepriseCertifiee(contexte.lire);
    const revendeuse = monde().scieries.find((s) => s.id === vendeur);
    if (revendeuse === undefined) return botCertifie(monde().negociants.includes(vendeur) ? 'negociant' : 'exploitant');
    return scierieBotCertifieeChaineDeControle(exigeDuCertifie(revendeuse, contexte));
  }

  // Le propriétaire vend le bois de sa forêt avec sa mention.
  function porteLaMention(bois: BoisAVendre, contexte: Lecture): boolean {
    const proprietaire = proprietesActuelles(monde(), contexte.lire<EtatDesForets>('forets')).de(bois.unite);
    const dejaCoupe = 'proprietaire' in bois;
    const vendeur = dejaCoupe ? bois.proprietaire : bois.vendeur;
    const certifie = dejaCoupe ? bois.certifie === true : estCertifiee(bois.unite, proprietaire, contexte);
    return vendeur === proprietaire.id ? certifie : mentionTransmise(certifie, gardeLaMention(vendeur, contexte));
  }

  return {
    exigeDuCertifie,
    porteLaMention,
    accepte: (scierie: Scierie, bois: BoisAVendre, contexte: Lecture): boolean => !exigeDuCertifie(scierie, contexte) || porteLaMention(bois, contexte),

    // Ce qu'elle sciera de ce bois se vendra certifié. D-0365 P2 : le bois venu du dehors, qui ne porte
    // pas de mention, n'est pas contrôlé chez une scierie bot certifiée.
    sciagesCertifies(scierie: Scierie, bois: BoisAVendre | null, contexte: Lecture): boolean {
      if (exploitantDe(contexte.lire, monde(), scierie) !== monde().joueur) return scierieBotCertifieeChaineDeControle(exigeDuCertifie(scierie, contexte));
      return entrepriseCertifiee(contexte.lire) && mentionDuBoisAchete(bois !== null && porteLaMention(bois, contexte), bois === null);
    },
  };
}
