# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-6 : calcul du diamètre moyen pour les éclaircies
Où : C1 Forêt, D-0202 (E3, E4, E5) ; test `diametres.test.ts` (`classeDuDiametreMoyen`)
Constat : D-0202 sépare l'étage dominé de l'étage dominant au diamètre moyen, mais ne dit pas comment le calculer. Le test du registre le note : « le mode de calcul du diamètre moyen n'est pas fixé ». Il manque aussi une précision : en éclaircie par le bas, quand l'étage dominé ne suffit pas, faut-il prélever ce qu'il contient ou ne rien prélever ? Dans les deux cas, le joueur est averti.
Ce qui est bloqué : les éclaircies par le bas (type par défaut), par le haut et mixte (11 tests). L'éclaircie systématique est construite.
Options vues pour le diamètre moyen :
- (a) moyenne des centres de classe pondérée par le volume. Il suffit des volumes, mais le résultat est plus gros que le Dg des forestiers, et l'étage dominant compte donc moins de classes.
- (b) diamètre quadratique moyen (Dg), pondéré par les tiges, qu'on déduit de `volume_moyen_arbre`[groupe][classe] (I-0060 D1). C'est la mesure du métier, celle à laquelle le banc B2 compare déjà (I-0060 D8). Il faut connaître le groupe (feuillus ou résineux) de chaque parcelle régulière, ce qui se déduit de son type.
- (c) classe qui contient la médiane du volume. C'est simple, mais ce n'est pas un diamètre moyen au sens forestier.
Options vues quand l'étage dominé ne suffit pas : (i) prélever tout l'étage dominé et avertir ; (ii) ne rien prélever et avertir, puis le joueur choisit un autre type.
Recommandation du développeur : (b) et (i), non décidées. Avec la table des résineux d'I-0060, (b) laisse passer les tests du registre.

## Closes

### Remontée R-2 : forme du facteur de densité
Close le 2026-12-20 par D-0199 (droites entre les points), construite.

### Remontée R-3 : loi de tirage de l'effet année
Close le 2026-12-20 par D-0200 (somme de 12 tirages uniformes, bornée à 6 écarts-types), construite.

### Remontée R-4 : croissance mensuelle de la futaie irrégulière
Close le 2026-12-20 par D-0201 (chaque mois, classe de capital relue, gains composés), construite.

### Remontée R-5 : éclaircie par le haut
Close le 2026-12-20 par D-0202 (quatre types d'éclaircie). Le calcul du diamètre moyen dont dépendent trois d'entre eux ouvre R-6.


### Remontée R-1 : architecture et tests absents du registre
Ouverte et close le 2026-12-20. Les dossiers `architecture/` et `tests/` du
registre n'avaient pas été poussés ; le fondateur les a poussés le jour même.
