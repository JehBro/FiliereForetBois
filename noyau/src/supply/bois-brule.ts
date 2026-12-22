// Bois brûlé (D-0218 B3, B5, remplaçant D-0212 F6).
//
// B3 : les fentes de séchage déclassent les sciages d'un arbre mort sur pied après
// `delai_fentes`. B5 : une tige survivante ne se dégrade pas tant qu'elle vit ; un
// propriétaire bot récolte toute la parcelle dès que la part de tiges tuées dépasse
// `seuil_recolte_totale_brule` (le joueur reste libre).

export function recolteTotale(partDeTigesTuees: number, seuilRecolteTotaleBrule: number): boolean {
  return partDeTigesTuees > seuilRecolteTotaleBrule;
}

export function fentesApparues(mortSurPiedDepuis: number, jour: number, delaiFentesJours: number): boolean {
  return jour - mortSurPiedDepuis >= delaiFentesJours;
}

export function seDegrade(tige: { vivante: boolean; morteSurPied: boolean }): boolean {
  return !tige.vivante;
}
