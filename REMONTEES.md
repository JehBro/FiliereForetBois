# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-97 : « Scolytes dans l'Est », le bois scolyté ne passe presque pas par les scieries ; l'aide au joueur n'a pas d'usage
Où : U-0162, D-0381 P2 et P3, D-0378, D-0216 P5
Constat : D-0381 est construite. La forêt vient des 687 placettes à moins de 24 km, et l'épicéa fait 30 % du volume. Les foyers s'ouvrent chaque mois de la saison. La crise pèse maintenant sur la scierie du joueur, laissée en pilotage automatique :

| | Sans épidémie, partie 1 | Avec, partie 1 | Avec, partie 2 |
| --- | --- | --- | --- |
| Marche de la scierie sur trois ans | 86 % | 51 % | 68 % |
| Jours sans bois | 88 | 243 | 169 |
| Plus forte baisse du prix de l'épicéa sain | 18 % | 18 % | 22 % |

**1. Le point de calage de D-0381 P2 n'est pas atteint.** La scierie devrait recevoir des scolytés en continu. En trois ans, environ 99 % du bois scolyté vendu part au dehors, et la scierie du joueur n'en achète presque pas, alors qu'elle manque de bois. Les ventes, elles, s'étalent bien d'avril à octobre, avec un creux l'hiver.
La cause : le dehors paie le prix de la série sans retirer le transport (D-0378). Pour une scierie moyenne, ce qu'elle peut payer reste le plus souvent juste sous le prix demandé, et une petite scierie est loin en dessous. C'est le même défaut que dans une partie ordinaire, où l'épicéa se vend 9 à 29 % sous sa référence : aux coûts du jeu, le sciage des résineux blancs ne paie pas le bois à son prix. Retirer le transport au dehors ne suffit pas : à l'essai, avant D-0381, le prix de l'épicéa tombait de moitié et plus de 90 % du bois partait encore.
**2. Le joueur n'a aucun moyen de sortir du bois du bassin.** L'aide de 15 €/m³ lui est ouverte par D-0381 P3, mais il ne vend son bois coupé qu'aux scieries, aux acheteurs d'industrie et aux négociants du bassin. Les négociants la touchent déjà.
Ce qui est bloqué : rien. Le scénario se joue.
Options vues, point 1 :
A. Chercher le rendement et le coût de sciage des résineux, en même temps que ceux du chêne et du frêne (D-0377). Cela corrige aussi les parties ordinaires.
B. Dans ce scénario seulement, le dehors ne prend que le bois scolyté refusé par les scieries du bassin à un prix plus bas, fixé par une règle à écrire.
Options vues, point 2 :
A. Donner au joueur un troisième acheteur pour son bois coupé, « hors du bassin » : le prix au port, moins le transport, plus l'aide. C'est le calcul du négociant, sans sa marge ni ses conteneurs.
B. Laisser l'aide aux négociants seuls, et l'écrire.
Recommandation du développeur : A pour les deux points, non décidée.

### Remontée R-98 : protéger ses forêts du feu, et « Feu des Corbières » : valeurs absentes et lectures à confirmer
Où : U-0078, U-0163, D-0217, D-0232, D-0241, D-0289 P8, D-0334 P5
Constat : le joueur peut débroussailler une forêt depuis sa fiche, et une éclaircie récente la rend moins combustible. « Feu des Corbières » est construit, mais reste caché tant que le fichier n'a pas les deux surfaces du point 1.

**1. Deux surfaces manquent au fichier.**
a. `surface_joueur_sc3` : D-0217 C2 dit « environ 100 ha ».
b. La surface que le feu parcourt. Je l'ai nommée `surface_parcourue_feu_sc3`. Le vrai feu a parcouru environ 16 000 ha et en a détruit plus de 11 000 (S-0282). Avec 16 000 ha et 70 % de forêts détruites, le jeu en détruirait environ 11 200. Le réel compte aussi les garrigues et les landes ; le jeu ne brûle que des forêts.

**2. Le choix de D-0217 C2 est déséquilibré.** Débroussailler coûte 0,65 €/m² la première fois, soit 650 000 € pour 100 ha. Assurer les mêmes forêts coûte au plus environ 1 800 € par an. La trésorerie de départ couvre le plus cher des deux. Le scénario joué en entier sur la vraie carte, une partie par choix, sans autre action du joueur :

