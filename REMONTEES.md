# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-19 : valeurs qui manquent pour faire tourner une année complète (T9)
Où : D-0284 P1 et P2, D-0227 F1, D-0184 (I-0061 §16), D-0042, U-0059 ; fichier v2026-12-23.15 ; lot T9 (`tests/partie-assemblee`).
Constat : le bassin et l'état de départ sont décidés et construits. En préparant l'assemblage, six manques apparaissent :
1. **Exposants de fertilité.** D-0284 P2 attend la mesure. La voici (`extraire-etats-ign.mjs`, pente de ln accroissement sur ln indice) :

| Type | Exposant | Placettes | Part des écarts expliquée |
|---|---|---|---|
| 1 Chênes réguliers | 1,86 | 5 981 | 43 % |
| 2 Autres feuillus réguliers | 1,59 | 15 937 | 31 % |
| 3 Feuillus irréguliers | 1,28 | 4 116 | 20 % |
| 4 Résineux plantation | 1,62 | 935 | 29 % |
| 5 Résineux montagne réguliers | 1,86 | 4 291 | 47 % |
| 5 Résineux montagne irréguliers | 0,91 | 1 899 | 17 % |
| 6 Taillis | 2,36 | 475 | 29 % |
| 7 Peupleraie | non mesurable | trop peu | |

   Les deux types irréguliers diffèrent des valeurs données dans R-18 (1,56 et 1,06) : la mesure compare maintenant les placettes par tranche de 50 m³/ha, comme `taux_accroissement_annuel`, et non plus de 100. La fourchette « 1,1 à 2,4 » de D-0284 devient 0,9 à 2,4. La peupleraie n'a pas de valeur.
2. **Densité et fertilité.** D-0284 P1 donne à chaque unité son plafond, mais ne dit pas si le facteur de densité (D-0199) se lit sur ce plafond ou sur celui du type. Avec le plafond de l'unité, le test du registre « une fertilité de 1,2 donne un accroissement 1,2 fois plus grand » échoue (1,14). Le code garde donc le plafond du type pour la densité, et le plafond de l'unité pour la mortalité seule.
3. **Effet année par région.** `ecart_effet_annee` est donné par grande région écologique de l'IGN (A à J), le jeu a six régions administratives. Moyenne pondérée par les placettes en forêt (feuillus / résineux) : Bourgogne-Franche-Comté 0,097 / 0,091 ; Grand Est 0,097 / 0,095 ; Nouvelle-Aquitaine 0,080 / 0,092 ; Auvergne-Rhône-Alpes 0,075 / 0,072 ; Occitanie 0,066 / 0,073 ; Centre-Val de Loire 0,094 / 0,080. `sensibilite_climat` n'a pas de valeur pour le pin maritime (SP-03 dit 0,10), le peuplier, le frêne, le charme, le pin laricio, le mélèze et les « autres ».
4. **Règles des bots.** Le tableau d'I-0061 §16 est retenu par D-0184, mais ses valeurs ne sont pas dans le fichier : `ecart_espoir`, `marge_cible`, `remise_max_*`, `jours_stock_cible`, `file_cible`, `seuil_initiative`, `taux_5_ans`, `taux_actualisation`, etc., une quarantaine de noms. De même pour quatre valeurs de D-0224 (`urgence_mutation`, `delai_vente_mutation`, `taux_rendement_cible_A4`, `taux_actualisation`). Les coefficients `k_mur`, `k_jeune`, `k_besoin`, `k_psg` et `sensibilite_prix_coupe`, qui font couper les propriétaires, n'ont aucun chiffre : le tableau dit « calés ».
5. **Stocks et argent de départ.** D-0042 et U-0059 font des stocks initiaux un paramètre, sans valeur : bord de route, parcs des scieries, dépôts. La trésorerie de départ des bots n'est donnée nulle part (seul le plancher l'est, 3 mois de charges).
6. **Taille des scieries bots.** Le fichier donne leur nombre et la production de sciages de la région, pas la répartition entre petite, moyenne et grande ligne.
Ce qui est bloqué : T9, donc le banc B2 complet, les parties réelles de B3 et B4, et la suite du chemin critique. Le plafond et la conversion de fertilité sont construits, avec l'exposant donné par l'appelant.
Options vues :
- Point 1. a) Entrer ces exposants, et pour la peupleraie celui des résineux de plantation (1,62, l'autre plantation). b) Peupleraie à 1 : l'effet de la station y est plus faible.
- Point 2. a) Garder la lecture du code : une station fertile pousse exactement selon son multiplicateur. b) Densité lue sur le plafond de l'unité : une forêt dense sur bonne station gagne aussi le bonus de densité optimale, et le test du registre est à revoir.
- Point 3. a) Les moyennes ci-dessus. b) La région écologique dominante de chaque région.
- Point 4. a) Entrer le tableau d'I-0061 tel quel, et des coefficients de coupe neutres (sans effet) avant le calage au banc B3 : les bots coupent au taux moyen de leur archétype. b) Caler d'abord : impossible sans partie qui tourne.
- Point 5. a) Stock des scieries égal à `jours_stock_cible` (30 jours de consommation), réparti entre le parc, plein, et le bord de route ; dépôts vides ; trésorerie de 6 mois de charges, le double du plancher (sans source). b) Tout à zéro : les scieries s'arrêtent les premières semaines et les prix s'envolent.
- Point 6. a) Une grande ligne au plus par bassin, puis des moyennes et des petites jusqu'à retrouver la consommation du bassin. b) Une répartition sourcée (Agreste, par taille d'entreprise).
Recommandation du développeur, non décidée : a) partout ; 6b dès qu'une source est lisible.

