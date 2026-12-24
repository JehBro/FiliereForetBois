# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-33 : le bois est trop cher pour les scieries, et la récolte baisse
Où : D-0303, D-0304, D-0302, D-0290 point 3, `noyau/src/partie-assemblee/bots.ts`, `outils/banc-b6/`.

Constat : une erreur de code enlevait 54 à 98 % du bois dans une partie des éclaircies, au lieu des 15 % demandés. Elle est corrigée, et c'est elle qui expliquait l'éclaircie de douglas à 14 700 €/ha. Une fois corrigée, trois mesures ne vont plus (40 000 ha, années 1 à 3) :
1. la récolte vendue baisse : Nouvelle-Aquitaine 60, 57 et 27 % de la récolte de référence, Auvergne-Rhône-Alpes 78, 54 et 60 % (une graine). L'éclaircie trop forte cachait ce manque ;
2. les scieries refusent le prix demandé, et ce n'est pas faute d'argent. Leur prix limite, calculé sur ce que rapportent les sciages, passe sous le prix estimé du bois sur pied. La troisième année en Nouvelle-Aquitaine, le chêne est estimé 168 €/m³ pour une limite moyenne de 146, le douglas 144 pour 134 ; une scierie accepte le prix dans moins de 1 cas sur 100 pour le chêne et 5 sur 100 pour le douglas. Les prix du bois montent parce que les scieries manquent de bois, alors que le prix des sciages ne suit pas (D-0293 P3 n'est pas encore branché) ;
3. une forêt se vend 18 700 €/ha en moyenne, contre 4 850 €/ha publiés (D-0303 admet 25 % d'écart ; trois graines).

Ce qui est bloqué : rien dans les écrans. Le calage de l'économie, donc l'équilibre du jeu, l'est.

Options vues :
a) brancher d'abord le prix des sciages (D-0293 P3), déjà décidé, puis remesurer : si les sciages montent avec le bois, les scieries peuvent de nouveau payer ;
b) faire baisser le prix demandé quand les coupes restent invendues : le marché se corrige seul, et la forêt perd de la valeur ;
c) revoir les prix de départ du bois sur pied ou les volumes par hectare du bassin, pour approcher les 4 850 €/ha.
Recommandation du développeur : a tout de suite, car c'est déjà décidé, puis b ou c selon la mesure, non décidée.

### Remontée R-34 : lectures faites en appliquant D-0303 et D-0304
Où : D-0303, D-0304, D-0288 P7, D-0284, `noyau/src/partie-assemblee/valeur-d-avenir.ts`, `coupes.ts`.

Constat : sept points ne sont pas complets dans le registre. Ce que fait le code en attendant :
1. les relevés de l'IGN rangent dans la première tranche d'âge les vieux arbres gardés à la coupe. Un semis d'un an paraissait donc fait de gros bois et bon à couper. Le code ne juge plus un peuplement mûr avant la deuxième tranche d'âge de `repartition_diametres` ;
2. « bois sciable » suit D-0288 P7 (diamètre minimal de sciage), pas le diamètre d'exploitabilité ; la qualité du bois ne joue pas sur le prix ;
3. le calendrier des éclaircies futures vient du rythme de coupe des forêts privées de plus de 4 ha (une tous les 6 ans environ) ;
4. le joueur et les propriétaires publics n'ont pas de taux d'actualisation : le code prend celui des investisseurs forestiers ;
5. dans la valeur nette, une forêt vaut le prix moyen à l'hectare des forêts de sa catégorie vendues ces sept dernières années (D-0131 point 5 : type, classe d'âge, exploitabilité). Une forêt irrégulière n'a pas d'âge : sa classe est celle de son bois sur pied. Sans vente comparable, le code prend le prix publié, 4 850 €/ha ;
6. le réinvestissement des bots intégrés n'est pas construit : il manque leur résultat annuel et leur taux ;
7. le prix minimum proposé par défaut laisse souvent la coupe du joueur invendue. Sur 500 jours et une graine en Nouvelle-Aquitaine, avant la correction de R-33 : 7 coupes vendues sur 29 à 100 % de l'estimation, 18 sur 29 à 70 % comme sans minimum.

Ce qui est bloqué : le point 6 seulement.

Options vues : pour le point 7, a) proposer 70 % de l'estimation par défaut ; b) garder 100 % et afficher la chance de vente.
Recommandation du développeur : garder 1 à 5 ; a pour le point 7, non décidée.

### Remontée R-35 : retour, journal et finances, ce qui manque au registre
Où : D-0268, D-0269, D-0270, D-0253 P3, D-0292 point 6, U-0049, U-0103, U-0105, `noyau/src/partie-assemblee/vue-des-finances.ts`, `client/src/vues/evenements.ts`.