| | Rien | Assuré contre l'incendie | Tout débroussaillé |
| --- | --- | --- | --- |
| Valeur nette à l'ouverture | 818 000 € | 818 000 € | 818 000 € |
| Forêt détruite, sur 100 ha | 70 ha | 70 ha | 30 ha |
| Perte nette le jour du feu | 42 500 € | 6 300 € | 28 100 € |
| Valeur nette à la fin | 830 000 € | 862 000 € | 213 000 € |

Ses forêts valent environ 170 000 € : les débroussailler coûte près de quatre fois leur valeur. Dans le bassin, le feu traverse 16 000 ha et en détruit 10 900, près du réel.

**3. Ce que la spécification ne dit pas, non construit.**
a. Équiper un massif en pistes et en citernes (U-0078) : qui le décide, la longueur de piste par hectare et la part payée par l'État.
b. L'obligation de débroussailler près des maisons : le jeu ne connaît pas la surface concernée dans chaque parcelle.
c. La préparation des bots « selon leur archétype » (D-0217 C3) : aucun taux. Aucun ne débroussaille.
d. Laisser le bois brûlé sur place ou le broyer à ses frais (D-0217 C4) : aucun coût de broyage. Le joueur peut le vendre ou le laisser.
e. Aucun massif d'Occitanie n'est équipé contre le feu au départ (D-0334 P5), alors que D-0217 place le joueur en zone à risque DFCI. Il ne paie donc pas de cotisation dans ce scénario.

**4. Lectures à confirmer, construites.**
a. Le débroussaillement est fait le jour de la commande. L'entretien annuel se paie ensuite tout seul, jusqu'à ce que le joueur l'arrête ou ne puisse plus payer.
b. Une forêt débroussaillée compte comme une préparation complète ; les autres, comme aucune.
c. Toute coupe qui laisse la forêt debout compte comme une éclaircie pendant cinq ans.
d. La cotisation DFCI se paie sur les seules forêts des massifs équipés.
e. Le joueur a dix forêts privées : sept où le pin domine et trois taillis où le chêne domine.
f. Le feu traverse les forêts les plus proches du centre de la carte, près de Ribaute. Chacune est détruite en entier ou pas du tout : 7 sur 10 sans préparation, 3 ou 4 sur 10 débroussaillées. Dans un feu ordinaire, c'est une part des arbres qui meurt.
g. Après tout feu, dans toutes les parties, le pin se ressème seul 7 fois sur 10, et le propriétaire ne paie alors pas sa replantation.
h. Une forêt est « reconstituée » quand de jeunes arbres y poussent au 31 août 2029. Si le joueur ne fait pas dégager ses plants, ils ont cinq ans de retard (`retard_sans_degagement_ans`) : seuls ses taillis, qui repartent des souches, comptent alors. Une forêt vendue depuis ne compte plus.
i. Les prix et les coûts sont ceux d'aujourd'hui.
j. Les placettes IGN des cinq départements de D-0175 servent toutes, campagnes 2005 et suivantes : 5 151 entrent dans un type de peuplement. Pin d'Alep et pin parasol y comptent comme du pin maritime, et chêne vert comme du chêne pubescent (D-0289 P8). Ils poussent donc dans le jeu aussi vite que ces essences, ce qui est trop pour un pin d'Alep.
Ce qui est bloqué : l'ouverture de « Feu des Corbières » au joueur (point 1) ; la fin de U-0078 (point 3, a et b).
Options vues, point 2 :
A. Ne débroussailler qu'une part de chaque forêt, par exemple des bandes le long des voies, avec une surface à fixer. Le coût baisse, et le choix redevient réel.
B. Garder la surface entière, et chercher un coût à l'hectare propre aux travaux en forêt : celui du fichier vient du débroussaillement autour des maisons.
C. Laisser tel quel : le scénario montre surtout que l'assurance coûte peu.
Recommandation du développeur : pour le point 1, 100 et 16 000 ha ; pour le point 2, B d'abord, puis A si le coût reste trop haut ; non décidée.

