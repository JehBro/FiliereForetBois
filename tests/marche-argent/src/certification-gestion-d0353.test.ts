/** Certification, gestion pour autrui, réunion de peuplements (D-0353). Paramètres 2026-12-28.16. */
import { describe, expect, it } from 'vitest';
import { Certification, Forets } from './branchement';
import { verifierRefus } from './fixtures';

const table = { general: 5, montagne: 2, taillis_peupleraie_plantation_resineuse: 10 };

describe('Certification [D-0353 P2]', () => {
  it('coupe rase : 5 ha en général, 2 ha en montagne, 10 ha pour taillis, peupleraies et plantations résineuses', () => {
    expect(Certification.surfaceMaxCoupeRaseCertifiee('general', table)).toBe(5);
    expect(Certification.surfaceMaxCoupeRaseCertifiee('montagne', table)).toBe(2);
    expect(Certification.surfaceMaxCoupeRaseCertifiee('taillis_peupleraie_plantation_resineuse', table)).toBe(10);
  });

  it('le seuil le plus strict l’emporte : plantation résineuse en montagne, 2 ha [précision]', () => {
    expect(Certification.surfaceMaxCoupeRasePourUneForet(true, true, table)).toBe(2);
    expect(Certification.surfaceMaxCoupeRasePourUneForet(false, true, table)).toBe(10);
    expect(Certification.surfaceMaxCoupeRasePourUneForet(false, false, table)).toBe(5);
  });

  it('une coupe sanitaire ne compte pas', () => {
    expect(Certification.compteDansLaLimiteDeCoupeRase(true)).toBe(false);
    expect(Certification.compteDansLaLimiteDeCoupeRase(false)).toBe(true);
  });

  it('une infraction suspend la certification un an', () => {
    expect(Certification.certificationSuspendue(0.5, 1)).toBe(true);
    expect(Certification.certificationSuspendue(1.5, 1)).toBe(false);
  });
});

describe('Gestion pour autrui [D-0353 P4, D-0361 P1]', () => {
  it('le contrat permet de couper la pousse de toute sa durée : 320 m³ par an sur 5 ans = 1 600 m³ [D-0361 P1]', () => {
    expect(Forets.volumeMaxDuContratDeGestion(320, 5)).toBe(1_600);
  });

  it('un A1 ou A2 qui ne gère pas lui-même publie une offre avec 5 % de chance par an', () => {
    expect(Forets.publieUneOffreDeGestion('A1', false, 0.03, 0.05, true)).toBe(true);
    expect(Forets.publieUneOffreDeGestion('A2', false, 0.08, 0.05, true)).toBe(false);
  });

  it('celui qui gère lui-même, ou un A3, A4, n’en publie pas', () => {
    expect(Forets.publieUneOffreDeGestion('A1', true, 0.01, 0.05, true)).toBe(false);
    expect(Forets.publieUneOffreDeGestion('A3', false, 0.01, 0.05, true)).toBe(false);
  });

  it('pas d’offre si aucune coupe n’est possible dans le volume du contrat [D-0361 P1]', () => {
    expect(Forets.publieUneOffreDeGestion('A1', false, 0.01, 0.05, false)).toBe(false);
  });
});

describe('Réunir deux peuplements [D-0353 P5]', () => {
  it('même type : âge moyen pondéré par la surface, 30 ans sur 3 ha et 50 ans sur 1 ha → 35 ans sur 4 ha', () => {
    expect(Forets.reunirDeuxPeuplements({ type: 'futaie_reguliere_resineuse', ageAns: 30, surfaceHa: 3 }, { type: 'futaie_reguliere_resineuse', ageAns: 50, surfaceHa: 1 })).toEqual({
      type: 'futaie_reguliere_resineuse',
      ageAns: 35,
      surfaceHa: 4,
    });
  });

  it('deux types différents ne se réunissent pas', () => {
    verifierRefus(() => Forets.reunirDeuxPeuplements({ type: 'futaie_reguliere_resineuse', ageAns: 30, surfaceHa: 3 }, { type: 'taillis', ageAns: 20, surfaceHa: 1 }));
  });
});

describe('Gestionnaire bot de la forêt du joueur [D-0361 P4]', () => {
  it('coupe comme un propriétaire bot de même taille, dans la limite fixée par le joueur', () => {
    expect(Forets.volumeCoupeParLeGestionnaireBot(800, 500)).toBe(500);
    expect(Forets.volumeCoupeParLeGestionnaireBot(300, 500)).toBe(300);
  });

  it('accepte toute offre d’au moins 8 % des ventes', () => {
    expect(Forets.gestionnaireBotAccepte(0.08, 0.08)).toBe(true);
    expect(Forets.gestionnaireBotAccepte(0.1, 0.08)).toBe(true);
    expect(Forets.gestionnaireBotAccepte(0.07, 0.08)).toBe(false);
  });
});

