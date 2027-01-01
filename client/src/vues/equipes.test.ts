import { describe, expect, it } from 'vitest';
import { bienConcerne, phraseDeLEvenement } from './evenements';
import { coutAPleinTravail, coutDuModele, lignesDuMateriel, offreDAvance, ouEnEst, phraseDuRecrutement, quiFait, type Chantier, type Equipe } from './equipes';
import { MESSAGES_DE_REFUS } from './premier-lancement';

const JOUR = { annee: 2, mois: 3, jourDuMois: 4 };
const modele = { chaine: 'mecanisee' as const, machines: [], prixCentimes: 83_000_000, aideCentimes: 16_600_000, pretMaximumCentimes: 0, salaries: 2, capaciteM3ParMois: 1_500, entretienMensuelCentimes: 691_667, salairesMensuelsCentimes: 540_000 };
const chantier: Chantier = { id: 1, unite: 4, volumeM3: 200, aMesEquipes: true, etat: 'en_attente', debutPrevuLe: JOUR, finPrevueLe: null, peutChangerDeMains: true, peutEtreDecale: true, avance: null, dejaAvance: false };
const espaces = (texte: string) => texte.replace(/\s/g, ' ');

describe('V18 : mes équipes (D-0272)', () => {
  it('le coût montre le prix, l\'aide et ce qui reste à payer', () => {
    expect(coutDuModele(modele).map(([, valeur]) => espaces(valeur))).toEqual(['830 000 €', '− 166 000 €', '664 000 €']);
    expect(espaces(coutAPleinTravail(modele))).toContain('environ 8 € par m³');
  });

  it('le recrutement dit sa chance et ce que coûte l\'attente', () => {
    expect(phraseDuRecrutement({ chanceDeRecruterParMois: 0.3 }, 2)).toContain('2 postes sont ouverts. Chaque premier du mois, chacun a 30 %');
    expect(phraseDuRecrutement({ chanceDeRecruterParMois: 0.3 }, 1)).toContain('Un poste est ouvert');
  });

  it('un matériel se nomme au pluriel quand il y en a deux', () => {
    const materiel = [{ actif: 'equipement_bucheron' as const, nombre: 2, acheteLe: JOUR, prixUnitaireCentimes: 300_000, valeurComptableCentimes: 600_000 }];
    expect(lignesDuMateriel({ materiel } as Equipe)[0].map(espaces)).toEqual(['2 équipements de bûcheron', '4 mars, année 2', '6 000 €', '6 000 €']);
  });

  it('un chantier dit où il en est', () => {
    expect(ouEnEst(chantier)).toBe('Début vers le 4 mars, année 2');
    expect(ouEnEst({ ...chantier, debutPrevuLe: null })).toBe('En attente, pas avant un an');
    expect(ouEnEst({ ...chantier, etat: 'au_travail', debutPrevuLe: null, finPrevueLe: JOUR })).toBe('En cours, fin vers le 4 mars, année 2');
    expect(ouEnEst({ ...chantier, etat: 'danger_de_feu', debutPrevuLe: null })).toContain('danger de feu extrême');
  });

  it('avancer un chantier donne la date et le prix avant et après (D-0385)', () => {
    expect(espaces(offreDAvance({ debut: JOUR, prixCentimes: 620_000, auLieuDeCentimes: 500_000 }))).toBe('Avancer au 4 mars, année 2, travaux à 6 200 € au lieu de 5 000 €');
    expect(quiFait({ ...chantier, dejaAvance: true })).toBe('Une équipe d’une autre région');
  });

  it('le journal nomme l\'équipe ; chaque refus a sa phrase', () => {
    expect(bienConcerne({ unite: null, equipe: 2 })).toBe('Équipe 2');
    expect(phraseDeLEvenement('equipe_complete')).toBe('au complet, elle peut travailler.');
    for (const code of ['chantier_inconnu', 'chantier_commence', 'chantier_en_vente', 'pas_d_equipe']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});