### Remontée R-99 : avancer un chantier contre un surcoût, sans montant ni règle de priorité
Où : U-0145, D-0160 (S5), R05-16, D-0154
Constat : décaler un chantier est construit : tant qu'il n'a pas commencé, chaque demande le repousse d'un mois, et il reprend la file à sa nouvelle date. L'avancer demande « un surcoût, si une équipe est libre ». Deux choses manquent :
a. le montant du surcoût. Le fichier a 30 % pour un camion de renfort (`surcout_renfort_urgent`) et 20 % pour une équipe venue d'une autre région (`surcout_renfort_etf`), aucun pour un chantier avancé ;
b. le sens de « libre ». Une équipe libre prend d'elle-même le chantier suivant de la file : il n'y en a donc jamais une sans travail quand des chantiers attendent.
Ce qui est bloqué : la moitié « avancer » de U-0145.
Options vues :
A. Payer le surcoût fait passer le chantier en tête de la file : il prend la première équipe qui se libère. Les autres attendent un peu plus.
B. Payer le surcoût fait venir une équipe d'une autre région, comme un renfort. Le chantier commence après `delai_renfort_etf_jours`, sans retarder personne.
Recommandation du développeur : A, avec le surcoût de 30 % déjà décidé pour un camion urgent ; non décidée.

### Remontée R-100 : redessiner ses unités de gestion, ce que font une fusion inégale et une série
Où : U-0167, D-0198 K2 à K4
Constat : les règles de base existent (fusion de voisines identiques, découpe, série), mais ne sont pas branchées dans la partie. La découpe peut suivre les limites du cadastre : dans un bassin d'essai, deux unités sur trois couvrent plusieurs parcelles. C'est un travail technique de mon côté, car la partie ne garde aujourd'hui que la surface totale de chaque unité. Il manque deux règles :
a. la fusion de voisines de même type, mais d'âge ou de volume différents, le cas le plus courant. Le code la refuse ;
b. ce que change une série d'unités éloignées : rien ne dit quelles décisions se prennent pour toutes à la fois.
Ce qui est bloqué : la fusion et les séries de U-0167.
Options vues, point a :
A. La forêt fusionnée prend la moyenne à l'hectare, pondérée par la surface. Le joueur perd l'étalement des âges, donc des coupes.
B. Garder le refus : seules des voisines de même type et du même âge, à une tolérance près, se fondent. La tolérance est à fixer.
Options vues, point b :
A. Une série permet de donner un même ordre (coupe, assurance, débroussaillement) à toutes ses forêts d'un coup.
B. Une série n'est qu'un nom et une couleur sur la carte.
Recommandation du développeur : B pour le point a, A pour le point b ; non décidée.

## Closes

### Remontée R-96 : « Scolytes dans l'Est » se joue, mais ses forêts ont trop peu d'épicéa ; lectures à confirmer
Close par D-0381 (2027-01-01), construite : forêts tirées des placettes à moins de 24 km, relevées de 2005 à 2017 ; foyers de juillet à septembre en 2018, puis d'avril à septembre. Les lectures 3 à 8 sont confirmées. Nouvelles mesures et aide au joueur dans R-97.

### Remontée R-95 : aucune source ne donne un prix de sciage pour le pin sylvestre et le pin laricio
Close par D-0380 (2027-01-01), construite : leurs sciages prennent le prix du pin maritime, multiplié par le rapport des prix sur pied. Écart au prix de référence en deuxième année, moyenne de quatre parties par région, avant puis après : pin sylvestre de +66 à +12 % en Nouvelle-Aquitaine et de +58 à +22 % en Auvergne-Rhône-Alpes ; laricio de +44 à +18 % et de +65 à +17 %. Une partie diffère encore beaucoup d'une autre (de -14 à +46 %).

### Remontée R-94 : « Scolytes dans l'Est », la commune proposée
Close par D-0379 (2026-12-31) : le territoire est bâti autour de Saulcy-sur-Meurthe. Le scénario est construit, avec une contradiction sur la part d'épicéa et des lectures dans R-96.

### Remontée R-93 : la qualité des bois suit les classes de l'IGN ; le chêne, le frêne et les pins restent trop chers
Close par D-0377 (2026-12-31) : les lectures a et b sont confirmées, et toutes les années de relevé sont gardées. Le prix des sciages des pins manque de source : R-95. Le chêne et le frêne attendent un rendement et un coût de sciage, cherchés côté spécification. Le peuplier reste tel quel.

### Remontée R-92 : le creux du prix vient plus tôt, mais encore en retard, parce que la limite du vendeur oublie le transport
Close par D-0378 (2026-12-31), construite : dans un scénario historique, le dehors paie en forêt le prix de la série, sans en retirer le transport. Dans « Après Klaus », le pin passe d'environ 30 €/m³ à 14 à 17 €/m³ dès le premier trimestre, touche son plus bas fin 2009 (11,5 à 12 €/m³), puis remonte en 2010, sur deux parties dans les Landes et deux en Nouvelle-Aquitaine.

