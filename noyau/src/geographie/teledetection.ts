// Télédétection publique et service payant (R18-07, D-0194).

// La carte publique montre un dépérissement après delai_carte_publique_deperissement jours.
export function visibleSurLaCartePublique(jourDApparition: number, jour: number, delaiJours: number): boolean {
  return jour >= jourDApparition + delaiJours;
}

// Le service payant le détecte avance_detection_jours plus tôt, sur les unités de l'abonné seulement.
export function detecteParLeService(
  jourDApparition: number,
  jour: number,
  delaiPublicJours: number,
  avanceJours: number,
  uniteAbonnee: boolean,
): boolean {
  return uniteAbonnee && jour >= jourDApparition + delaiPublicJours - avanceJours;
}

// Un relevé LiDAR réduit l'erreur d'estimation d'un lot de reduction_erreur_estimation.
export function ecartTypeAvecLidar(ecartTypeEstimation: number, reductionErreur: number): number {
  return ecartTypeEstimation * (1 - reductionErreur);
}
