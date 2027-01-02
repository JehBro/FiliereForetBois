// Copie dans le dépôt public le fichier de paramètres du registre, sans les entrées
// tirées de témoignages d'usage interne (choix du fondateur du 2026-12-23). Celles-ci
// restent privées : le serveur les reçoit au déploiement (PARAMETRES_PRIVES).
//
// Usage : node ci/extraire-parametres-publics.mjs <fichier du registre> <dossier de sortie>
// Écrit parametres-foretbois.json (public) et parametres-prives.json (à ne jamais versionner).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Sources d'usage interne au projet (témoignages), et prix dont l'éditeur interdit la diffusion (D-0355 P5) : à revoir à chaque nouvelle version du fichier.
const SOURCES_PRIVEES = ['S-0001', 'S-0023', 'S-0024', 'S-0150', 'S-0393', 'S-0413', 'S-0418', 'S-0153', 'S-0345', 'S-0395', 'S-0419', 'S-0431'];

const [entree, sortie] = process.argv.slice(2);
if (!entree || !sortie) {
  console.error('usage : node ci/extraire-parametres-publics.mjs <fichier du registre> <dossier de sortie>');
  process.exit(2);
}
const fichier = JSON.parse(readFileSync(entree, 'utf8'));
// Un témoignage peut n'être cité que dans l'unité, ou pour une seule valeur d'une table.
const estPrivee = (e) => SOURCES_PRIVEES.some((s) => JSON.stringify(e).includes(s));
// Ce que le développeur a mesuré à la demande d'une décision, tant que le registre n'a pas repris la dernière mesure : elle passe devant la sienne.
const mesures = JSON.parse(readFileSync(join(sortie, 'parametres-mesures.json'), 'utf8')).entrees;
const estRemesuree = (e) => mesures.some((m) => m.nom === e.nom);
const publique = { version: fichier.version, entrees: [...fichier.entrees.filter((e) => !estPrivee(e) && !estRemesuree(e)), ...mesures] };
// Après l'unité, le registre explique parfois d'où vient la valeur, avec le nom d'une entreprise : le jeu n'en a pas besoin.
const sansLOrigine = (e) => ({ ...e, unite: e.unite.split(/ ;| \(/)[0] });
const privee = { version: fichier.version, entrees: fichier.entrees.filter(estPrivee).map(sansLOrigine) };
writeFileSync(join(sortie, 'parametres-foretbois.json'), JSON.stringify(publique, null, 1) + '\n');
writeFileSync(join(sortie, 'parametres-prives.json'), JSON.stringify(privee, null, 1) + '\n');
console.log(`${publique.entrees.length} entrées publiques, ${privee.entrees.length} privées : ${privee.entrees.map((e) => e.nom).join(', ')}`);