### Remontée R-91 : deux données manquent pour construire « Scolytes dans l'Est »
Close par D-0375 (2026-12-31) : la série de prix de l'épicéa est au fichier, et la scierie du joueur prend la ligne moyenne. La commune proposée est dans R-94.

### Remontée R-90 : le test et la décision ne disent pas la même chose de la valeur d'un dépôt aidé
Close par D-0376 (2026-12-31), construite : le dépôt garde sa pleine valeur, et l'aide compte dans le résultat au rythme de l'amortissement. Le test passe.

### Remontée R-89 : mesures demandées par D-0371 (partie ordinaire) et D-0372 (qualité des bois)
Close par D-0373 (2026-12-31), construite : la qualité vient des classes de l'IGN, région par région. Nouvelles mesures dans R-93.

### Remontée R-88 : le creux du prix vient tard, parce que les vendeurs refusent le prix du dehors
Close par D-0374 (2026-12-31), construite : le bois menacé se juge au prix du dehors, et les ventes aberrantes en m³. Le creux reste en retard : cause et mesures dans R-92.

### Remontée R-87 : « Après Klaus » se joue sur les vraies Landes, lectures à confirmer
Close par D-0371 (2026-12-29), construite : les lectures sont confirmées, et la part de forêt publique d'un vrai territoire est mesurée sur la couche « Forêts publiques » de l'ONF, diffusée par l'IGN. Dans les Landes de Sabres, elle fait 9,9 % de la forêt (0,6 % domaniale, 9,3 % communale et autres). Les bassins inventés gardent leur règle.

### Remontée R-86 : la série réelle ne fait pas baisser le prix du pin, parce que les achats du dehors ne comptent pas dans l'indice
Close par D-0371 (2026-12-29), construite : tous les achats du dehors comptent dans le prix affiché, et les lectures sont confirmées. Le prix du pin s'effondre, mais tard : causes dans R-88. Partie ordinaire remesurée dans R-89. Un test contredit la lecture d : R-90.

### Remontée R-70 : le hêtre et le frêne sont corrigés, le chêne et trois pins restent payables trop cher
Close par D-0372 (2026-12-29) : on mesure avant de corriger, et les prix de référence ne changent pas. Mesures dans R-89.

### Remontée R-85 : « Après Klaus » se joue, mais le prix du pin ne s'effondre pas, et l'aide au stockage est hors d'atteinte
Close par D-0370 (2026-12-29), construite : le dehors paie le prix réel du pin de chaque année, tout dépôt arrosé est aidé, les aides s'ouvrent au 2e mois et le scénario est proposé au joueur. Le prix du pin baisse encore trop peu : mesures et lectures dans R-86.

### Remontée R-84 : « Après Klaus » est construit, mais ses prix de 2008 le rendent injouable
Close par D-0369 (2026-12-29), construite : les coûts d'un scénario daté baissent avec ses prix, la grande ligne du dehors fait son offre à chaque séance sur le bois couché de gré à gré, et l'État aide le transport jusqu'au port. L'aide au stockage et les nouvelles mesures sont dans R-85.

### Remontée R-83 : d'où vient le bois d'industrie, six régions décomposées
Close par D-0367 (2026-12-29) : le jeu reste tel quel pour janvier. Le chêne pubescent, le charme et les autres feuillus ne vont pas en scierie, et le banc B6 montre l'écart à Agreste sans le juger.

### Remontée R-82 : entreprise certifiée et changement de ligne, lectures à confirmer et deux contradictions
Close par D-0368 (2026-12-29), construite : l'audit de chaîne de contrôle coûte 1 500 € par an, la grande ligne du joueur ne scie que des résineux, et toutes les lectures sont confirmées. Le prix des sciages certifiés reste libre, à observer en test.

### Remontée R-81 : une ligne de sciage neuve de la même taille, et ce qui manque pour en changer
Close par D-0364 (2026-12-29), construite : le joueur change la taille de sa ligne. Il paie la ligne et la différence de prix neuf du bâtiment, du parc et du terrain. L'ancienne ligne tourne pendant le délai du dossier ICPE, puis la scierie s'arrête six semaines. Lectures dans R-82.

### Remontée R-80 : le bois certifié a ses acheteurs, mais une scierie du joueur ne peut pas encore être certifiée
Close par D-0365 (2026-12-29), construite : le joueur certifie son entreprise au barème PEFC, et des clients demandent des sciages certifiés. Lectures et une contradiction sur l'audit dans R-82.

