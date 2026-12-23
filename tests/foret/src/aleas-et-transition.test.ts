/**
 * Transition de traitement (D-0233, remplace D-0031), tempête (D-0230), scolytes (D-0231),
 * incendie (D-0232) et gibier (D-0239).
 * Les seuils non sourcés passent en argument avec des valeurs de test ; les valeurs fixées
 * par une décision sont vérifiées dans `Aleas.parametres()`.
 */
import { describe, expect, it } from 'vitest';
import { Aleas, Croissance } from './branchement';
import type { EtatParcelleIrreguliere } from './contrat';
import { volumes } from './fixtures';

function irreguliere(m3ParClasse: number[]): EtatParcelleIrreguliere {
  return { traitement: 'irregulier', groupe: 'feuillus', volumeParClasse: volumes(m3ParClasse), fertilite: 1 };
}

describe('transition de traitement [D-0233]', () => {
  const cible = () => volumes([30, 30, 25, 20, 15, 10, 5]);

  it('une répartition de futaie régulière, loin de la cible jardinée, est « en conversion » (X1)', () => {
    expect(Croissance.enConversion(irreguliere([0, 0, 5, 40, 60, 30, 0]), cible(), 0.15)).toBe(true);
  });

  it('une répartition à la cible n’est plus en conversion (X1)', () => {
    expect(Croissance.enConversion(irreguliere([30, 30, 25, 20, 15, 10, 5]), cible(), 0.15)).toBe(false);
  });

  it('l’écart compte les parts, pas le volume : la cible deux fois plus pleine n’est pas en conversion', () => {
    expect(Croissance.enConversion(irreguliere([60, 60, 50, 40, 30, 20, 10]), cible(), 0.15)).toBe(false);
  });

  it('vers le régulier : une coupe rase fait démarrer le régime régulier, à l’âge 0 (X2)', () => {
    const apres = Croissance.apresUneCoupeVersLeRegulier(irreguliere([30, 30, 25, 20, 15, 10, 5]), 'rase');
    expect(apres.traitement).toBe('regulier');
    expect((apres as { ageJours: number }).ageJours).toBe(0);
  });

  it('la dernière coupe d’une régénération progressive aussi (X2)', () => {
    expect(Croissance.apresUneCoupeVersLeRegulier(irreguliere([30, 30, 25, 20, 15, 10, 5]), 'derniere_coupe_progressive').traitement).toBe('regulier');
  });

  it('une coupe jardinée ou une éclaircie laisse la parcelle irrégulière (X2)', () => {
    expect(Croissance.apresUneCoupeVersLeRegulier(irreguliere([30, 30, 25, 20, 15, 10, 5]), 'jardinage').traitement).toBe('irregulier');
    expect(Croissance.apresUneCoupeVersLeRegulier(irreguliere([30, 30, 25, 20, 15, 10, 5]), 'eclaircie').traitement).toBe('irregulier');
  });
});

