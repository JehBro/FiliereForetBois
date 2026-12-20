# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-2 : forme du facteur de densité
Où : C1 Forêt, R03-14 (D-0152 C2), R03-06 (D-0121) ; test `croissance-reguliere.test.ts`
Constat : trois points sont décidés : facteur 1 au plafond, 1,16 (`gain_densite_optimale`) à 70 % du plafond (`densite_optimale`), et un ralentissement « en proportion » sous `seuil_sous_densite` × V(âge). Ni la forme entre ces points ni la valeur au seuil ne sont fixées. Les textes divergent même : SP-03 dit « décroissant jusqu'au seuil de sous-densité », I-0044 C2 dit « décroissant sous le seuil ». Les tests exigent que le facteur baisse entre le seuil et 70 %, ce qui exclut la lecture d'I-0044.
Ce qui est bloqué : tout le pas mensuel de la futaie régulière et du taillis, donc la croissance de la plupart des parcelles (18 tests). C'est sur le chemin critique.
Options vues :
- (a) droites entre les points : 1 au plafond, 1,16 à 70 %, retour à 1 au seuil de sous-densité, puis ralentissement proportionnel sous le seuil. C'est simple et lisible pour le joueur, mais il y a des cassures nettes : un peuplement éclairci à 70 % gagne d'un coup 16 %.
- (b) une courbe en cloche lisse qui passe par les mêmes points. Pas de cassure, mais la règle est plus dure à expliquer dans l'encyclopédie.
- (c) un plateau à 1,16 entre le seuil et 70 % (lecture d'I-0044). Le gain est stable après une éclaircie forte, mais cette option contredit un test du registre, qu'il faudrait réécrire.
Recommandation du développeur : (a), la plus simple, compatible avec les tests ; non décidée.

### Remontée R-3 : loi de tirage de l'effet année
Où : C1 Forêt, R03-13 (D-0152 C1) ; test `effet-annee.test.ts`
Constat : l'effet année est « tiré autour de 1 » avec un écart-type `ecart_effet_annee` (environ 0,08). La forme de la loi n'est pas dite. Elle décide si le jeu connaît des années extrêmes.
Ce qui est bloqué : le module climat (5 tests), et par lui l'effet année dans la croissance.
Options vues :
- (a) loi uniforme de même écart-type (de 0,86 à 1,14 environ). Jamais d'année catastrophique, et toutes les années se ressemblent en fréquence.
- (b) loi proche de la normale : la plupart des années sont entre 0,92 et 1,08, avec de rares années très sèches ou très fastes, jusqu'à ±0,48 au maximum. On l'obtient en additionnant 12 tirages uniformes, sans fonction trigonométrique, donc de façon identique partout (D-0136).
- (c) normale exacte, sans borne. Elle peut donner un multiplicateur négatif, qu'il faudrait couper.
Recommandation du développeur : (b), plus proche de la variabilité observée et sans valeur absurde ; non décidée.

### Remontée R-4 : croissance mensuelle de la futaie irrégulière
Où : C1 Forêt, R03-09 (D-0189 T2), I-0060 D3 ; test `irregulier.test.ts`
Constat : le taux d'accroissement est annuel, par classe de capital. Le test lui-même note que le passage au mois n'est pas décidé. Il manque aussi trois choses : si la fertilité et l'effet année multiplient ce taux comme en régulier, quand la classe de capital est relue (chaque mois ou une fois par an), et quelle tranche de répartition s'applique à un capital donné.
Ce qui est bloqué : le pas mensuel irrégulier (5 tests).
Options vues :
- (a) chaque mois : capital × taux de sa classe actuelle × jours du mois / 365 × fertilité × effet année, avec la croissance versée selon la tranche de répartition dont la borne basse est la plus haute sous le capital. Le capital gagne environ 3,35 % par an au lieu de 3,3 %, car les intérêts se composent.
- (b) le taux et la classe sont figés au 1er janvier, puis répartis par jours. On obtient exactement le taux de la table, mais il faut garder un état annuel en plus.
Recommandation du développeur : (a), la plus simple ; l'écart avec la table reste sous 0,1 point. Non décidée.

### Remontée R-5 : éclaircie par le haut
Où : C1 Forêt, I-0060 D5 (D-0180) ; test `diametres.test.ts`
Constat : « on retire dans les classes moyennes et grosses, autour du diamètre moyen ». Cela ne dit pas comment le volume se répartit entre ces classes.
Ce qui est bloqué : l'éclaircie par le haut (1 test). Les éclaircies par le bas et sélective sont construites.
Options vues :
- (a) la même part dans chaque classe à partir de celle du diamètre moyen. Simple, et les gros bois diminuent autant que les moyens.
- (b) on part de la classe du diamètre moyen, puis on s'en écarte de classe en classe, vers le haut d'abord. On respecte mieux « autour du diamètre moyen », mais la règle est plus compliquée.
- (c) on part de la plus grosse classe. C'est le sens courant de « par le haut », mais cela contredit « autour du diamètre moyen ».
Recommandation du développeur : (a) ; non décidée.

## Closes

### Remontée R-1 : architecture et tests absents du registre
Ouverte et close le 2026-12-20. Les dossiers `architecture/` et `tests/` du
registre n'avaient pas été poussés ; le fondateur les a poussés le jour même.