### Remontée R-79 : livrer ses coupes à sa scierie, lectures à confirmer
Close par D-0366 (2026-12-29) : lectures confirmées, pas de livraison automatique.

### Remontée R-78 : confier sa forêt à un gestionnaire, lectures à confirmer
Close par D-0366 (2026-12-29), construite : lectures confirmées, sauf la troisième. Le mandat est exclusif : le joueur reprend d'abord ses forêts en main pour vendre lui-même.

### Remontée R-77 : le rachat par le dehors fait monter la récolte, mais l'industrie pèse encore trop en Auvergne-Rhône-Alpes
Close par D-0363 (2026-12-29) : lectures confirmées, rien ne change avant la décomposition. Elle est faite pour les six régions, dans R-83.

### Remontée R-76 : redécouper ses parcelles, un délai manque
Close par D-0361 (2026-12-29) : l'avenant prend 6 mois ; les volumes s'ajoutent, les essences se mêlent selon le volume et l'âge selon la surface. Le redécoupage (U-0167) n'a plus de règle en attente.

### Remontée R-75 : gérer la forêt d'un autre est jouable, mais le volume permis ne laisse presque rien couper
Close par D-0361 (2026-12-29), construite : le volume se compte sur les cinq ans du contrat, et seules les forêts où une coupe est possible sont proposées. Lectures 1 à 7 confirmées, pas de réputation. Confier sa propre forêt (U-0111) est construit, lectures dans R-78.

### Remontée R-74 : l'industrie achète sur pied, mais trop bas pour les propriétaires
Close par D-0360 (2026-12-29), construite : une grande scierie du dehors rachète les lots restés invendus, et la part de l'industrie se compare à « industrie plus énergie » d'Agreste. Lectures confirmées. Nouvelles mesures dans R-77.

### Remontée R-73 : la nouvelle règle de taille des scieries en ferait disparaître dans trois régions
Close par D-0360 (2026-12-29) : l'ancienne règle de taille des scieries revient.

### Remontée R-72 : les séchoirs sont dans la partie, lectures à confirmer
Close par D-0362 (2026-12-29) : lectures confirmées, et ce qui ne passe jamais au séchoir est précisé. **Le séchage à l'air n'est pas construit** : sa durée (`duree_sechage_air_j`) sera fixée avec l'achat de cellules et la chaudière.

### Remontée R-71 : la Nouvelle-Aquitaine récolte trop peu parce que ses scieries sont pleines
Close par D-0358 (2026-12-29). **Un chiffre de cette remontée était faux** : les scieries du bassin peuvent scier 96 % de ce que la région scie, et non 80 %. La règle décidée sur ce chiffre est discutée dans R-73. La remarque du fondateur sur le bois d'industrie est devenue D-0359, construite et mesurée dans R-74.

### Remontée R-69 : nouvelles mesures, plus de lots vendus, et des négociants encore rares
Close par D-0356 (2026-12-28) : le repère se juge à la séance, la part vendue sur la vie du lot est affichée à côté, les négociants ne changent pas. Nouvelles mesures dans R-70, cause de la faible récolte de Nouvelle-Aquitaine dans R-71.

### Remontée R-68 : revendre et certifier une forêt, lectures à confirmer
Close par D-0357 (2026-12-28) : lectures 1 à 9 confirmées. Le stock d'un négociant compte maintenant au plus bas de son coût et de ce qu'il en tirerait. **Vendre une scierie viendra plus tard.**

### Remontée R-67 : audit de la chaîne de valeur, le hêtre se vend trop cher et le frêne pas assez
Close par D-0355 (2026-12-28), construite : prix des sciages par qualité pour le hêtre, le chêne, le frêne et le peuplier. Nouvelles mesures dans R-70.

### Remontée R-66 : ce qui manque aux stories dont la règle est déjà écrite
Close par D-0353 (2026-12-28). Revendre et certifier une forêt sont construits, lectures dans R-68. **Gérer la forêt d'un autre et redécouper ses parcelles ont maintenant leurs règles et ne sont pas encore construits.** Surveillance, gibier et plateforme de fret passent après janvier.

### Remontée R-65 : les forêts sont au bon prix au départ, puis montent avec le bois sur pied
Close par D-0350 (2026-12-28), qui demande un audit de la chaîne de valeur avant toute correction. L'audit est fait, ses résultats sont dans R-67.

### Remontée R-64 : les négociants sont branchés, mais presque inactifs même après une tempête
Close par D-0351 (2026-12-28), construite : une distance au port propre à chaque région, et l'impôt sur les bénéfices. Nouvelles mesures dans R-69.

