// Bois mort d'une parcelle, en deux stocks : sur pied et au sol (R03-12, D-0227 F2).

import { exponentielle } from '../calcul/fonctions';
import type { VolumeParHa } from './grandeurs';

export interface BoisMort {
  surPied: VolumeParHa;
  auSol: VolumeParHa;
}

export interface ApportsDeBoisMort {
  mortalite: VolumeParHa;
  chablisNonExploites: VolumeParHa;
  remanents: VolumeParHa;
}

export interface ParametresBoisMort {
  // taux_chute_bois_mort : part du sur-pied qui tombe au sol dans l'année.
  tauxChute: number;
  // k de l'essence : taux de décomposition annuel.
  k: number;
}

// D-0227 F2 : la mortalité entre sur pied ; les chablis non exploités et les
// rémanents entrent au sol ; une part du sur-pied tombe ; puis les deux stocks
// se décomposent en exponentielle négative. Volumes en unités entières : la
// chute déplace un volume sans en perdre.
export function uneAnnee(stock: BoisMort, apports: ApportsDeBoisMort, p: ParametresBoisMort): BoisMort {
  if (!Number.isFinite(p.tauxChute) || p.tauxChute < 0 || p.tauxChute > 1) {
    throw new RangeError(`taux de chute du bois mort refusé : ${p.tauxChute}`);
  }
  if (!Number.isFinite(p.k) || p.k < 0) throw new RangeError(`taux de décomposition refusé : ${p.k}`);
  const surPiedAvantChute = stock.surPied + apports.mortalite;
  const chute = Math.round(surPiedAvantChute * p.tauxChute);
  const surPied = surPiedAvantChute - chute;
  const auSol = stock.auSol + apports.chablisNonExploites + apports.remanents + chute;
  const resteApresDecomposition = exponentielle(-p.k);
  return {
    surPied: Math.round(surPied * resteApresDecomposition),
    auSol: Math.round(auSol * resteApresDecomposition),
  };
}
