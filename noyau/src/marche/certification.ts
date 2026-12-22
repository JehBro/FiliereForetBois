// Certification et chaîne de contrôle (R07-16).

// La mention « certifié » ne passe à l'acheteur que s'il est certifié en chaîne de contrôle.
export function mentionTransmise(lotCertifie: boolean, acheteurCertifieChaineDeControle: boolean): boolean {
  return lotCertifie && acheteurCertifieChaineDeControle;
}