describe('tempête [D-0230]', () => {
  it('probabilité d’une tempête majeure par hiver et par région : 0,05 (T1)', () => {
    expect(Aleas.parametres().probabiliteTempeteMajeure).toBe(0.05);
    expect(Aleas.tempeteCetHiver(0.04, 0.05)).toBe(true);
    expect(Aleas.tempeteCetHiver(0.06, 0.05)).toBe(false);
  });

  it('la tempête tombe entre octobre et mars (T1)', () => {
    for (const u of [0, 0.2, 0.5, 0.8, 0.999]) expect([10, 11, 12, 1, 2, 3]).toContain(Aleas.moisDeLaTempete(u));
  });

  it('« tiré entre » se lit comme une loi uniforme : le milieu du tirage donne le milieu de l’intervalle (D-0241 R10)', () => {
    expect(Aleas.directionDuCouloir(0.5)).toBeCloseTo(22.5, 9);
  });

  it('le couloir va d’ouest en est ou du sud-ouest au nord-est (T2)', () => {
    for (const u of [0, 0.5, 0.999]) {
      const d = Aleas.directionDuCouloir(u);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(45);
    }
  });

  it('dégâts lourds au cœur (40 % de la zone touchée), légers sur les bords, rien hors du couloir (T2, D-0214)', () => {
    expect(Aleas.degatsDansLeCouloir(0.1)).toBe('lourds');
    expect(Aleas.degatsDansLeCouloir(0.39)).toBe('lourds');
    expect(Aleas.degatsDansLeCouloir(0.41)).toBe('legers');
    expect(Aleas.degatsDansLeCouloir(0.99)).toBe('legers');
    expect(Aleas.degatsDansLeCouloir(1.2)).toBe('aucun');
  });

  it('sensibilité au vent par essence (T3)', () => {
    const s = Aleas.parametres().sensibiliteVent;
    expect([s.epicea, s.pin_maritime, s.peupliers]).toEqual([1, 1, 1]);
    expect([s.douglas, s.autres_pins]).toEqual([0.8, 0.8]);
    expect(s.hetre).toBe(0.7);
    expect([s.sapin, s.meleze]).toEqual([0.5, 0.5]);
    expect([s.chenes, s.frene, s.charme, s.autres_feuillus]).toEqual([0.4, 0.4, 0.4, 0.4]);
  });

  it('facteur de sol : 1,5 superficiel, 1,5 engorgé en hiver, 2 les deux, 1 sinon (T3)', () => {
    expect(Aleas.facteurSol({ superficiel: true, engorgeEnHiver: false })).toBe(1.5);
    expect(Aleas.facteurSol({ superficiel: false, engorgeEnHiver: true })).toBe(1.5);
    expect(Aleas.facteurSol({ superficiel: true, engorgeEnHiver: true })).toBe(2);
    expect(Aleas.facteurSol({ superficiel: false, engorgeEnHiver: false })).toBe(1);
  });

  it('part selon la hauteur : 0,05 sous le seuil, 0,3 jusqu’à 25 m, 0,6 au-delà (D-0248 P3)', () => {
    expect(Aleas.partSelonLaHauteur(12, 'resineux')).toBe(0.05);
    expect(Aleas.partSelonLaHauteur(18, 'resineux')).toBe(0.3);
    expect(Aleas.partSelonLaHauteur(25, 'resineux')).toBe(0.3);
    expect(Aleas.partSelonLaHauteur(30, 'resineux')).toBe(0.6);
  });

  it('le seuil est plus haut pour les feuillus : 20 m au lieu de 15 (D-0248 P3, S-0296)', () => {
    expect(Aleas.partSelonLaHauteur(18, 'feuillus')).toBe(0.05);
    expect(Aleas.partSelonLaHauteur(22, 'feuillus')).toBe(0.3);
  });

  it('exposition à l’ouest (225 à 315°) : × 1,3 ; ailleurs ou en plaine sans pente : × 1 (D-0291)', () => {
    expect(Aleas.facteurExposition(270)).toBe(1.3);
    expect(Aleas.facteurExposition(250)).toBe(1.3);
    expect(Aleas.facteurExposition(90)).toBe(1);
    expect(Aleas.facteurExposition(null)).toBe(1);
  });

  it('part abattue = part selon la hauteur × sensibilité × sol, jamais plus que tout (T3)', () => {
    expect(Aleas.partAbattue(0.3, 0.8, 1.5)).toBeCloseTo(0.36, 12);
    expect(Aleas.partAbattue(0.6, 1, 2)).toBe(1);
  });
});

