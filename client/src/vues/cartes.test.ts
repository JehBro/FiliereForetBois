import { describe, expect, it } from 'vitest';
import { encyclopedieDeRemplissage } from '../../remplissage-encyclopedie.mjs';
import { domaines, termeValide } from '../../../noyau/src/encyclopedie/encyclopedie';
import { OBJECTIFS_ATTEINTS_PAR } from '../../../noyau/src/partie-assemblee/proprietes';
import { avancement, commentGagnerDesCartes, etatDeLaCarte, recompense, type Carte, type Cartes } from './cartes';
import { Encyclopedie, type ContenuDeLEncyclopedie } from './encyclopedie';
import { MESSAGES_DE_REFUS } from './premier-lancement';

const brut = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');
const carte = (fiche: string, change: Partial<Carte> = {}): Carte => ({ fiche, titre: fiche, rarete: 'commune', gagnee: false, prixCentimes: 10_000, ...change });
const COLLECTION = { nom: 'L’arbre', cartes: [carte('a', { gagnee: true }), carte('b')], creditCentimes: 20_000 };
const CARTES: Cartes = { collections: [COLLECTION], cartesParJour: 1, disponibleCentimes: 10_000, enAttente: [] };

describe('mes cartes (V13, U-0107)', () => {
  it('chaque collection dit où elle en est et ce qu’elle rapporte', () => {
    expect(avancement(COLLECTION)).toBe('1 sur 2');
    expect(brut(recompense(COLLECTION))).toBe('Collection complète : 200 € à recevoir.');
    expect(brut(recompense({ ...COLLECTION, cartes: [COLLECTION.cartes[0]] }))).toBe('Collection complète : vous avez reçu 200 €.');
    expect(commentGagnerDesCartes(CARTES)).toContain('une au hasard chaque jour');
  });

  it('une carte manquante s’achète si l’argent suffit', () => {
    const [a, b] = COLLECTION.cartes;
    expect(etatDeLaCarte(a, CARTES)).toBe('gagnee');
    expect(etatDeLaCarte(b, CARTES)).toBe('a_acheter');
    expect(etatDeLaCarte(b, { ...CARTES, disponibleCentimes: 9_999 })).toBe('trop_chere');
    expect(etatDeLaCarte(b, { ...CARTES, enAttente: ['b'] })).toBe('en_attente');
    for (const code of ['carte_inconnue', 'carte_deja_gagnee']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});

describe('l’encyclopédie de remplissage (D-0329 P2)', () => {
  const contenu = encyclopedieDeRemplissage() as ContenuDeLEncyclopedie;

  it('a des fiches dans les treize domaines, toutes ouvrables', () => {
    expect(new Set(contenu.notions.map((n) => n.domaine)).size).toBe(domaines().length);
    expect(new Encyclopedie(contenu).notions).toHaveLength(contenu.notions.length);
    expect(contenu.termes.every(termeValide)).toBe(true);
    expect(new Set(contenu.termes.map((t) => t.reference)).size).toBe(contenu.termes.length);
  });

  it('ne parle que d’objectifs qui existent dans le jeu', () => {
    const connus = Object.values(OBJECTIFS_ATTEINTS_PAR).flat();
    for (const { action } of contenu.notions) if (action !== undefined) expect(connus).toContain(action);
  });
});
