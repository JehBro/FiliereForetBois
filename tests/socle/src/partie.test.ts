/**
 * Partie : photos + journal des commandes, restauration, changement de version.
 * D-0138, D-0140 ; métrique M12-4. Banc B1.
 */
import { describe, expect, it } from 'vitest';
import { Ordonnanceur, Partie } from './branchement';
import type { NouvelleVersion, Parametres, Sauvegarde } from './contrat';
import { commandeVider, GRAINE_DE_TEST, modulesTemoins, parametresDeTest, VERSION_REGLES_DE_TEST } from './fixtures';

const modules = modulesTemoins();
const parametres = parametresDeTest();
const intervallePhoto = parametres.valeurs.intervalle_photo as number;

function sauvegardeNeuve(): Sauvegarde {
  const etat = Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0);
  return {
    photos: [{ jourDeJeu: 0, etat, empreinte: Ordonnanceur.empreinte(etat), versionParametres: parametres.version, versionRegles: VERSION_REGLES_DE_TEST }],
    journalDesCommandes: [],
  };
}

describe('sauvegarde : photos régulières + journal des commandes [D-0138]', () => {
  it('prend une photo tous les intervalle_photo jours de jeu', () => {
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), [], 10 * intervallePhoto, parametres);
    const jours = sauvegarde.photos.map((p) => p.jourDeJeu);
    for (let k = 0; k <= 10; k++) expect(jours).toContain(k * intervallePhoto);
  });

  it('garde toutes les commandes reçues dans le journal', () => {
    const commandes = [commandeVider(1, 12), commandeVider(2, 75)];
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), commandes, 100, parametres);
    expect(sauvegarde.journalDesCommandes).toEqual(expect.arrayContaining(commandes));
  });

  // D-0119 : « l'état est sauvegardé à la fin de chaque tranche, avec la date du dernier pas calculé ».
  it('prend aussi une photo à la date atteinte, même hors intervalle', () => {
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), [], 47, parametres);
    expect(sauvegarde.photos.map((p) => p.jourDeJeu)).toContain(47);
  });

  it('chaque photo porte l\'empreinte de son état', () => {
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), [], 100, parametres);
    for (const photo of sauvegarde.photos) expect(photo.empreinte).toBe(Ordonnanceur.empreinte(photo.etat));
  });
});

describe('restauration : dernière photo + commandes rejouées = même état [M12-4]', () => {
  it('restaurer à une date entre deux photos redonne l\'état calculé en continu', () => {
    const commandes = [commandeVider(1, 12), commandeVider(2, 75), commandeVider(3, 140)];
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), commandes, 200, parametres);
    const continu = Ordonnanceur.avancer(modules, Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0), commandes, 157, parametres).etat;
    const restaure = Partie.restaurer(modules, sauvegarde, 157, parametres);
    expect(Ordonnanceur.empreinte(restaure)).toBe(Ordonnanceur.empreinte(continu));
  });

  // ARCHITECTURE §9 [PROPOSITION] : rejouer depuis la photo précédente retrouve l'empreinte suivante.
  it('rejouer depuis chaque photo retrouve l\'empreinte de la photo suivante', () => {
    const commandes = [commandeVider(1, 44)];
    const sauvegarde = Partie.jouer(modules, sauvegardeNeuve(), commandes, 4 * intervallePhoto, parametres);
    const photos = [...sauvegarde.photos].sort((a, b) => a.jourDeJeu - b.jourDeJeu);
    for (let i = 0; i + 1 < photos.length; i++) {
      const rejoue = Ordonnanceur.avancer(modules, photos[i].etat, commandes, photos[i + 1].jourDeJeu, parametres).etat;
      expect(Ordonnanceur.empreinte(rejoue)).toBe(photos[i + 1].empreinte);
    }
  });

  it('jouer en plusieurs séances donne la même sauvegarde finale qu\'en une seule', () => {
    const commandes = [commandeVider(1, 12), commandeVider(2, 75)];
    const enUneFois = Partie.jouer(modules, sauvegardeNeuve(), commandes, 150, parametres);
    let enPlusieurs = Partie.jouer(modules, sauvegardeNeuve(), [commandes[0]], 50, parametres);
    enPlusieurs = Partie.jouer(modules, enPlusieurs, [commandes[1]], 150, parametres);
    expect(Ordonnanceur.empreinte(Partie.restaurer(modules, enPlusieurs, 150, parametres))).toBe(
      Ordonnanceur.empreinte(Partie.restaurer(modules, enUneFois, 150, parametres)),
    );
  });
});