describe('scolytes [D-0231]', () => {
  it('épicéa : attaqué debout en épidémie, pas debout hors épidémie (S1)', () => {
    expect(Aleas.peutEtreAttaquee('epicea', { chablis: false, epidemie: true, anneeSeche: false })).toBe(true);
    expect(Aleas.peutEtreAttaquee('epicea', { chablis: false, epidemie: false, anneeSeche: false })).toBe(false);
  });

  it('sapin : seulement les années de sécheresse (S1)', () => {
    expect(Aleas.peutEtreAttaquee('sapin', { chablis: false, epidemie: true, anneeSeche: false })).toBe(false);
    expect(Aleas.peutEtreAttaquee('sapin', { chablis: false, epidemie: true, anneeSeche: true })).toBe(true);
  });

  it('pins : seulement sur chablis (S1)', () => {
    expect(Aleas.peutEtreAttaquee('pin', { chablis: false, epidemie: true, anneeSeche: true })).toBe(false);
    expect(Aleas.peutEtreAttaquee('pin', { chablis: true, epidemie: false, anneeSeche: false })).toBe(true);
  });

  const base = { printempsDepuisLaTempete: null, chablisEpiceaRestesM3Ha: 0, seuilChablis: 5, zClimatiqueDeLEte: 0, seuilSecheresse: -1 }; // D-0291 : 5 m³/ha, z = −1

  it('bascule au deuxième printemps après une tempête si les chablis d’épicéa restés dépassent le seuil (S2)', () => {
    expect(Aleas.basculeEnEpidemie({ ...base, printempsDepuisLaTempete: 2, chablisEpiceaRestesM3Ha: 15 })).toBe(true);
    expect(Aleas.basculeEnEpidemie({ ...base, printempsDepuisLaTempete: 1, chablisEpiceaRestesM3Ha: 15 })).toBe(false);
    expect(Aleas.basculeEnEpidemie({ ...base, printempsDepuisLaTempete: 2, chablisEpiceaRestesM3Ha: 5 })).toBe(false); // au seuil : ne dépasse pas
    expect(Aleas.basculeEnEpidemie({ ...base, printempsDepuisLaTempete: 2, chablisEpiceaRestesM3Ha: 6 })).toBe(true);
  });

  it('bascule aussi après un été sec, quand le z de la région passe sous le seuil (S2)', () => {
    expect(Aleas.basculeEnEpidemie({ ...base, zClimatiqueDeLEte: -2 })).toBe(true);
    expect(Aleas.basculeEnEpidemie({ ...base, zClimatiqueDeLEte: -1 })).toBe(false); // au seuil : ne tombe pas dessous
    expect(Aleas.basculeEnEpidemie({ ...base, zClimatiqueDeLEte: -1.2 })).toBe(true);
  });

  it('part d’épicéa tuée : 2 %, puis 7 %, puis 9 % ; × 1,5 un été chaud (S3)', () => {
    const p = Aleas.parametres();
    expect(p.partEpiceaTueeParAnnee.slice(0, 3)).toEqual([0.02, 0.07, 0.09]);
    expect(p.facteurEteChaud).toBe(1.5);
    expect(Aleas.partEpiceaTuee(1, false, p)).toBeCloseTo(0.02, 12);
    expect(Aleas.partEpiceaTuee(3, false, p)).toBeCloseTo(0.09, 12);
    expect(Aleas.partEpiceaTuee(2, true, p)).toBeCloseTo(0.105, 12);
  });

  it('après la 3e année, 9 % par an jusqu’à la retombée (D-0241 R9)', () => {
    const p = Aleas.parametres();
    expect(Aleas.partEpiceaTuee(4, false, p)).toBeCloseTo(0.09, 12);
    expect(Aleas.partEpiceaTuee(7, false, p)).toBeCloseTo(0.09, 12);
  });

  it('sortir 80 % des arbres attaqués avant l’envol de fin avril évite un nouveau foyer (S4)', () => {
    expect(Aleas.parametres().partSortiePourProteger).toBe(0.8);
    expect(Aleas.creeUnFoyer(0.8, true)).toBe(false);
    expect(Aleas.creeUnFoyer(0.79, true)).toBe(true);
    expect(Aleas.creeUnFoyer(1, false)).toBe(true);
  });

  it('l’épidémie retombe après deux étés calmes de suite (S5)', () => {
    expect(Aleas.epidemieRetombe(1)).toBe(false);
    expect(Aleas.epidemieRetombe(2)).toBe(true);
  });
});

