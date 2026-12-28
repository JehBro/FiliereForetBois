import { describe, expect, it } from 'vitest';
import { consignesParDefaut } from '../../../noyau/src/supply/consignes';
import { consignesActives, risquesDeLAbsence, type AvantDePartir } from './avant-de-partir';
import { nomDuFichier, phraseDeLaSuppression, tailleRangee } from './compte';
import type { ConsignesDuJoueur } from './consignes';
import type { Finances } from './finances';
import { phraseDeLAbsence, phraseDuTemps, vitesseEnClair, vitessesProposees } from './temps';

const espacesSimples = (texte: string) => texte.replace(/\s/g, ' ');
const JOUR = { annee: 2, mois: 3, jourDuMois: 4 };
const AVANT: AvantDePartir = { vitesses: { connecte: 1, absence: 1, minimumAbsence: 0, maximum: 10 }, bois: [], parcellesAvecDuBoisAuSol: [], scieries: [] };
const FINANCES = { aVenir: [], disponibleCentimes: 100_000, emprunts: { impayeCentimes: 0, saisieLe: null } } as unknown as Finances;
const parDefaut = consignesParDefaut({ version: 'essai', valeurs: { stock_hiver_defaut_semaines: 4, mois_debut_stock_hiver: 11 } });
const joueur = (metiers: ConsignesDuJoueur['metiers']) => ({ consignes: parDefaut, parDefaut, metiers }) as unknown as ConsignesDuJoueur;

describe('avant de partir (V11)', () => {
  it('sans affaire en cours, aucun risque', () => {
    expect(risquesDeLAbsence(AVANT, FINANCES)).toEqual([]);
  });

  it('les paiements à venir disent si la caisse n\'y suffit pas', () => {
    const paiement = (montantCentimes: number) => ({ jour: JOUR, jusquAu: null, poste: 'impots', unite: null, montantCentimes });
    const risque = (montant: number) => risquesDeLAbsence(AVANT, { ...FINANCES, aVenir: [paiement(9_999), paiement(-montant)] } as unknown as Finances)[0].texte;
    expect(espacesSimples(risque(50_000))).toContain('500 € à payer');
    expect(risque(50_000)).not.toContain('n’y suffira pas');
    expect(risque(150_000)).toContain('n’y suffira pas');
  });

  it('un bois qui attend dit son délai et ce qui est déjà déclassé', () => {
    const [bord, parc, rupture] = risquesDeLAbsence({
      ...AVANT,
      bois: [
        { essence: 'epicea', lieu: 'bord_de_route', volumeM3: 120, declasseM3: 0, surPisteM3: 0, joursAvantPerte: 12, unite: 3 },
        { essence: 'chene', lieu: 'parc', volumeM3: 40, declasseM3: 40, surPisteM3: 0, joursAvantPerte: null, unite: null },
      ],
      scieries: [{ rang: 0, joursDeSciage: 1 }],
    }, FINANCES);
    expect(bord.texte).toContain('dans 12 jours');
    expect(parc.texte).toContain('ont déjà perdu');
    expect(rupture.texte).toContain('pendant 1 jour de travail');
  });

  it('des arbres au sol non vendus sont signalés', () => {
    const [risque] = risquesDeLAbsence({ ...AVANT, parcellesAvecDuBoisAuSol: [41] }, FINANCES);
    expect(risque.titre).toMatch(/^Arbres au sol, /);
    expect(risque.texte).toContain('Vendez-les');
  });

  it('les consignes montrées sont celles de ses métiers ; sans actif, ses protections', () => {
    expect(consignesActives(joueur(['transporteur']))).toEqual(['Ordre des enlèvements']);
    expect(consignesActives(joueur([])).join(' ')).toContain('vendus avant de s’abîmer');
  });
});

describe('vitesse du temps (U-0125)', () => {
  it('les choix restent dans les bornes et gardent la vitesse en cours', () => {
    expect(vitessesProposees(1, 0, 10)).toEqual([0, 0.25, 0.5, 1, 2, 5, 10]);
    expect(vitessesProposees(3, 0.5, 5)).toEqual([0.5, 1, 2, 3, 5]);
  });

  it('chaque vitesse se dit en clair', () => {
    expect([0, 0.25, 1, 2].map(vitesseEnClair)).toEqual(['En pause', '3 mois par jour réel', '1 an par jour réel', '2 ans par jour réel']);
    expect(phraseDuTemps(1)).toContain('4 minutes');
    expect(phraseDuTemps(10)).toContain('24 secondes');
    expect(phraseDeLAbsence(0)).toContain('aucune perte');
  });
});

describe('compte et affichage (V14, V20)', () => {
  it('la suppression dit le délai d\'effacement de l\'adresse', () => {
    expect(phraseDeLaSuppression({ email: '', pseudonyme: '', joursAvantEffacement: 7, administrateur: false })).toContain('7 jours');
    expect(nomDuFichier('mes-donnees', new Date('2026-12-25T10:00:00Z'))).toBe('foretbois-mes-donnees-2026-12-25.json');
  });

  it('une taille de texte inconnue redevient normale', () => {
    expect([null, 'x', '7', '1.25'].map(tailleRangee)).toEqual([1, 1, 1, 1.25]);
  });
});
