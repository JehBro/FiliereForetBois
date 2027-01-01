/** Renforts d'ETF (D-0297) et équipe au câble (D-0300). Paramètres 2026-12-23.31. */
import { describe, expect, it } from 'vitest';
import { ChantiersETF } from './branchement';

describe('Renforts d’ETF [D-0297]', () => {
  it('arrivent 14 jours après que la file a dépassé 2 mois', () => {
    expect(ChantiersETF.renfortsPresents(2.5, 2, 14, 14)).toBe(true);
    expect(ChantiersETF.renfortsPresents(2.5, 2, 13, 14)).toBe(false);
  });

  it('juste assez pour que la file ne dépasse plus 2 mois : 3 mois avec 4 équipes demandent 2 renforts (précision de D-0297)', () => {
    // 4 équipes × 3 mois = 12 mois d'équipe ; avec 2 renforts, 12 / 6 = 2 mois pile, ce qui suffit.
    expect(ChantiersETF.equipesDeRenfort(3, 4, 2)).toBe(2);
  });

  it('un peu plus de file demande un renfort de plus : 3,1 mois avec 4 équipes demandent 3 renforts', () => {
    // 12,4 mois d'équipe ; 12,4 / 6 ≈ 2,07 dépasse encore 2 ; 12,4 / 7 ≈ 1,77.
    expect(ChantiersETF.equipesDeRenfort(3.1, 4, 2)).toBe(3);
  });

  it('aucun renfort tant que la file ne dépasse pas 2 mois', () => {
    expect(ChantiersETF.equipesDeRenfort(2, 4, 2)).toBe(0);
  });

  it('repartent quand la file passe sous 1 mois', () => {
    expect(ChantiersETF.renfortsRepartent(0.9, 1)).toBe(true);
    expect(ChantiersETF.renfortsRepartent(1, 1)).toBe(false);
  });

  it('un chantier fait par un renfort coûte 20 % de plus', () => {
    expect(ChantiersETF.prixAvecRenfort(1_000_000, 0.2)).toBe(1_200_000);
  });
});

describe('Équipe au câble [D-0300]', () => {
  it('au plus une équipe au câble par bassin en Auvergne-Rhône-Alpes, Grand Est et Occitanie ; aucune ailleurs', () => {
    for (const r of ['auvergne_rhone_alpes', 'grand_est', 'occitanie']) {
      expect(ChantiersETF.equipesAuCable(r)).toBeGreaterThanOrEqual(0);
      expect(ChantiersETF.equipesAuCable(r)).toBeLessThanOrEqual(1);
    }
    for (const r of ['nouvelle_aquitaine', 'bourgogne_franche_comte', 'centre_val_de_loire']) {
      expect(ChantiersETF.equipesAuCable(r)).toBe(0);
    }
  });

  it('les coupes au câble, en forte pente sans piste à portée de treuil, ne sont mises en vente qu’à hauteur de ce que le câble sort dans l’année (D-0301)', () => {
    expect(ChantiersETF.volumeAuCableMisEnVente(5_000, 1_800, 1)).toBe(1_800);
    expect(ChantiersETF.volumeAuCableMisEnVente(1_000, 1_800, 1)).toBe(1_000);
  });

  it('aucune dans un bassin sans équipe au câble', () => {
    expect(ChantiersETF.volumeAuCableMisEnVente(5_000, 1_800, 0)).toBe(0);
  });
});

describe('Avancer un chantier contre un surcoût [D-0385]', () => {
  it('prix + 20 %, début 14 jours après la demande, personne n’est retardé', () => {
    expect(ChantiersETF.avancerUnChantier(1_000_000, 0.2, 100, 14)).toEqual({ prix: 1_200_000, debut: 114, autresChantiersRetardes: false });
  });
});

describe('Un chantier ne s’avance qu’une fois [D-0386]', () => {
  it('refusé s’il a déjà été avancé', () => {
    expect(ChantiersETF.peutEtreAvance(false)).toBe(true);
    expect(ChantiersETF.peutEtreAvance(true)).toBe(false);
  });
});