describe('incendie [D-0232]', () => {
  it('cinq causes de départ : travaux, infrastructures, interface habitat-forêt, malveillance, foudre (I1 bis)', () => {
    expect([...Aleas.causesDeDepart()].sort()).toEqual(['foudre', 'infrastructures', 'interface_habitat_foret', 'malveillance', 'travaux']);
  });

  it('la chance de départ est proportionnelle au danger du jour (I1 bis)', () => {
    expect(Aleas.chanceDeDepart(0.001, 3)).toBeCloseTo(3 * Aleas.chanceDeDepart(0.001, 1), 12);
  });

  it('classes de végétation : garrigue très élevée, pin maritime élevée, taillis de chêne vert moyenne, chêne pubescent faible (I1 ter)', () => {
    expect(Aleas.classeDuType('garrigue')).toBe('tres_elevee');
    expect(Aleas.classeDuType('lande')).toBe('tres_elevee');
    expect(Aleas.classeDuType('pin_maritime')).toBe('elevee');
    expect(Aleas.classeDuType('taillis_chene_vert')).toBe('moyenne');
    expect(Aleas.classeDuType('chene_pubescent')).toBe('faible');
  });

  const nu = { sousBoisDeLande: false, debroussaillee: false, anneesDepuisEclaircie: null };

  it('valeur par classe : très élevée 1, élevée 0,7, moyenne 0,4, faible 0,15 (D-0241 R1)', () => {
    expect(Aleas.inflammabilite('garrigue', nu)).toBeCloseTo(1, 12);
    expect(Aleas.inflammabilite('pin_maritime', nu)).toBeCloseTo(0.7, 12);
    expect(Aleas.inflammabilite('taillis_chene_vert', nu)).toBeCloseTo(0.4, 12);
    expect(Aleas.inflammabilite('chene_pubescent', nu)).toBeCloseTo(0.15, 12);
    expect(Aleas.combustibilite('pin_maritime', nu)).toBeCloseTo(0.7, 12);
  });

  it('lande × 1,5, débroussaillé × 0,6, éclairci depuis moins de 5 ans × 0,8 (I1 ter, D-0241 R1)', () => {
    expect(Aleas.inflammabilite('pin_maritime', { ...nu, sousBoisDeLande: true })).toBeCloseTo(1.05, 12);
    expect(Aleas.inflammabilite('pin_maritime', { ...nu, debroussaillee: true })).toBeCloseTo(0.42, 12);
    expect(Aleas.inflammabilite('pin_maritime', { ...nu, anneesDepuisEclaircie: 3 })).toBeCloseTo(0.56, 12);
    expect(Aleas.combustibilite('pin_maritime', { ...nu, sousBoisDeLande: true, debroussaillee: true })).toBeCloseTo(0.63, 12);
  });

  it('une éclaircie de 5 ans ou plus ne réduit plus rien (D-0241 R1)', () => {
    expect(Aleas.inflammabilite('pin_maritime', { ...nu, anneesDepuisEclaircie: 5 })).toBeCloseTo(0.7, 12);
  });

  it('chance d’arrêt : route 0,5, piste DFCI 0,6, pare-feu 0,8, autre piste 0,3 (I3, D-0241 R2)', () => {
    expect(Aleas.chanceDArret('route', false)).toBeCloseTo(0.5, 12);
    expect(Aleas.chanceDArret('piste_dfci', false)).toBeCloseTo(0.6, 12);
    expect(Aleas.chanceDArret('pare_feu', false)).toBeCloseTo(0.8, 12);
    expect(Aleas.chanceDArret('autre_piste', false)).toBeCloseTo(0.3, 12);
  });

  it('massif équipé DFCI : × 1,5, au plus 1 (D-0241 R2)', () => {
    expect(Aleas.chanceDArret('autre_piste', true)).toBeCloseTo(0.45, 12);
    expect(Aleas.chanceDArret('pare_feu', true)).toBe(1);
  });

  it('faible intensité : 1 − 0,7 × (1 − effet × préparation) ; 30 % sans préparation, plus avec (I4, D-0241 R3)', () => {
    expect(Aleas.partFaibleIntensite(0, 0.5)).toBeCloseTo(0.3, 12);
    expect(Aleas.partFaibleIntensite(1, 0.5)).toBeCloseTo(0.65, 12);
  });
});

