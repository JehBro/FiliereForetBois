# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-25 : formes des parcelles et du réseau de desserte, choix faits sans spécification
Où : D-0190 (géographie générée), D-0191 et D-0198 (cadastre et unités), D-0197 C5 et D-0283 (desserte), D-0264 (carte). Code : `outils/preparation-scenario/src/ilots.ts`, `reseau.ts`, `decoupe.ts`, `lisieres.ts`, `prolongements.ts`.

Constat : le registre fixe les surfaces des parcelles et la densité de la desserte, mais ne dit rien de leur forme. Les premières cartes avaient des parcelles au hasard et des pistes en cul-de-sac. Le fondateur a demandé le 2026-12-23, sur les cartes :
- des parcelles au cordeau ou calées sur le relief, la fantaisie restant minoritaire ;
- un réseau de chemins, pistes et routes forestières raisonné, qui respecte le relief, avec beaucoup moins d'impasses, raccordé aux routes de circulation normale ;
- des parcelles délimitées en majorité par les chemins, pistes et routes.

C'est construit, pour ne pas bloquer les écrans. **Les choix ci-dessous sont ceux du développeur, sans source : ils sont à vérifier par le projet de cadrage.**

| Choix fait | Valeur | Effet sur les règles |
|---|---|---|
| Forêt découpée en îlots bordés de chemins | 7 à 14 ha de forêt par îlot | forme des parcelles |
| Terrain où les limites suivent les courbes de niveau et la pente | pente moyenne de 12 % ou plus ; ailleurs, lignes droites | forme des parcelles |
| Surface où les lignes gardent la même orientation | environ 600 ha | aucun |
| Propriétés, parcelles et unités posées îlot par îlot | 63 % des limites entre unités suivent un chemin, une piste ou une route (Nouvelle-Aquitaine, bassin de 10 000 ha) | taille des coupes |
| Lisières entre bois et champs mises au droit | 8 îlots sur 10, même surface boisée | aucun |
| Routes publiques | une maille d'environ 4 km, plus les routes de campagne qui prolongent les routes forestières | distances de transport |
| Grandes routes | entre villes, et 4 sorties du bassin | distances de transport |
| Impasses gardées | 15 % de celles qui apparaissent ; environ 1 nœud du réseau sur 20 à la fin | aucun |
| Places de dépôt | au bord d'une route, à un carrefour ou au milieu d'un tronçon | distance de débardage |
| **Chemins**, une catégorie nouvelle | toutes les limites d'îlots en forêt qui ne sont ni route ni piste | aucun : ils se voient, et ne comptent ni dans la densité de D-0197 ni pour le débardage |

Ce qui ne change pas : densités de routes et de pistes, forêt par place de dépôt, surfaces des propriétés, des unités et des parcelles cadastrales. Le banc B5 passe dans les six régions, déciles du cadastre à part ; avec les déciles, il est vérifié en Occitanie.

Effet mesuré sur l'économie (40 000 ha, deuxième année, une seule graine) : la récolte passe de 72 à 83 % de la référence en Nouvelle-Aquitaine, de 54 à 57 % en Auvergne-Rhône-Alpes. Les chiffres de R-24 datent d'avant ce changement ; le constat reste le même.

Ce qui est bloqué : rien.

Options vues : a) valider ces choix tels quels, à l'œil, sur les cartes des six régions ; b) les caler sur des mesures réelles : longueur de chemins et densité de routes dans la BD TOPO de l'IGN, forme des parcelles dans le Parcellaire Express ; c) faire compter les chemins dans la desserte, avec un effet sur le débardage.
Recommandation du développeur : a pour janvier, puis b si une région paraît fausse ; pas c, qui changerait les coûts d'exploitation déjà calés. Non décidée.

### Remontée R-26 : renforts d'équipes de travaux forestiers, et une échelle retirée encore testée
Où : D-0235 E5, D-0247, D-0288 P8, D-0292 P4 (renforts) ; D-0295 P4 et `tests/foret/src/aleas-et-transition.test.ts` (combustibilité).

**1. Renforts.** Les lots de 1 000 m³ (D-0295) sont branchés. Récolte sur 40 000 ha de forêt, en part de la référence :

| Région | 1re année | 2e | 3e | 4e |
|---|---|---|---|---|
| Nouvelle-Aquitaine | 83 % | 83 % | 76 % | 64 % |
| Auvergne-Rhône-Alpes | 56 % | 47 % | 48 % | 57 % |

Constat : en Nouvelle-Aquitaine, les scieries tournent entre 76 et 83 % de leur capacité. En Auvergne-Rhône-Alpes, la scierie de ligne moyenne a de l'argent et achète, mais son bois reste en forêt : 10 000 à 18 000 m³ de bois à scier attendent une équipe certains mois, pendant qu'elle manque de grumes jusqu'à 24 jours sur 30. Le bassin a 13 équipes, 3 mécanisées et 10 au câble. Les bots achètent presque seulement des coupes accessibles aux machines : les 3 équipes mécanisées sont débordées, celles au câble n'ont presque rien à faire.

D-0235 E5 prévoit la réponse : des équipes d'autres régions arrivent 14 jours après que la file a dépassé 2 mois, avec un surcoût de 20 %. Il manque le nombre d'équipes qui viennent et le moment où elles repartent.

Ce qui est bloqué : les renforts dans la partie complète, et le banc B3 (rejouer le passé).

Options vues : a) il en vient assez pour ramener la file sous 2 mois, et elles repartent quand elle y est ; b) un nombre fixe, par exemple une équipe par entreprise débordée, pour trois mois ; c) pas de renforts en temps normal, seulement après une tempête, et des équipes de départ réparties selon les coupes que les bots achètent vraiment.
Recommandation du développeur : a, qui ne demande aucun chiffre nouveau, non décidée.