### Remontée R-63 : parc à sciages, reports, aide et assurance, lectures à confirmer
Close par D-0354 (2026-12-28), construite : la consigne du carnet ne promet plus que ce qui est au stock ou dans le bois déjà au parc à grumes.

### Remontée R-62 : le séchage a sa demande, il lui manque les séchoirs du premier jour et une raison d'en acheter
Close par D-0352 (2026-12-28) : chaque scierie a ses séchoirs au premier jour. Les séchoirs sont maintenant dans la partie, lectures dans R-72.

### Remontée R-61 : la tempête fait baisser les résineux et le destructeur perd, mais les lots se vendent moins ; deux tests contredits
Close par D-0349 (2026-12-28), construite : une scierie sert d'abord les lots où son offre atteint le prix demandé. Les deux tests sont corrigés par le registre et passent. Nouvelles mesures dans R-69.

### Remontée R-60 : l'aide au renouvellement et le séchage ne peuvent pas encore être construits
Close par D-0348 (2026-12-28). L'aide est construite : un dossier après un feu, une tempête ou des scolytes, plus rien après une coupe ordinaire. Le séchage n'a que ses règles pures ; ce qui manque pour le brancher est dans R-62.

### Remontée R-59 : l'assurance des forêts est construite, lectures à confirmer
Close par D-0347 (2026-12-28), construite : l'indemnité ne dépasse plus la valeur des arbres détruits. Les autres lectures sont confirmées.

### Remontée R-58 : bois invendus, contrats à l'année et plusieurs scieries, lectures à confirmer
Close par D-0346 (2026-12-28). Les lectures sont confirmées et le lien de soutien provisoire est dans les paramètres.

### Remontée R-57 : un négociant bot ferait faillite sans avoir rien acheté
Close par D-0345 (2026-12-28) : les négociants sont branchés, et ne réservent un départ qu'avec un conteneur à remplir. Les règles pures sont écrites et testées. **Les négociants ne sont pas encore dans la partie** : c'est la prochaine étape, rien ne la bloque.

### Remontée R-56 : le carnet de commandes est construit, sans stock libre, et une commande ne rapporte rien de plus
Close par D-0344 (2026-12-28), construite : le parc à sciages a sa place, le comptant se vend 5 % moins cher, la scierie peut accepter seule ce qu'elle tient, et la pénalité porte sur ce qui manque. Les lectures sont dans R-63.

### Remontée R-55 : une tempête ne fait toujours pas baisser les prix, et la moitié des coupes ne partent pas
Close par D-0343 (2026-12-28), construite : les acheteurs offrent toujours ce qu'ils peuvent payer, et les reports suivent la part d'invendus. Les mesures refaites sont dans R-61.

### Remontée R-54 : mesures d'équilibre, les coupes se vendent mal et une tempête ne fait pas baisser les prix
Close par D-0337 (2026-12-28). Construit : la limite du bois menacé, les ventes aberrantes jugées entre elles, la mémoire des offres chez les vendeurs, les coupes reportées, et la valeur nette au plus bas. Le diagnostic demandé et les nouvelles mesures sont dans R-55 : une tempête ne fait toujours pas baisser les prix. Les lectures sont dans R-58.

### Remontée R-53 : plusieurs scieries, lectures à confirmer
Close par D-0341 (2026-12-28), construite : un bois sans destination va à la plus proche des scieries qui peut le scier, et le joueur envoie des grumes d'un parc à l'autre. Les autres lectures sont confirmées.

### Remontée R-52 : contrats, bois façonné des forêts publiques, cartes et boutique ; mesures et lectures à confirmer
Close par D-0339 et D-0342 (2026-12-28), construites : 0,89 est au fichier, un contrat se juge sur l'année, sa durée est un paramètre, la carte du jour change à minuit à Paris, et la boutique a ses textes et ses prix. Il manque l'adresse du lien de soutien.

### Remontée R-51 : le négociant, ce qui manque encore après D-0336
Close par D-0340 (2026-12-28). Les règles pures sont écrites. Le négociant n'est pas branché : son calcul est dans R-57.

### Remontée R-50 : le carnet de commandes n'a pas de commandes
Close par D-0338 (2026-12-28), construite sauf le stock libre de sciages, dont la capacité manque (R-56).

### Remontée R-49 : le négociant ne peut pas encore être construit
Close par D-0336 (2026-12-28). Construit : les forêts publiques vendent 47 % de leurs lots coupés, au bord de la route, et le chêne exporté est payé au prix du port. Ce qui manque encore au négociant est dans R-51.

