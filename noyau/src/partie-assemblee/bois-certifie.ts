// Les scieries qui n'achètent que du bois rond certifié (U-0138, D-0158 C3, D-0244 P4).
//
// Le jeu ne fixe aucune prime : ces scieries offrent comme les autres, mais seulement sur le bois certifié.

import { mentionTransmise } from '../marche/certification';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { creerCertifications } from './certifications-des-forets';
import { exploitantDe } from './exploitants';
import type { Monde, Scierie } from './monde';
import { tirageDUnActeur } from './ordres';
import { proprietesActuelles, type EtatDesForets } from './proprietes';

export type Lecture = Pick<ContexteDePas, 'lire' | 'jourDeJeu' | 'graine'>;

export function creerBoisCertifie(monde: () => Monde, p: Parametres) {
  const { estCertifiee } = creerCertifications(monde, p);
  const partExigeante = lireNombre(p, 'part_scieries_bots_certifie');

  // Elle a donc elle-même sa chaîne de contrôle. Le joueur, lui, achète ce qu'il veut.
  const exigeDuCertifie = (scierie: Scierie, { lire, graine }: Lecture): boolean =>
    exploitantDe(lire, monde(), scierie) === scierie.id && tirageDUnActeur(`bois_certifie:${scierie.id}`, graine) < partExigeante;

  // Le propriétaire vend le bois de sa forêt avec sa mention. Celui qui le revend la perd s'il n'est pas
  // certifié lui-même (R07-16).
  function porteLaMention({ unite, vendeur }: { unite: number; vendeur: string }, contexte: Lecture): boolean {
    const proprietaire = proprietesActuelles(monde(), contexte.lire<EtatDesForets>('forets')).de(unite);
    const certifiee = estCertifiee(unite, proprietaire, contexte);
    if (vendeur === proprietaire.id) return certifiee;
    const revendeuse = monde().scieries.find((s) => s.id === vendeur);
    return mentionTransmise(certifiee, revendeuse !== undefined && exigeDuCertifie(revendeuse, contexte));
  }

  return {
    exigeDuCertifie,
    accepte: (scierie: Scierie, bois: { unite: number; vendeur: string }, contexte: Lecture): boolean => !exigeDuCertifie(scierie, contexte) || porteLaMention(bois, contexte),
  };
}
