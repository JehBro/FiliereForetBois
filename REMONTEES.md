# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-12 : de combien la mémoire de relation fait-elle monter le prix d'un transporteur ?
Où : I-0061 B6 et R05-15 (U-0034, U-0143), test T5 « un client qui annule souvent se voit demander plus », module noyau/src/bots/decider.ts (transporteur).
Constat : I-0061 B6 dit qu'« un client qui annule souvent voit l'urgence du transporteur à son égard baisser ». R05-15 dit que les annulations fréquentes réduisent la capacité réservée et font passer ses renforts en dernier. Aucun texte ne dit de combien l'urgence baisse, ni à partir de combien d'annulations. `memoire_relation_transport_semaines` donne la durée de la mémoire, pas l'effet.
Ce qui est bloqué : ce seul test (1 sur 219 du lot T5) ; le reste du transporteur est construit.
Options vues :
- a) L'urgence envers un client est multipliée par 1 / (1 + annulations retenues × `effet_annulation`), avec un nouveau PARAMÈTRE (non sourcé). Un client qui n'annule jamais est servi comme aujourd'hui. Chaque annulation le rapproche du prix d'espoir sans jamais le refuser d'office.
- b) Au-delà de `seuil_annulations` sur la période de mémoire, l'urgence envers ce client tombe à 0 : il paie le prix d'espoir. L'effet est plus simple à expliquer au joueur, mais il tombe d'un coup.
Recommandation du développeur : a), car l'effet est progressif et le banc M05-7 peut caler un seul paramètre. Non décidée.

## Closes

### Remontée R-11 : comment le caractère d'un bot est tiré dans sa plage
Close le 2026-12-22 par D-0208 N3 (uniforme sur le logarithme entre `caractere_min` et `caractere_max`), construite.

### Remontée R-10 : deux précisions sur la dégradation des bois stockés (D-0206)
Close le 2026-12-22 par D-0208 N1 (PARAMÈTRE `ecart_vitesse_degradation`, 0,25 sans source) et N2 (la pire des deux classes), construite.

### Remontée R-9 : indice des prix, plafond de dépense et cas limites du marché
Close le 2026-12-22 par D-0207 (indice pondéré par le volume, plafond dans l'ordre du catalogue, offre égale au prix de retrait refusée, bords comptés), construite.

### Remontée R-8 : dégradation des bois stockés
Close le 2026-12-22 par D-0206 (coloration et pourriture, cinq groupes, apparition au hasard, vitesse propre au lot, seuils, arrosage en amont du parc), construite ; deux précisions ouvrent R-10.

### Remontée R-7 : loi de tirage de deux aléas de la récolte
Close le 2026-12-22 par D-0205 (durée d'hiver uniforme, erreur d'estimation en cloche), construite.


### Remontée R-6 : calcul du diamètre moyen pour les éclaircies
Close le 2026-12-20 par D-0203 : le diamètre moyen ne sert plus de coupure ; chaque type vise un rapport Ve/V, construit.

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
