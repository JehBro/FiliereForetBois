# ForetBois

Jeu de gestion de la filière forêt-bois. Code sous licence GNU AGPL v3 (voir `LICENSE`).

## Organisation

| Dossier | Contenu |
|---|---|
| `noyau/` | Noyau de simulation, pur et déterministe : il ne lit ni l'heure, ni le réseau, ni l'aléa de la plateforme. Il tourne à l'identique sur le serveur et dans les navigateurs. |
| `client/` | Client du navigateur. Dessinés : l'écran de premier lancement (V16) et la carte (V1). Des autres vues, seulement le contenu. `npm run construire` l'assemble dans `client/dist/`. |
| `outils/preparation-scenario/` | Outil hors ligne : fabrique le bassin d'une région (relief, forêt, propriétés, cadastre, unités, réseau) et le contrôle au banc B5. `donnees/` contient des mesures tirées des données ouvertes de l'IGN (Licence Ouverte), refaites par les scripts `extraire-*`. `npm run bassin-du-jeu -- <région> 100000 ../../client` écrit le fond de carte et le bassin que lit le serveur, à refaire avant `npm run construire`. `npm run bassin-du-jeu -- landes ../../client` fait de même pour le vrai territoire d'« Après Klaus », et `npm run bassin-du-jeu -- vosges ../../client` pour celui de « Scolytes dans l'Est », extraits par `extraire-territoire-ign.py`. |
| `outils/banc-b6/` | Outil hors ligne : banc B6 « réglages et simulations » (D-0294). `npm run lancer -- <région> <hectares> <années> <graines> <catalogue-parametres.csv ou aucun>` joue des parties en série, avec des paramètres modifiés un par un et des joueurs scriptés, puis écrit un rapport dans `resultats/`. `npm run mesurer-les-previsions` puis `npm run resumer-les-marges` mesurent la marge des prévisions (D-0390), gardée dans `parametres/parametres-mesures.json`. |
| `tests/socle/`, `tests/foret/` | Tests écrits avant le code, repris du registre de spécification. On ne les modifie pas ; seul `src/branchement.ts` relie les tests au noyau. |
| `REMONTEES.md` | Points de spécification à trancher, trouvés en construisant. |

## Lancer les tests

```
cd noyau && npm install && npm test && npm run verifier-types
cd tests/socle && npm install && npm test
cd tests/foret && npm install && npm test
```


## Règles d'écriture

- Noms du métier en français, vocabulaire technique en anglais.
- Les commentaires disent pourquoi et citent la décision appliquée (D-xxxx).
- Aucun chiffre du jeu dans le code : tout paramètre vient du fichier de
  paramètres. Un nombre autre que 0 et 1 porte sur sa ligne un commentaire
  `// constante : <raison>` (unité, calendrier, constante d'un algorithme).
