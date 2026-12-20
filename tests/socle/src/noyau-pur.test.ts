/**
 * Le noyau est pur : il ne lit ni l'heure, ni l'aléa de la plateforme, ni le
 * réseau, n'utilise aucune fonction mathématique dont le résultat dépend du
 * moteur JavaScript, et ne contient aucun chiffre métier en dur.
 * D-0136, D-0051, R00-05 ; métrique M00-1. Banc B1.
 *
 * Ces tests lisent le code source du noyau (dossier CHEMIN_SOURCES_NOYAU,
 * voir branchement.ts). Ils sont rouges tant que ce dossier n'existe pas.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHEMIN_SOURCES_NOYAU } from './branchement';

const dossierNoyau = resolve(process.cwd(), CHEMIN_SOURCES_NOYAU);

function fichiersDuNoyau(dossier: string): string[] {
  const fichiers: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) fichiers.push(...fichiersDuNoyau(chemin));
    else if (/\.ts$/.test(nom) && !/\.test\.ts$/.test(nom)) fichiers.push(chemin);
  }
  return fichiers;
}

/** Retire commentaires et chaînes, pour ne chercher que dans le code. */
function codeSansCommentairesNiChaines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, "''");
}

function chercher(motif: RegExp): string[] {
  const trouvailles: string[] = [];
  for (const fichier of fichiersDuNoyau(dossierNoyau)) {
    const lignes = codeSansCommentairesNiChaines(readFileSync(fichier, 'utf8')).split('\n');
    lignes.forEach((ligne, i) => {
      if (motif.test(ligne)) trouvailles.push(`${fichier}:${i + 1}: ${ligne.trim()}`);
    });
  }
  return trouvailles;
}

describe('noyau pur [D-0136, D-0051]', () => {
  it('le dossier des sources du noyau existe et contient du code', () => {
    expect(existsSync(dossierNoyau), `noyau introuvable : ${dossierNoyau}`).toBe(true);
    expect(fichiersDuNoyau(dossierNoyau).length).toBeGreaterThan(0);
  });

  it('n\'utilise jamais l\'aléa de la plateforme (seul le module hasard tire)', () => {
    expect(chercher(/Math\.random|crypto\.|getRandomValues|randomUUID/)).toEqual([]);
  });

  it('ne lit jamais l\'heure de la machine (le serveur fournit la date cible)', () => {
    expect(chercher(/Date\.now|new Date\b|performance\.now|process\.hrtime/)).toEqual([]);
  });

  // S-0165 : ces fonctions peuvent donner des résultats différents selon le moteur.
  // Math.sqrt reste permise : IEEE 754 l'exige correctement arrondie (à confirmer par la construction).
  it('n\'appelle aucune fonction mathématique dépendante du moteur', () => {
    const motif = /Math\.(exp|expm1|log|log1p|log2|log10|pow|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|cbrt|hypot)\b|\*\*/;
    expect(chercher(motif)).toEqual([]);
  });

  it('ne dépend d\'aucun service du serveur ni du navigateur', () => {
    const motif = /from\s+'(node:|fs|path|http|https|cloudflare:)|\b(window|document|localStorage|fetch)\b/;
    expect(chercher(motif)).toEqual([]);
  });
});

describe('aucun chiffre métier en dur [R00-05, M00-1]', () => {
  // Règle de lecture : en dehors de 0 et 1, tout nombre écrit dans le noyau doit
  // porter, sur sa ligne, un commentaire « // constante : <raison> » (unité, calendrier,
  // constante physique). Tout le reste vient du fichier de paramètres.
  it('tout nombre autre que 0 et 1 est justifié sur sa ligne', () => {
    const fautifs: string[] = [];
    for (const fichier of fichiersDuNoyau(dossierNoyau)) {
      const lignes = readFileSync(fichier, 'utf8').split('\n');
      lignes.forEach((ligne, i) => {
        if (/\/\/\s*constante\s*:/.test(ligne)) return;
        const code = codeSansCommentairesNiChaines(ligne);
        const nombres = code.match(/(?<![\w.])\d[\d_]*(\.\d+)?(?![\w])/g) ?? [];
        if (nombres.some((n) => n !== '0' && n !== '1')) fautifs.push(`${fichier}:${i + 1}: ${ligne.trim()}`);
      });
    }
    expect(fautifs).toEqual([]);
  });
});