describe('nouvelle version des règles ou des paramètres [D-0140]', () => {
  const nouveauxParametres: Parametres = { ...parametres, version: 'test-2' };
  const nouvelleVersion: NouvelleVersion = { versionRegles: 'regles-test-2', parametres: nouveauxParametres, modules };

  function apresChangement(version: NouvelleVersion = nouvelleVersion): Sauvegarde {
    const avant = Partie.jouer(modules, sauvegardeNeuve(), [], 47, parametres);
    return Partie.changerDeVersion(modules, avant, 47, parametres, version);
  }

  it('une photo est prise au jour du changement, avec les anciennes versions', () => {
    const photo = apresChangement().photos.find((p) => p.jourDeJeu === 47 && p.versionParametres === 'test-1');
    expect(photo?.versionRegles).toBe(VERSION_REGLES_DE_TEST);
  });

  it('le passé n\'est pas recalculé : les photos antérieures restent identiques', () => {
    const avant = Partie.jouer(modules, sauvegardeNeuve(), [], 47, parametres);
    const apres = Partie.changerDeVersion(modules, avant, 47, parametres, nouvelleVersion);
    for (const photo of avant.photos) expect(apres.photos).toContainEqual(photo);
  });

  it('les photos suivantes portent les nouvelles versions', () => {
    const apres = Partie.jouer(modules, apresChangement(), [], 47 + 2 * intervallePhoto, nouveauxParametres);
    const posterieures = apres.photos.filter((p) => p.jourDeJeu > 47);
    expect(posterieures.length).toBeGreaterThan(0);
    for (const photo of posterieures) {
      expect(photo.versionParametres).toBe('test-2');
      expect(photo.versionRegles).toBe('regles-test-2');
    }
  });

  it('la migration éventuelle s\'applique à l\'état au jour du changement', () => {
    const migration = (etat: Parameters<NonNullable<NouvelleVersion['migration']>>[0]) => ({ ...etat, migree: true });
    const apres = apresChangement({ ...nouvelleVersion, migration });
    const etatMigre = Partie.restaurer(modules, apres, 47, nouveauxParametres);
    expect(etatMigre.migree).toBe(true);
  });
});

describe('commande datée d\'un jour déjà calculé [D-0228 S2]', () => {
  const jusquA100 = () => Partie.jouer(modules, sauvegardeNeuve(), [], 100, parametres);

  it('elle est refusée, avec son motif', () => {
    const r = Partie.recevoir(jusquA100(), commandeVider(1, 40), false);
    expect(r.acceptee).toBe(false);
    if (!r.acceptee) expect(r.motif.length).toBeGreaterThan(0);
  });

  it('une commande datée après le dernier jour calculé est acceptée', () => {
    expect(Partie.recevoir(jusquA100(), commandeVider(1, 150), false)).toEqual({ acceptee: true });
  });

  it('au rejeu d\'un journal, elle est acceptée à sa date d\'origine', () => {
    expect(Partie.recevoir(jusquA100(), commandeVider(1, 40), true)).toEqual({ acceptee: true });
  });

  it('jouer ne garde pas une commande refusée, et l\'état n\'en tient pas compte', () => {
    const avec = Partie.jouer(modules, jusquA100(), [commandeVider(1, 40)], 200, parametres);
    const sans = Partie.jouer(modules, jusquA100(), [], 200, parametres);
    expect(avec.journalDesCommandes).not.toContainEqual(commandeVider(1, 40));
    expect(avec.photos.at(-1)?.empreinte).toBe(sans.photos.at(-1)?.empreinte);
  });
});
