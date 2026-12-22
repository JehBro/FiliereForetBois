import { describe, expect, it } from 'vitest';
import type { ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { ouvrirLaSalle, recevoirUneCommande, traiterUneRequete, type ReglesDuJeu } from './salle';

const MS_PAR_JOUR = 86_400_000;

// Un module de test qui compte les jours et additionne les commandes reçues.
const compteur: ModuleDuNoyau = {
  nom: 'compteur',
  rythme: 'jour',
  etatInitial: () => ({ jours: 0, recu: 0 }),
  agir: (etat) => ({ ...(etat as { jours: number; recu: number }), jours: (etat as { jours: number }).jours + 1 }),
  appliquerCommande: (etat, commande) => ({ ...(etat as { jours: number; recu: number }), recu: (etat as { recu: number }).recu + (commande.quantite as number) }),
};

// Un jour de jeu par jour réel, pour lire les dates facilement.
const regles: ReglesDuJeu = {
  modules: [compteur],
  versionRegles: 'test',
  parametres: {
    version: 'test',
    valeurs: {
      annees_de_jeu_par_jour_reel: 1 / 365,
      delai_absence: 1_000_000,
      intervalle_photo: 30,
      heure_paris_debut_annee: 2,
      suivre_heure_ete: false,
      annee_affichee_depart: 1,
      jour_semaine_depart: 0,
    },
  },
};

describe('salle d\'une partie [D-0119, D-0138]', () => {
  it('rattrape en tranches bornées, puis annonce la fin', () => {
    const debut = Date.UTC(2027, 0, 1);
    let salle = ouvrirLaSalle(42, debut, regles);
    const depart = salle.sauvegarde.photos[0].jourDeJeu;
    const r1 = traiterUneRequete(salle, debut + 25 * MS_PAR_JOUR, regles, 10);
    expect(r1.progression).toMatchObject({ jourAtteint: depart + 10, termine: false });
    salle = r1.salle;
    const r2 = traiterUneRequete(salle, debut + 25 * MS_PAR_JOUR, regles, 100);
    expect(r2.progression.termine).toBe(true);
    expect(r2.progression.jourAtteint).toBe(r2.progression.dateCible);
  });

  it('une commande s\'applique au jour atteint, sans réécrire le passé', () => {
    const debut = Date.UTC(2027, 0, 1);
    let salle = traiterUneRequete(ouvrirLaSalle(1, debut, regles), debut + 5 * MS_PAR_JOUR, regles, 100).salle;
    salle = recevoirUneCommande(salle, { type: 'ajouter', module: 'compteur', quantite: 3 });
    const commande = salle.sauvegarde.journalDesCommandes[0];
    expect(commande.jourDeJeu).toBe(salle.sauvegarde.photos.at(-1)!.jourDeJeu);
    salle = traiterUneRequete(salle, debut + 8 * MS_PAR_JOUR, regles, 100).salle;
    expect((salle.sauvegarde.photos.at(-1)!.etat.modules.compteur as { recu: number }).recu).toBe(3);
  });
});