describe('Redécoupage : essences et volumes au prorata de la surface [D-0361 P5]', () => {
  it('3 ha à 200 m³/ha et 1 ha à 400 m³/ha → 250 m³/ha', () => {
    const r = Forets.reunirEssencesEtVolumes({ surfaceHa: 3, volumeM3Ha: 200, essences: { epicea: 1 } }, { surfaceHa: 1, volumeM3Ha: 400, essences: { epicea: 1 } });
    expect(r.volumeM3Ha).toBeCloseTo(250, 9);
  });

  it('essences pondérées par le volume : 3 ha d’épicéa à 200 m³/ha et 1 ha de chêne à 400 m³/ha → 60 % d’épicéa, 40 % de chêne (précision)', () => {
    const r = Forets.reunirEssencesEtVolumes({ surfaceHa: 3, volumeM3Ha: 200, essences: { epicea: 1 } }, { surfaceHa: 1, volumeM3Ha: 400, essences: { chene: 1 } });
    expect(r.volumeM3Ha).toBeCloseTo(250, 9);
    expect(r.essences.epicea).toBeCloseTo(0.6, 9);
    expect(r.essences.chene).toBeCloseTo(0.4, 9);
  });
});

describe('Chaîne de contrôle [D-0365]', () => {
  const bareme = [
    { ca_min_meur: 0, ca_max_meur: 0.5, base_eur: 200, variable_eur_par_meur: 0 },
    { ca_min_meur: 0.5, ca_max_meur: 2.5, base_eur: 200, variable_eur_par_meur: 400 },
    { ca_min_meur: 2.5, ca_max_meur: 62.5, base_eur: 1000, variable_eur_par_meur: 75 },
  ];

  it('cotisation = base + (CA − début de tranche) × part variable : 1 M€ → 200 + 0,5 × 400 = 400 € ; 10 M€ → 1 000 + 7,5 × 75 = 1 562,50 € [P1]', () => {
    expect(Certification.cotisationChaineDeControle(300_000, bareme)).toBe(20_000);
    expect(Certification.cotisationChaineDeControle(1_000_000, bareme)).toBe(40_000);
    expect(Certification.cotisationChaineDeControle(10_000_000, bareme)).toBe(156_250);
  });

  it('une scierie bot qui n’achète que du certifié est certifiée [P2]', () => {
    expect(Certification.scierieBotCertifieeChaineDeControle(true)).toBe(true);
    expect(Certification.scierieBotCertifieeChaineDeControle(false)).toBe(false);
  });

  it('un exploitant ou un négociant peut se certifier, et garde alors la mention en revendant [P3]', () => {
    expect(Certification.peutSeCertifierEnChaineDeControle('exploitant')).toBe(true);
    expect(Certification.peutSeCertifierEnChaineDeControle('negociant')).toBe(true);
    expect(Certification.peutSeCertifierEnChaineDeControle('scierie')).toBe(true);
    expect(Certification.mentionTransmise(true, true)).toBe(true);
    expect(Certification.mentionTransmise(true, false)).toBe(false);
  });

  it('la demande certifiée est servie par toutes les scieries certifiées, celles du joueur comprises [P4]', () => {
    expect(Certification.sertLaDemandeCertifiee(true, true)).toBe(true);
    expect(Certification.sertLaDemandeCertifiee(true, false)).toBe(true);
    expect(Certification.sertLaDemandeCertifiee(false, true)).toBe(false);
  });
});

describe('Chaîne de contrôle, précisions [D-0368 P1, P3, P4]', () => {
  it('coût annuel = cotisation + audit de 1 500 € [P1]', () => {
    expect(Certification.coutAnnuelDeLaChaineDeControle(40_000, 150_000)).toBe(190_000);
  });

  it('chiffre d’affaires compté : douze derniers mois, sans les coupes sur pied [P3]', () => {
    const ventes = [
      { montant: 100_000, coupeSurPied: false, ilYAMois: 2 },
      { montant: 50_000, coupeSurPied: true, ilYAMois: 3 },
      { montant: 70_000, coupeSurPied: false, ilYAMois: 14 },
    ];
    expect(Certification.chiffreDAffairesCompte(ventes)).toBe(100_000);
  });

  it('le bois acheté hors du bassin ne porte pas la mention [P3]', () => {
    expect(Certification.mentionDuBoisAchete(true, true)).toBe(false);
    expect(Certification.mentionDuBoisAchete(true, false)).toBe(true);
  });

  it('un sciage certifié sert aussi une commande ordinaire, pas l’inverse [P3]', () => {
    expect(Certification.peutServirLaCommande(true, false)).toBe(true);
    expect(Certification.peutServirLaCommande(false, true)).toBe(false);
  });

  it('aucun exploitant ni négociant bot certifié pour janvier [P4]', () => {
    expect(Certification.botCertifie('exploitant')).toBe(false);
    expect(Certification.botCertifie('negociant')).toBe(false);
  });
});