Constat : les écrans V10, V9 et V8 fonctionnent, mais quatre morceaux ne sont pas construits, et quatre lectures ont été faites.
Pas construits :
1. signer un prêt. En cas d'impayé, la banque saisit une forêt (D-0064), mais le registre ne dit pas à qui elle va ensuite, ni ce qui se passe si la saisie ne couvre pas la dette. L'écran calcule la mensualité et le plafond, sans signature ;
2. le score S1, carbone en forêt (D-0128) : aucun coefficient ne figure dans le fichier de paramètres ;
3. le tableau de sécurisation (D-0165) ;
4. les pertes évitées par les consignes dans le résumé (U-0105) : le joueur n'a encore aucun stock à perdre. « Vendre » une forêt attend la revente (U-0045).
Lectures faites :
5. une vente de bois pas encore payée n'entre pas dans la valeur nette ; elle s'affiche à part (D-0026 dit « trésorerie et actifs »). Après une coupe finale, la valeur nette baisse donc d'un coup, puis remonte à chacun des quatre versements ;
6. une forêt ne s'amortit pas : sa valeur comptable est son prix d'achat ;
7. est « à surveiller » ce qui attend une décision du joueur : contre-proposition, coupe invendue, autorisation refusée, achat annulé faute d'argent. Le reste est une information ;
8. « valeur nette lissée » : la moyenne sur sept ans des prix de vente la lisse déjà, le code n'ajoute rien.

Ce qui est bloqué : la signature d'un prêt, donc l'entrée « scieur » (D-0256), et S1.

Options vues : pour le point 1, a) la forêt saisie est mise en vente par la banque et le reste de la dette court toujours ; b) elle revient à un propriétaire du bassin tiré au sort et la dette restante est effacée. Pour le point 5, a) garder ; b) compter les ventes signées dès la signature : la valeur nette ne plonge plus après une coupe.
Recommandation du développeur : a pour le point 1, car le joueur voit sa forêt sur le marché et la faute coûte vraiment ; b pour le point 5, car une créance est un bien ; garder 6 à 8, non décidée.

## Closes

### Remontée R-32 : banc B6, ce qu'il faut pour juger une dérive
Close le 2026-12-23 par D-0305 (seuils repris du banc B2, sinon deux fois l'écart entre graines ; définition d'une faillite ; tables multipliées en bloc), construite dans `noyau/src/bancs/banc-b6.ts` et `outils/banc-b6/`.

### Remontée R-31 : achat de forêt et expertise, lectures faites pour avancer
Close le 2026-12-23 par D-0304 (erreur de 1,5 fois sans expertise, titulaire de la priorité tiré à parts égales, valeur d'avenir, bots acheteurs, annonce retirée après douze mois, scierie qui offre ce qu'elle peut payer), construite dans `noyau/src/partie-assemblee/`. Lectures restantes dans R-34.

### Remontée R-30 : une forêt se vend deux à trois fois moins cher que le bois qui est dessus
Close le 2026-12-23 par D-0303 (sol nu, plus le plus fort entre le bois du jour et sa valeur d'avenir), construite dans `noyau/src/marche/forets.ts`. L'écart avec le prix publié est repris dans R-33.

### Remontée R-29 : quelle distance pour « une piste à portée de treuil » ?
Close le 2026-12-23 par D-0306 (la lecture du code est gardée : un itinéraire de débardage existe selon l'IGN).

### Remontée R-28 : valeurs par défaut des consignes, et ce que règle la vente des bois
Close le 2026-12-23 par D-0299 (délai de vente calculé selon l'essence et la saison, affiché « automatique » avec son nombre de jours ; stock d'hiver de quatre semaines à partir de novembre ; D-0037 l'emporte), construite dans `noyau/src/supply/`.

### Remontée R-27 : objectifs communs de la carte libre, et moment où un objectif est atteint
Close le 2026-12-23 par D-0298 (pas d'objectif commun en janvier, un autre métier est proposé après les quatre ; seuils fixés). Règles et textes construits ; elles serviront quand le joueur pourra agir.

### Remontée R-26 : renforts d'équipes de travaux forestiers, et une échelle retirée encore testée
Close le 2026-12-23 par D-0297, D-0300 et D-0301 (renforts après 14 jours, prix majoré ; une équipe au câble au plus, en montagne ; forêts trop escarpées jamais vendues), construites dans la partie complète. Récolte sur 40 000 ha, en part de la référence, années 1 à 4, une seule graine : Nouvelle-Aquitaine 99, 99, 71 et 64 % ; Auvergne-Rhône-Alpes 106, 106, 102 et 96 %.

### Remontée R-25 : formes des parcelles et du réseau de desserte, choix faits sans spécification
Close le 2026-12-23 par D-0296 et D-0301 (îlots de 7 à 60 ha, cours d'eau tracés avant le relief, plans d'eau sur le réseau, altitude limite de la forêt, calage sur la BD TOPO et le Parcellaire Express). Les règles de contrôle sont écrites (`noyau/src/preparation/formes.ts`) ; le générateur est à refaire en conséquence.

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