**2. Test de l'échelle retirée.** Réglé : les tests du registre ont été mis à jour le 2026-12-23, l'échelle par classe a quitté le code.

### Remontée R-27 : objectifs communs de la carte libre, et moment où un objectif est atteint
Où : D-0252 (carte libre), D-0260 et D-0266 (panneau d'objectifs, V17), D-0263 (« Apprendre pas à pas »).

Constat : le panneau est dessiné, avec les quatre objectifs de chacun des cinq métiers. Le registre parle aussi d'objectifs communs à la carte libre, où l'on arrive après les quatre, mais ne les nomme pas. Le panneau dit donc que la carte libre n'a pas encore d'objectifs. La partie guidée affiche la même chose. Pour les objectifs des métiers, certains mots n'ont pas de seuil : « remplir une semaine complète de voyages », « écouler un stock avant qu'il se dégrade ».

Ce qui est bloqué : la suite des objectifs après les quatre du métier, et le panneau d'une partie en carte libre ou guidée.

Options vues : a) une liste courte et commune, par exemple finir une année sans dette en retard, posséder deux sortes d'actifs, traverser une tempête ou un été sec sans faillite ; b) pas d'objectif commun, le panneau disparaît après les quatre du métier ou propose un autre métier ; c) enchaîner sur les scores de D-0111.
Recommandation du développeur : b pour janvier, le changement de métier est déjà dans le panneau, non décidée.

### Remontée R-28 : valeurs par défaut des consignes, et ce que règle la vente des bois
Où : U-0101, U-0115, U-0024, D-0037, D-0122, D-0267 / écran des consignes (V6), noyau/src/supply/consignes.ts.
Constat : l'écran et l'enregistrement des consignes sont faits, mais quatre points ne sont pas écrits.
1. Vendre avant que le bois s'abîme (défaut de C1) : le registre ne dit pas combien de jours avant la dégradation.
2. Stock d'hiver (défaut de C6) : la consigne est active d'office, sans niveau (en semaines de consommation) ni date de début. À l'écran, ces deux champs sont vides.
3. Vente des bois : D-0037 règle le moment de la vente (dès la récolte, prix plancher, durée maximale) ; U-0024, marquée dépassée en partie, règle le canal de vente et le prix de retrait. L'écran suit D-0037.
4. Achats de la scierie : D-0037 fixe un volume et un prix par essence et diamètre ; U-0029 parle d'essence et qualité, et d'un budget par séance. L'écran suit D-0037, par semaine.
Ce qui est bloqué : l'effet des consignes C1 et C6 par défaut, donc la promesse « pas plus de 2 % de pertes par semaine d'absence », qui ne peut pas encore être vérifiée. Rien n'est bloqué tant que le joueur ne possède rien.
Options vues :
- a : fixer une valeur unique pour chacun (marge en jours, niveau en semaines, mois de début). Simple à expliquer au joueur.
- b : les déduire de ce que le jeu sait déjà (vitesse de dégradation selon l'essence et la saison, durée moyenne du ralentissement d'hiver). Plus juste, mais le joueur voit « automatique » au lieu d'un chiffre.
Recommandation du développeur : b pour la vente, car le délai change beaucoup entre l'été et l'hiver ; a pour le stock d'hiver, car le joueur doit voir un niveau et un mois à modifier. Pour les points 3 et 4, garder D-0037. Non décidée.

## Closes

### Remontée R-24 : des coupes trop grosses pour les petites scieries, et deux règles de combustibilité
Close le 2026-12-23 par D-0295. Construit : une coupe se vend en lots égaux de 1 000 m³ au plus, présentés ensemble ; une seule échelle de combustibilité, celle du type de peuplement, multipliée par l'état du sous-bois. Mesure et suite dans R-26.

### Remontée R-23 : ce que D-0289 à D-0292 laissent encore ouvert
Close le 2026-12-23 par D-0293 (douze réponses). Règles construites et testées. Branché dans la partie complète : réserve de trésorerie à 3 mois, charges annexes des ETF, chantiers arrêtés en période humide sans desserte. Reste à brancher : prix des sciages, acheteurs d'industrie, feu, besoin d'argent, coupe non exploitée, impôt, dégagement.


### Remontée R-22 : revue de tout ce qui reste à construire, en un bloc
Close le 2026-12-23 par D-0289 (économie), D-0290 (prix et argent), D-0291 (aléas) et D-0292 (forêt, joueur, écrans). Construit dans la partie complète : tours de camion par jour, rythme des coupes calé sur la récolte de référence, retrait et retour des invendus, desserte, paiement en quatre fois, CVO et frais de garderie, classes de diamètre. Le reste suit ; ce qui manque encore est dans R-23.

### Remontée R-21 : onze réponses pour enchaîner la forêt, les ventes, les chantiers et la scierie (T9)
Close le 2026-12-23 par D-0288 (fichier v2026-12-23.17), construite dans `noyau/src/partie-assemblee/`, sauf l'effet de la desserte sur le coût de débardage (R-22).


### Remontée R-20 : trop d'arbres meurent par rapport au repère national
Close le 2026-12-23 par D-0287 (la plus forte des deux mortalités, pas leur somme ; effet de sécheresse de moyenne 1 ; taux de l'IGN gardés ; M03-4 jugé sur le bassin avec bots et coupes), construite dans `foret/croissance.ts`.

### Remontée R-19 : valeurs qui manquent pour faire tourner une année complète (T9)
Close par D-0285 (2026-12-23, fichier v2026-12-23.16) : exposants mesurés, densité lue sur le plafond du type, effet année par région administrative, tableau des bots dans le fichier, stocks et trésoreries de départ, scieries par taille.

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
