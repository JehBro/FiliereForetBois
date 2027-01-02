// Tests du développeur : ce que dit la fiche d'une parcelle (V2, D-0265, D-0302).

import { describe, expect, it } from 'vitest';
import type { RefusDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import {
  avertissementDEclaircie, eclaircieChoisie, lignesDeLEclaircie, phraseDeLEclaircie, scierieProposee, avertissementDeCertification, phraseDeLaCertification, phraseDeLaVenteDeForet, phraseDeLEngagement,
  fenetreDeLaCoupeSansAutorisation, foncier, nomDuChangement, nomDuTraitement, phraseDuChangement,
  additionner, apercu, chiffreEnGrand, classeEnClair, coutDeLAchat, enPourCent, historique, lignesDeLaCoupe, lireMontant, montantEstime, phraseDeLAssurance, phraseDeLEntretien, phraseDeLExpertise,
  phraseDeNegociation, phraseDuPretPourLAchat, volumeEstime, volumes, type VueDeParcelle, type VueDExpertise,
} from './fiche-de-parcelle';
import { MESSAGES_DE_REFUS } from './premier-lancement';

const date = (mois: number) => ({ annee: 1, mois, jourDuMois: 3 });
const EXPERTISE: VueDExpertise = {
  jour: date(2), ageJours: 95, marge: 0.1, ageAns: 42, volumeM3: 1234, volumeM3Ha: 246.8,
  essences: [{ essence: 'douglas', part: 1 }], classesDeDiametre: ['10', '20'], volumesParClasseM3: [234, 1000],
  qualites: { Q1: 0.1, Q2: 0.4, Q3: 0.4, rebut: 0.1 }, projection: [{ dansAns: 0, volumeM3Ha: 246.8 }],
  valeurDuBoisCentimes: 5_678_900, valeurDeLaForetCentimes: 6_000_000,
};
const PARCELLE: VueDeParcelle = {
  unite: 1, type: '4', surfaceHa: 5, essencePrincipale: 'douglas', classe: { sorte: 'age', min: 40, max: 60 }, exploitabilite: 'moyenne',
  proprietaire: 'prive', desserte: 'piste', impots: null, documentDeGestion: 'aucun', expertise: null, expertiseRendueLe: null, degagement: null, aide: null, prixDUneExpertiseCentimes: 60_000,
  delaiDUneExpertiseJours: 15, aVendre: null, negociation: null, achat: null, coupes: [], empechement: null, enVente: null, chantier: false, ventes: [], nouvelles: [],
  demandeEnAttente: null, gestion: null, gestionnaire: null, mesScieries: [], rattacheeA: null, saisie: false, serie: null, redessin: null, plan: null, jardinage: null, certification: null, venteDeMaForet: null, assurance: null, debroussaillement: null, garantiesProposees: [], traitement: null,
};
const espacesSimples = (texte: string) => texte.replace(/\s/g, ' ');

describe('la fiche d\'une parcelle', () => {
  it('une estimation s\'écrit avec deux chiffres significatifs', () => {
    expect([0.4, 7.2, 1234, 98_765].map((v) => espacesSimples(volumeEstime(v)))).toEqual(['moins de 1 m³', '7 m³', '1 200 m³', '99 000 m³']);
    expect(espacesSimples(montantEstime(5_678_900))).toBe('57 000 €');
    expect([0, 0.004, 0.35].map((p) => enPourCent(p)).map(espacesSimples)).toEqual(['0 %', 'moins de 1 %', '35 %']);
  });

  it('un montant se lit comme on l\'écrit', () => {
    expect(['12 500', '12500 €', '12 500,50', '0', 'cher', '-5', '1.2.3', ''].map(lireMontant)).toEqual([1_250_000, 1_250_000, 1_250_050, null, null, null, null, null]);
  });

  it('sans expertise, des classes et jamais un volume mesuré (D-0302)', () => {
    expect(classeEnClair(PARCELLE.classe)).toEqual(['Âge', 'De 40 à 60 ans']);
    expect(classeEnClair({ sorte: 'capital', min: 0, max: 100 })).toEqual(['Bois sur pied', 'Moins de 100 m³ par hectare']);
    expect(classeEnClair({ sorte: 'age', min: 100, max: null })[1]).toBe('Plus de 100 ans');
    expect(apercu(PARCELLE).map(([nom]) => nom)).toEqual(['Essence principale', 'Âge', 'Exploitation']);
  });

  it('l\'âge vient en grand ; sans âge, le bois par hectare le remplace et n\'est pas répété', () => {
    expect(chiffreEnGrand(EXPERTISE)[1]).toBe('42 ans');
    const irregulier = { ...EXPERTISE, ageAns: null };
    expect(chiffreEnGrand(irregulier)[1]).toBe('250 m³');
    expect(volumes(irregulier).map(([intitule]) => intitule)).not.toContain('Par hectare');
  });

  it('une expertise dit sa date et son âge', () => {
    expect(phraseDeLExpertise(EXPERTISE)).toContain('3 février, année 1, il y a 3 mois');
    expect(phraseDeLExpertise({ ...EXPERTISE, ageJours: 800 })).toContain('il y a 2 ans');
  });

  it('une offre montre tout ce qui sera payé, et la dernière réponse du vendeur', () => {
    const enVente: VueDeParcelle = { ...PARCELLE, aVendre: { prixDemandeCentimes: 2_000_000, tauxDeFrais: 0.068, delaiMois: [2, 6], droitDePriorite: false, pretMaximumCentimes: 1_200_000, dureeDuPretAnnees: [2, 15] } };
    expect(coutDeLAchat(enVente, 1_000_000).map(([, valeur]) => espacesSimples(valeur))).toEqual(['680 €', '10 680 €', '2 à 6 mois après l’accord']);
    expect(coutDeLAchat(PARCELLE, 1_000_000)).toEqual([]);
    expect(espacesSimples(phraseDuPretPourLAchat(enVente.aVendre!))).toContain('jusqu’à 12 000 €');
    const reponse = (contrePropositionCentimes: number | null, relancePossibleLe: ReturnType<typeof date> | null) =>
      espacesSimples(phraseDeNegociation({ ...enVente, negociation: { offreCentimes: 1_000_000, contrePropositionCentimes, relancePossibleLe } })!);
    expect(reponse(1_500_000, null)).toContain('demande 15 000 €');
    expect(reponse(null, date(5))).toContain('à partir du 3 mai');
  });

  it('une coupe sans expertise dit que son volume est inconnu', () => {
    const coupe: VueDeParcelle['coupes'][number] = { sorte: 'finale', volumeM3: null, valeurCentimes: null, parDiametre: null, seanceOuverte: true, autorisationMois: 4, renouvellementCentimes: 500_000, prixMinimumCentimes: null, scieriesPossibles: [], amendeEncourueCentimes: null, limiteDeCertificationHa: null, surfaceDUnSeulTenantHa: null, prevueAuPlanPour: null, eclaircies: [] };
    expect(lignesDeLaCoupe(coupe).map(([, valeur]) => espacesSimples(valeur))).toEqual(['Inconnu sans expertise', 'Inconnue sans expertise', '5 000 €', 'À demander, réponse en 4 mois']);
  });

  it('l\'historique va du présent au plus ancien, et mes ventes n\'y sont pas deux fois', () => {
    const vendues: VueDeParcelle = { ...PARCELLE, chantier: true, ventes: [{ jour: date(2) }, { jour: date(6) }] };
    expect(historique(vendues).map((l) => /sorti|février|juin/.exec(l)?.[0])).toEqual(['sorti', 'juin', 'février']);
    const aMoi: VueDeParcelle = { ...vendues, proprietaire: 'moi', chantier: false, nouvelles: [{ jour: date(6), nom: 'coupe_vendue', montant: 1_000_000 }] };
    expect(historique(aMoi).map(espacesSimples)).toEqual(['3 juin, année 1 : coupe vendue pour 10 000 €.']);
  });

  it('plusieurs parcelles : seules les expertises s\'additionnent, essences pesées au volume (D-0169)', () => {
    const douglas = { ...PARCELLE, expertise: EXPERTISE };
    const pins = { ...PARCELLE, expertise: { ...EXPERTISE, volumeM3: 3702, volumesParClasseM3: [702, 3000], essences: [{ essence: 'pin_maritime', part: 1 }] } };
    const total = additionner([douglas, pins, PARCELLE])!;
    expect(total).toMatchObject({ expertisees: 2, volumeM3: 4936, valeurCentimes: 11_357_800, volumesParClasseM3: [936, 4000] });
    expect(total.essences).toEqual([{ essence: 'pin_maritime', part: 0.75 }, { essence: 'douglas', part: 0.25 }]);
    expect(additionner([PARCELLE])).toBeNull();
  });

  it('changer de traitement : chaque situation a son nom et son explication (U-0038)', () => {
    const cas = [
      { actuel: 'regulier', autre: 'irregulier', conversion: null }, { actuel: 'irregulier', autre: 'regulier', conversion: null }, { actuel: 'irregulier', autre: 'irregulier', conversion: 'regulier' },
    ] as const;
    expect(cas.map(nomDuChangement)).toEqual(['Passer en futaie irrégulière', 'Passer en futaie régulière', 'Garder en futaie irrégulière']);
    expect(new Set(cas.map(phraseDuChangement)).size).toBe(3);
    expect(nomDuTraitement(cas[2])).toBe('Futaie irrégulière, en conversion vers le régulier');
    expect(foncier({ ...PARCELLE, proprietaire: 'moi', traitement: cas[0] }, 'Piste')).toContainEqual(['Traitement', 'Futaie régulière']);
    expect(foncier(PARCELLE, 'Piste').map(([nom]) => nom)).not.toContain('Traitement');
    const impots = { parAnCentimes: 6_000, exonereCentimes: 4_000 };
    expect(foncier({ ...PARCELLE, impots }, 'Piste').at(-1)![1].replace(/\s/g, ' ')).toBe('60 € par an, après 40 € d’exonération');
  });

  it('couper sans autorisation : la règle et l’amende sont dites avant (U-0152)', () => {
    const { motif, sanction } = fenetreDeLaCoupeSansAutorisation(12_000_000);
    expect(motif).toContain('L362-1');
    expect(espacesSimples(sanction)).toContain('120 000 € au plus');
  });

  it('l’assurance dit ce qu’elle couvre, ce qu’elle coûtera, ou quand elle finit (U-0153)', () => {
    const contrat = { garantie: { formule: 'incendie_tempete_neige', capitalParHa: 200_000 }, primeCentimes: 4_100, echeanceLe: date(5), resiliee: false } as const;
    expect(espacesSimples(phraseDeLAssurance(contrat))).toMatch(/^Incendie, tempête et neige, 2 000 € par hectare\. Prochaine prime : 41 €, le 3 mai/);
    expect(phraseDeLAssurance({ ...contrat, resiliee: true })).toMatch(/reste couverte jusqu’au 3 mai/);
  });

  it('une forêt débroussaillée dit quand et combien coûte le prochain entretien, ou jusqu’à quand elle reste propre (U-0078)', () => {
    expect(espacesSimples(phraseDeLEntretien(325_000, { echeanceLe: date(5), arrete: false }))).toMatch(/Prochain entretien : 3 250 €, le 3 mai/);
    expect(phraseDeLEntretien(325_000, { echeanceLe: date(5), arrete: true })).toMatch(/reste propre jusqu’au 3 mai/);
  });

  it('vendre sa forêt : le prix minimum, puis l’acheteur et la date de signature (U-0045)', () => {
    const vente = { valeurCentimes: null, annonce: null, promesse: null, tauxDeFraisDuVendeur: 0.05, tauxDeFraisDeLAcheteur: 0.068, empechement: null };
    expect(phraseDeLaVenteDeForet(vente)).toBeNull();
    const annonce = { prixMinimumCentimes: 1_200_000, depuis: date(5) };
    expect(espacesSimples(phraseDeLaVenteDeForet({ ...vente, annonce })!)).toMatch(/^En vente depuis le 3 mai.*12 000 € au minimum/);
    expect(espacesSimples(phraseDeLaVenteDeForet({ ...vente, promesse: { prixCentimes: 1_300_000, signatureLe: date(6) } })!)).toMatch(/13 000 €\. Signature le 3 juin/);
  });

  it('choisir une éclaircie change le volume, la valeur et la grosseur des arbres enlevés (U-0019)', () => {
    const choix = (mode: 'par_le_bas' | 'systematique', taux: number, gainDeQualite: number, cibleManquee = false) =>
      ({ mode, taux, gainDeQualite, parDefaut: false, estimation: { volumeM3: 100 * taux, valeurCentimes: 100_000 * taux, prixMinimumCentimes: 90_000 * taux, rapportObtenu: 0.6, cibleManquee, parDiametre: null } });
    const liste = [choix('par_le_bas', 0.1, 0.05), { ...choix('par_le_bas', 0.15, 0.05), parDefaut: true }, choix('systematique', 0.1, 0, true)];
    expect(eclaircieChoisie(liste, 'systematique', 0.1)).toBe(liste[2]);
    expect(lignesDeLEclaircie(liste[1]).map(([, valeur]) => espacesSimples(valeur))).toEqual(['15 m³', '150 €', '0,6 fois l’arbre moyen']);
    expect(lignesDeLEclaircie({ ...liste[0], estimation: null }).map(([, valeur]) => valeur)).toEqual(['Inconnu sans expertise', 'Inconnue sans expertise', 'Inconnue sans expertise']);
    expect(espacesSimples(phraseDeLEclaircie(liste[0]))).toMatch(/petits arbres.*5 % du bois qui reste gagne une classe de qualité/);
    expect(phraseDeLEclaircie(liste[2])).toMatch(/ne change pas la qualité/);
    expect([liste[0], liste[2]].map(({ estimation }) => avertissementDEclaircie(estimation) === null)).toEqual([true, false]);
  });

  it('livrer à sa scierie : celle que sert la forêt d’abord, si elle peut scier ce bois (U-0155)', () => {
    expect(scierieProposee({ rattacheeA: 4 }, [2, 4])).toBe(4);
    expect(scierieProposee({ rattacheeA: 4 }, [2, 3])).toBe(2);
    expect(scierieProposee({ rattacheeA: null }, [2, 3])).toBe(2);
  });

  it('certifier : la limite de coupe se lit avant, et une suspension se voit (U-0136)', () => {
    expect(avertissementDeCertification({ limiteDeCertificationHa: null })).toBeNull();
    expect(avertissementDeCertification({ limiteDeCertificationHa: 2 })).toMatch(/limite une coupe finale à 2/);
    const engagement = { referentiel: 'pefc', echeanceLe: date(5), arretee: false, suspendueJusquAu: null } as const;
    const certification = { coutParAnCentimes: 500, limiteDeCoupeRaseHa: 5, scieries: { ouvertes: 13, exigeantes: 6 }, engagement };
    expect(phraseDeLaCertification(certification)).toMatch(/6 sur 13 n’achètent que du bois certifié/);
    expect(espacesSimples(phraseDeLEngagement(certification)!)).toMatch(/^Forêt certifiée PEFC\. Prochain paiement : 5 €, le 3 mai/);
    expect(phraseDeLEngagement({ ...certification, engagement: { ...engagement, arretee: true, suspendueJusquAu: date(8) } })).toMatch(/suspendue jusqu’au 3 août.*ne le sera plus après le 3 mai/);
  });

  it('chaque refus du serveur a sa phrase', () => {
    const codes: Record<Exclude<RefusDeForet, 'parcelle_inconnue'>, true> = {
      tresorerie_insuffisante: true, expertise_en_cours: true, pas_a_vendre: true, achat_en_cours: true, vendeur_a_relancer: true, pas_a_vous: true,
      chantier_en_cours: true, deja_en_vente: true, traitement_impossible: true, rythme_impossible: true, inexploitable: true, rien_a_couper: true, eclaircie_impossible: true, rien_a_degager: true, pas_d_aide: true, pas_en_vente: true, mois_impossible: true, pas_au_calendrier: true,
      pret_hors_bornes: true, plafond_emprunt_depasse: true, echeance_impayee: true, pas_de_saisie: true, foret_saisie: true,
      foret_en_vente: true, foret_pas_en_vente: true, vente_de_foret_promise: true, deja_certifiee: true, pas_certifiee: true, deja_assuree: true, pas_assuree: true, deja_debroussaillee: true, pas_debroussaillee: true, garantie_inconnue: true,
      pas_a_gerer: true, pas_en_gestion: true, preavis_deja_donne: true, volume_de_gestion_depasse: true, deja_confiee: true, pas_confiee: true, plan_en_instruction: true, pas_de_plan: true, programme_impossible: true, foret_confiee: true, gestionnaire_introuvable: true, forets_pas_voisines: true, types_differents: true, traitements_differents: true, terrains_differents: true, contrats_differents: true, depot_sur_la_plus_petite: true, foret_gagee: true, replantation_a_decider: true, scenario_en_cours: true, decoupe_impossible: true, foret_redessinee_depuis: true, deja_en_serie: true, pas_en_serie: true, serie_sans_foret_a_servir: true, scierie_a_choisir: true, scierie_saisie: true, bois_inadapte: true,
    };
    for (const code of [...Object.keys(codes), 'demande_en_attente']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});