### Remontée R-48 : taille des feux, valeurs proposées et lectures à confirmer
Close par D-0335 (2026-12-28), construite : les trois valeurs proposées sont au fichier, le repère de 20 000 ha est retiré, et un départ s'éteint plus difficilement les jours de danger extrême. Les lectures 5 à 13 sont confirmées. La mesure demandée pour le Sud-Ouest est dans R-52.

### Remontée R-47 : D-0332 et D-0333 sont construites ; des feux rares mais immenses, un test contredit, lectures à confirmer
Close par D-0334 (2026-12-28), construite : un feu démarre sur une partie de la parcelle et peut être éteint à son départ, une petite chance d'arrêt existe entre deux parcelles sans route ni piste, et les massifs de pin maritime de Nouvelle-Aquitaine sont équipés contre le feu dès la création du bassin. Le test corrigé passe, `taux_reduction_hiver` est retiré, et les deux constantes sont devenues des paramètres. Les lectures 5 à 16 sont confirmées. Agrandir sur un terrain voisin attend après janvier. Mesure de la taille des feux et valeurs proposées dans R-48.

### Remontée R-46 : le dépôt, le feu et les pertes sont branchés ; lectures à confirmer
Close par D-0333 (2026-12-28), construite : le dépôt est un terrain et un équipement, le joueur peut en avoir plusieurs, en forêt ou non, les agrandir, les revendre et les financer par un prêt, et la banque peut les saisir. Le feu passe à toutes les voisines sous le vent, et les secours peuvent l'arrêter sur une route. Les autres lectures sont confirmées. Reste le négociant (point 3). Mesures et lectures nouvelles dans R-47.

### Remontée R-45 : pistes fermées en période humide, les scieries du bassin manquent de bois
Close par D-0332 (2026-12-28), construite : places de dépôt limitées au bord des routes, bois bloqué sur les pistes et montré au joueur, desserte à renforcer, chantiers arrêtés en période humide et en danger de feu extrême, scieries qui font du stock avant la période humide. Mesures dans R-47.

### Remontée R-44 : les règles déjà décidées sont branchées (D-0327) ; ce qui leur manque et les lectures à confirmer
Close par D-0331 (2026-12-25), construite : bois tombé estimé à sa qualité d'arrivée, bords de tempête, feu qui se propage, scolytes du sapin et des pins, replantation après un sinistre, pertes reportées, impôt des entreprises de travaux et des transporteurs, camion gagé, dégagement décidé par le joueur. Le prix du bois d'industrie et le scénario du dehors attendent Q-0334. Le vol en réseau passe après janvier. Restent à mesurer : les chablis contre le scénario Klaus sur 20 graines, et la mémoire du serveur en ligne. Lectures nouvelles dans R-46.

### Remontée R-42 : le dépôt du joueur (V5) n'a pas assez de règles pour être construit
Close par D-0330 (2026-12-25), construite pour le joueur dans `depot-du-joueur.ts` et `stocks-et-transport.ts` : pistes fermées aux grumiers en période humide, dépôt posé sur la carte, destination dans la consigne C4, vente au dépôt. Reste le négociant (point 3). Effet mesuré dans R-45, lectures dans R-46.

### Remontée R-43 : textes et contenus qui manquent pour les cartes (V13), l'encyclopédie (V12) et l'inscription (V14)
Close par D-0329 (2026-12-25), le réglage « animations » est construit. Encyclopédie et cartes avec du texte de remplissage, une carte par fiche ; le joueur choisit la scierie qui reçoit une coupe, chacune a ses consignes. Le texte des conditions d'utilisation vient du projet de spécification.

### Remontée R-41 : D-0322 est branchée ; équipes, camions et marché du joueur, ce que les écrans V18, V19 et V7 ont demandé de lire
Close par D-0326 (2026-12-25) : passage progressif à la valeur de rendement, revente et saisie du matériel, licenciement et vente de bois au bord de la route sont dans la partie complète. Les lectures 7 à 12 sont confirmées, aucun réglage ne change (D-0324). Restent à construire : la réservation de voyages (point 6), le carnet et les contrats (point 7).