## Closes

### Remontée R-18 : ce qui manque pour lancer une partie sur l'état de départ réel
Close le 2026-12-23 par D-0284 (plafond propre à l'unité, exposant de fertilité, seuils de sol, exploitabilité par points), construite dans `foret/croissance.ts` et `geographie/station.ts`. Les exposants mesurés sont transmis dans R-19.

### Remontée R-17 : dernières valeurs du bassin par région
Close le 2026-12-23 par D-0283 (une ville pour 25 000 ha, villes et zones d'activité séparées, desserte par relief), construite dans le générateur.

### Remontée R-16 : pas de courbe de production totale pour la peupleraie
Close le 2026-12-23 par D-0282 (production totale égale à la courbe sur pied, option a), prise en compte : le fichier de paramètres porte la courbe.

### Remontée R-15 : valeurs manquantes pour générer le bassin commun
Close le 2026-12-23 par D-0278 à D-0281 (un bassin par région, six régions, 100 000 ha de forêt, relief et occupation par région, cibles de propriété privée abandonnées, loi décroissante des surfaces), construite dans le générateur ; trois valeurs encore absentes ouvrent R-17.

### Remontée R-14 : quatre réglages du serveur absents du fichier de paramètres
Close le 2026-12-23 par D-0250 (session 30 jours, 5 liens par heure, blocage 1 h, effacement 7 jours ; part détruite sans préparation et facteur de la régénération naturelle nommés dans le fichier), construite.

### Remontée R-13 : valeurs et formes absentes pour l'incendie, le gibier, le vol et l'usure des actifs
Close le 2026-12-23 par D-0241 (R1 à R10, recommandation du développeur reprise ; clôture par paliers du barème S-0304 au lieu d'une baisse linéaire), construite : forêt 136/136, marché 173/173.

### Remontée R-12 : de combien la mémoire de relation fait-elle monter le prix d'un transporteur ?
Close le 2026-12-22 par D-0222 (urgence × 1 / (1 + annulations retenues × `effet_annulation`), 0,25), construite ; la même règle sert à la file des chantiers des ETF (D-0235 E3).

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
