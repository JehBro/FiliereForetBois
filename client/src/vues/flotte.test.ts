import { describe, expect, it } from 'vitest';
import { caseDuCalendrier, ageDuCamion, lignesDuBilan, lirePart, phraseDeLOffre, phraseDuBilan, phraseDuTarif, reglageDeLOffre, type Flotte } from './flotte';

const camion = { id: 1, acheteLe: { annee: 2, mois: 3, jourDuMois: 10 }, prixCentimes: 22_000_000, valeurComptableCentimes: 20_000_000, entretienMensuelCentimes: 183_333, reventeCentimes: 10_000_000 };
const flotte = { camions: [camion], offre: { partPourCent: 40, serviceSiManque: true }, tarif: { fixeCentimes: 9000, parKmCentimes: 540, palierKm: 150, parKmAuDelaCentimes: 270, partVariable: 0.67 } } as unknown as Flotte;
const lisible = (texte: string) => texte.replace(/[\u202f\u00a0]/g, ' ');

describe('la flotte du joueur (V19, D-0272)', () => {
  it('l\'âge d\'un camion, en années et en mois', () => {
    expect(ageDuCamion(camion, { annee: 2, mois: 4, jourDuMois: 9 })).toBe('Moins d’un mois');
    expect(ageDuCamion(camion, { annee: 3, mois: 3, jourDuMois: 10 })).toBe('1 an');
    expect(ageDuCamion(camion, { annee: 4, mois: 5, jourDuMois: 9 })).toBe('2 ans et 1 mois');
  });

  it('le calendrier sépare les voyages vendus et les siens ; un jour à venir reste vide', () => {
    const jour = (vendus: number, pourMoi: number, aVenir = false) => ({ jour: camion.acheteLe, aVenir, parCamion: [{ camion: 1, vendus, pourMoi }] });
    expect(caseDuCalendrier(jour(2, 1), 1)).toBe('2 vendus, 1 pour moi');
    expect(caseDuCalendrier(jour(0, 0), 1)).toBe('Au garage');
    expect(caseDuCalendrier(jour(0, 0, true), 1)).toBe('');
  });

  it('l\'offre et le tarif se lisent en phrases', () => {
    expect(phraseDeLOffre(flotte)).toContain('40 % de la semaine');
    expect(phraseDeLOffre({ ...flotte, camions: [] })).toContain('Achetez d’abord un camion');
    expect(lisible(phraseDuTarif(flotte))).toContain('90 €, plus 5,4 € par kilomètre jusqu’à 150 km et 2,7 € au-delà');
  });

  it('la part proposée est un entier de 0 à 100, envoyé comme consigne C5', () => {
    expect([lirePart('50 %'), lirePart('0'), lirePart('101'), lirePart('moitié')]).toEqual([50, 0, null, null]);
    expect(reglageDeLOffre(50, false).consigne).toEqual({ code: 'C5', active: true, parametres: { partOffertePourCent: 50, serviceSiManque: 'non' } });
  });

  it('le bilan donne la marge du mois et celle d\'un voyage ; sans voyage, pas de moyenne', () => {
    const mois = { mois: camion.acheteLe, voyagesVendus: 4, recetteCentimes: 100_000, coutDesVoyagesVendusCentimes: 67_000, voyagesPourMoi: 0, coutDeMesVoyagesCentimes: 0 };
    expect(lignesDuBilan(mois)[2].map(lisible)).toEqual(['Marge', '330 €', '83 €']);
    expect(lignesDuBilan({ ...mois, voyagesVendus: 0, recetteCentimes: 0, coutDesVoyagesVendusCentimes: 0 })[2][2]).toBe('');
    expect(lisible(phraseDuBilan(mois, flotte))).toBe('4 voyages vendus. La marge doit encore payer l’entretien, 1 833 € par mois, et l’usure des camions.');
  });
});