### Remontée R-40 : les échanges avec l'extérieur sont branchés ; un seul bois en profite, et la grande ligne du joueur reste à décrire
Close le 2026-12-24 par D-0322 (achats dehors en vrais lots au mélange du bassin, prix extérieur avec les travaux et la route, acheteur extérieur à 100 km, valeur de rendement après trois années réelles, lectures 9 à 16 gardées), construite dans `noyau/src/marche/exterieur.ts`, `noyau/src/economie/actifs.ts` et `noyau/src/partie-assemblee/exterieur-du-bassin.ts`. La grande ligne du joueur (point 7 de D-0322) a ses calculs, pas encore sa commande ni son écran. Le scénario du dehors (D-0324) attend Q-0334. Mesures dans R-41.

### Remontée R-39 : la vie des scieries est branchée ; valeurs à donner et lectures à confirmer
Close le 2026-12-24 par D-0320 et D-0321 (sur-mesure à 4 % de la production de la région, trois années passées tirées au départ, jugement à la date de chaque scierie, trois scieries en Centre-Val de Loire, prix de départ à la valeur comptable, bassin gardé à 100 000 ha, âge des sites, échanges avec un extérieur ; lectures 12 à 19 gardées), construites dans `noyau/src/bots/`, `noyau/src/economie/`, `noyau/src/marche/exterieur.ts` et `noyau/src/partie-assemblee/`. `parametres/complements.json` est supprimé : la surface forestière des régions est au fichier du registre. Mesures et lectures restantes dans R-40.

### Remontée R-38 : les scieries ferment en chaîne, et une vieille scierie ne coûte rien
Close le 2026-12-24 par D-0317, D-0318 et D-0319 (fin de vie jugée sur trois ans, sciages importés, cadence qui suit les prix, achats ralentis et coupes revendues quand le stock monte, valeur des lignes, des bâtiments et du terrain, taille des scieries calée sur la production de la région, salariés par ligne, sur-mesure local ; lectures 6 à 10 gardées), construites dans `noyau/src/bots/`, `noyau/src/economie/`, `noyau/src/marche/` et `noyau/src/partie-assemblee/`. Mesures, valeurs à donner et lectures restantes dans R-39. La diversification des scieries (D-0319 P3) reste pour après janvier.

### Remontée R-37 : posséder une scierie, ce que D-0256, D-0271 et D-0313 laissent ouvert
Close le 2026-12-24 par D-0314, D-0315 et D-0316 (crédit de trésorerie à l'achat, âge des lignes, enchères des biens saisis, aide à la replantation d'office, disparition des petites scieries), construites dans `parc-des-scieries.ts`, `valeur-des-scieries.ts`, `encheres.ts` et `marche-des-forets.ts`. Mesures et lectures restantes dans R-38. Restent à construire : séchoir, tri, boxes, arrosage, tronçonnage, carnet de commandes, changement d'équipements (U-0070), revente (U-0045), livraison de ses propres coupes à sa scierie (U-0155).

### Remontée R-36 : une forêt vaut deux fois le prix publié, et ce que D-0307 à D-0310 laissent ouvert
Close le 2026-12-24 par D-0313 (repère jugé sur la fourchette des prix, estimation nette de replantation et de frais, élasticités constantes de la demande de sciages et de l'offre de coupes, forêt saisie comptée à 70 %, filet de relance), avec D-0311 pour la fiche de prêteur. Construite dans `noyau/src/marche/`, `noyau/src/economie/preteurs.ts` et `noyau/src/partie-assemblee/`. Mesures et lectures restantes dans R-37 ; le réinvestissement des bots intégrés reste à construire.

### Remontée R-35 : retour, journal et finances, ce qui manque au registre
Close le 2026-12-24 par D-0309 (forêt saisie vendue par la banque, reste dû ou surplus ; carbone à 1 t par m³ ; vente signée comptée dans la valeur nette ; lectures 6 à 8 gardées), construite dans `emprunts.ts` et `patrimoine-du-joueur.ts`. Le tableau de sécurisation (D-0165), les pertes évitées (U-0105) et la revente (U-0045) restent à construire.

### Remontée R-34 : lectures faites en appliquant D-0303 et D-0304
Close le 2026-12-24 par D-0307, D-0308 et D-0310 (lectures gardées, taux des investisseurs forestiers, bois sciable par ligne et par qualité, estimation propre sans vente comparable, prix minimum à 70 %). Le réinvestissement des bots intégrés passe dans R-36.

### Remontée R-33 : le bois est trop cher pour les scieries, et la récolte baisse
Close le 2026-12-24 par D-0307 (prix des sciages branché, coupe invendue 10 % moins chère, qualité dans le prix). La récolte est revenue ; le prix des forêts passe dans R-36.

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
