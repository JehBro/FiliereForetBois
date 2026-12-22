/**
 * Règles décidées restées sans test, trouvées par la revue de couverture du 2026-12-22.
 * SP-08 R08-01, R08-04, R08-21 ; SP-09 R09-03, R09-04, R09-10, R09-11 ; SP-07 R07-16 ; SP-10 R10-05 ; SP-18 R18-07.
 * Les montants et taux sont des valeurs de test.
 */
import { describe, expect, it } from 'vitest';
import { Actifs, Cartes, Certification, Etat, Teledetection } from './branchement';
import { euros } from './fixtures';

describe('aide au renouvellement [R08-21]', () => {
  const P = { tauxAide: 0.4, bonusCertification: 0.1, delaiAnnees: 3 };

  it('elle couvre 40 % des travaux', () => {
    expect(Etat.aideAuRenouvellement(euros(10_000), false, 2, P)).toBe(euros(4_000));
  });

  it('une forêt certifiée touche le bonus : 40 % + 10 %', () => {
    expect(Etat.aideAuRenouvellement(euros(10_000), true, 2, P)).toBe(euros(5_000));
  });

  it('travaux finis en 3 ans tout juste : l’aide est due', () => {
    expect(Etat.aideAuRenouvellement(euros(10_000), false, 3, P)).toBe(euros(4_000));
  });

  it('travaux non finis dans les 3 ans, ou jamais finis : l’aide est retirée', () => {
    expect(Etat.aideAuRenouvellement(euros(10_000), false, 4, P)).toBe(0);
    expect(Etat.aideAuRenouvellement(euros(10_000), false, null, P)).toBe(0);
  });
});

describe('DFCI, forêts de protection, vol, gibier [R09-03, R09-04, R09-10, R09-11]', () => {
  it('cotisation DFCI : par hectare et par an, en zone à risque seulement', () => {
    expect(Etat.cotisationDFCI(40, true, euros(2.5))).toBe(euros(100));
    expect(Etat.cotisationDFCI(40, false, euros(2.5))).toBe(0);
  });

  it('une forêt de protection n’est pas achetable ; une forêt ordinaire l’est', () => {
    expect(Etat.achetable({ protection: true })).toBe(false);
    expect(Etat.achetable({ protection: false })).toBe(true);
  });

  const PV = { probabiliteVol: 0.02, reductionSurveillance: 0.5 };

  it('aucune protection contre le vol en forêt : la surveillance n’y change rien', () => {
    expect(Etat.probabiliteDeVol('foret', true, PV)).toBeCloseTo(Etat.probabiliteDeVol('foret', false, PV), 12);
  });

  it('sur un dépôt, la surveillance payante réduit le risque', () => {
    expect(Etat.probabiliteDeVol('depot', true, PV)).toBeLessThan(Etat.probabiliteDeVol('depot', false, PV));
  });

  it('location de chasse : par hectare', () => {
    expect(Etat.locationDeChasse(30, euros(15))).toBe(euros(450));
  });

  it('plus la pression du gibier est forte, moins la régénération réussit', () => {
    const r = (p: 'faible' | 'moyenne' | 'forte') => Etat.reussiteDeLaRegeneration(p, false);
    expect(r('forte')).toBeLessThan(r('moyenne'));
    expect(r('moyenne')).toBeLessThan(r('faible'));
  });

  it('des protections améliorent la réussite sous forte pression', () => {
    expect(Etat.reussiteDeLaRegeneration('forte', true)).toBeGreaterThan(Etat.reussiteDeLaRegeneration('forte', false));
  });
});

describe('télédétection publique et payante [R18-07, D-0194]', () => {
  it('la carte publique montre un dépérissement après son délai', () => {
    expect(Teledetection.visibleSurLaCartePublique(100, 129, 30)).toBe(false);
    expect(Teledetection.visibleSurLaCartePublique(100, 130, 30)).toBe(true);
  });

  it('le service payant le détecte plus tôt, sur les unités de l’abonné', () => {
    expect(Teledetection.detecteParLeService(100, 110, 30, 20, true)).toBe(true);
    expect(Teledetection.detecteParLeService(100, 109, 30, 20, true)).toBe(false);
  });

  it('pas sur les unités d’un autre : celles-là attendent la carte publique', () => {
    expect(Teledetection.detecteParLeService(100, 110, 30, 20, false)).toBe(false);
  });

  it('un relevé LiDAR réduit l’erreur d’estimation : 10 % réduit de moitié donne 5 %', () => {
    expect(Teledetection.ecartTypeAvecLidar(0.1, 0.5)).toBeCloseTo(0.05, 12);
  });
});

describe('cartes : gain quotidien à la connexion [R10-02, R10-05]', () => {
  it('première connexion du jour : `cartes_par_jour` cartes', () => {
    expect(Cartes.gainALaConnexion(9, 10, 2)).toBe(2);
    expect(Cartes.gainALaConnexion(null, 10, 2)).toBe(2);
  });

  it('une deuxième connexion le même jour ne rapporte rien', () => {
    expect(Cartes.gainALaConnexion(10, 10, 2)).toBe(0);
  });

  it('les jours d’absence ne sont pas rattrapés : 5 jours d’absence donnent le gain d’un seul jour (D-0237 K1)', () => {
    expect(Cartes.gainALaConnexion(5, 10, 2)).toBe(2);
  });
});

describe('chaîne de contrôle [R07-16]', () => {
  it('la mention « certifié » ne passe qu’à un acheteur certifié en chaîne de contrôle', () => {
    expect(Certification.mentionTransmise(true, true)).toBe(true);
    expect(Certification.mentionTransmise(true, false)).toBe(false);
    expect(Certification.mentionTransmise(false, true)).toBe(false);
  });
});

describe('départ du joueur et entretien [R08-01, R08-04]', () => {
  it('le joueur démarre sans aucun actif, avec son crédit initial', () => {
    expect(Actifs.departDuJoueur(euros(50_000))).toEqual({ tresorerie: euros(50_000), actifs: [] });
  });

  it('chaque actif coûte son entretien fixe ; la période coûte leur somme', () => {
    expect(Actifs.entretienDeLaPeriode([{ entretienParPeriode: euros(300) }, { entretienParPeriode: euros(1_200) }])).toBe(euros(1_500));
    expect(Actifs.entretienDeLaPeriode([])).toBe(0);
  });
});