describe('gibier [D-0239]', () => {
  it('taux d’abroutissement 5 %, 15 %, 30 % ; appétence 1 pour feuillus et sapin, 0,5 pour douglas, épicéa et pins (G1)', () => {
    const p = Aleas.parametres();
    expect(p.tauxAbroutissement).toEqual({ faible: 0.05, moyenne: 0.15, forte: 0.3 });
    expect([p.appetence.feuillus, p.appetence.sapin]).toEqual([1, 1]);
    expect([p.appetence.douglas, p.appetence.epicea, p.appetence.pins]).toEqual([0.5, 0.5, 0.5]);
    expect(p.facteurRegenerationNaturelle).toBe(0.5);
  });

  it('part abroutie = taux selon la pression × appétence ; moitié moins en régénération naturelle (G1)', () => {
    const p = Aleas.parametres();
    expect(Aleas.partAbroutie('forte', 'feuillus', false, false, p)).toBeCloseTo(0.3, 12);
    expect(Aleas.partAbroutie('moyenne', 'douglas', false, false, p)).toBeCloseTo(0.075, 12);
    expect(Aleas.partAbroutie('forte', 'feuillus', true, false, p)).toBeCloseTo(0.15, 12);
  });

  it('un plant protégé n’est pas abrouti (G4)', () => {
    expect(Aleas.partAbroutie('forte', 'feuillus', false, true, Aleas.parametres())).toBe(0);
  });

  it('chaque année d’abroutissement retarde d’un an la sortie d’atteinte (G1)', () => {
    expect(Aleas.ageDeSortieDAtteinte(7, 2)).toBe(9);
  });

  it('sous le seuil de réussite, la plantation échoue et doit être refaite (G2)', () => {
    expect(Aleas.plantationEchoue(800, 1000)).toBe(true);
    expect(Aleas.plantationEchoue(1000, 1000)).toBe(false);
  });

  it('le cerf écorce seulement en pression forte (G3)', () => {
    expect(Aleas.ecorcage('forte')).toBe(true);
    expect(Aleas.ecorcage('moyenne')).toBe(false);
  });

  it('clôture : 4 380 €/ha sous 4 ha, 3 070 de 4 à 10 ha, 2 020 au-delà, sans interpolation (G4, D-0241 R4)', () => {
    expect(Aleas.coutClotureParHa(3)).toBe(4380);
    expect(Aleas.coutClotureParHa(4)).toBe(3070);
    expect(Aleas.coutClotureParHa(7)).toBe(3070);
    expect(Aleas.coutClotureParHa(10)).toBe(3070);
    expect(Aleas.coutClotureParHa(12)).toBe(2020);
  });

  it('protections individuelles : 3 003, 2 856 et 2 693 €/ha selon les mêmes paliers (G4, D-0241 R4)', () => {
    expect(Aleas.coutProtectionsIndividuellesParHa(2)).toBe(3003);
    expect(Aleas.coutProtectionsIndividuellesParHa(6)).toBe(2856);
    expect(Aleas.coutProtectionsIndividuellesParHa(20)).toBe(2693);
  });

  it('en irrégulier, le recrutement est × (1 − part abroutie), l’accroissement du capital ne change pas (G5, D-0241 R5)', () => {
    const e = Aleas.effetSurLIrregulier(0.3);
    expect(e.facteurRecrutement).toBeCloseTo(0.7, 12);
    expect(e.facteurAccroissement).toBe(1);
  });
});
