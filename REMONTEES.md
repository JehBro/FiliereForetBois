# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-61 : la tempête fait baisser les résineux et le destructeur perd, mais les lots se vendent moins ; deux tests contredits
Où : D-0343 P1, P2 et P4, D-0184 (tests/bots, decider.test.ts), D-0317 P4, D-0211 T2a.

**Deux tests contredits.** D-0343 P1 dit qu'un acheteur offre toujours ce qu'il peut payer, même quand sa limite passe sous le prix plancher. Deux tests plus anciens demandent le contraire, « pas d'offre sur un lot dont le plancher la dépasse » pour une scierie et « rien au-delà de sa limite » pour un industriel. Je les ai laissés tels quels et déclarés comme rouges attendus.

**La tempête.** Mêmes parties avec et sans tempête majeure, bassins de 100 000 ha, six parties, deux régions. Le bois tombé représente deux ans et demi à sept ans de récolte.

| Prix du bois sur pied, départ = 1 | un an après, avec | sans | deux ans après, avec | sans |
| --- | --- | --- | --- | --- |
| Résineux (épicéa, sapin, pin maritime) | 0,91 | 1,03 | 0,94 | 1,09 |
| Feuillus (hêtre, chêne, châtaignier) | 1,13 | 1,10 | 1,20 | 1,15 |

Les résineux baissent donc, de 12 % au bout d'un an par rapport à la même partie sans tempête, et jusqu'à 31 % dans le cas le plus fort. D-0211 T2a attend au moins 30 %. Les feuillus ne baissent pas. Deux ans après, 66 à 79 % du bois tombé est encore au sol.

**Les lots vendus.** Quatre parties de deux ans, 100 000 ha, sans tempête. Le repère de D-0343 P4 est de 84 % des lots vendus et 4,18 offres par lot.

| | N.-Aquitaine avant | après | Auvergne-Rhône-Alpes avant | après |
| --- | --- | --- | --- | --- |
| Lots à scier vendus à une séance | 37 et 27 % | 21 et 13 % | 37 et 29 % | 34 et 29 % |
| Lots de la première année vendus en fin de compte | 42 et 31 % | 38 et 29 % | 83 et 72 % | 75 et 71 % |
| Offres par lot qui en reçoit au moins une | non mesuré | 2,8 et 3,4 | non mesuré | 5,2 et 4,6 |

Par séance, aucune région n'est dans les 63 à 100 % de la tolérance. En fin de compte, l'Auvergne-Rhône-Alpes y est. Deux causes se voient dans les relevés :
1. **Les offres trop basses occupent la place.** Une scierie au stock plein n'achète qu'un volume limité par mois (D-0317 P4), et son argent est compté. Elle remplit maintenant ce volume et ce budget avec des offres basses que le vendeur refusera. Les lots écartés pour cette raison passent, en Nouvelle-Aquitaine, de 70 et 113 à 800 et 275 pour le volume, et de 93 et 229 à 213 et 1 210 pour le budget.
2. **Les forêts publiques reportent beaucoup moins de coupes** (D-0343 P3), donc il y a plus de lots en vente pour les mêmes scieries. Elles vendent davantage au bord de la route, 42 000 à 51 000 m³ la deuxième année en Nouvelle-Aquitaine au lieu de 2 000 à 3 000.

**Destructeur contre prudent (D-0343 P5).** Nouvelle-Aquitaine, 100 000 ha, 30 ans, une seule partie par joueur, départ à 200 000 €. Le prudent finit à 526 000 €, le destructeur à 120 000 €. Le destructeur est devant pendant dix ans (316 000 € contre 292 000 €), puis tombe à 88 000 € à quinze ans et ne remonte pas. **Replanter à ses frais suffit donc à punir la coupe rase répétée, sans prime à la prudence.** À confirmer avec d'autres graines et une autre région.

Sur ces 30 ans sans joueur, aucun bois ni argent créé ou perdu, et le bois sur pied tient (180 m³/ha au départ, 171 vers la fin). La récolte fait 257 000 m³ par an, pour 361 000 de référence.

**Le prix des forêts (D-0343 P6).** Corrigé le 2026-12-28 : j'avais comparé à un repère remplacé (4 850 €/ha) et écrit que l'écart était là dès les premières ventes. C'est faux. La mesure juste et sa cause sont dans R-65.

Ce qui est bloqué : le repère d'invendus du banc B2, et T2a pour les feuillus.

Options vues pour les lots :
- (a) **Une scierie remplit d'abord son mois et son budget avec les lots où son offre atteint le prix demandé au départ**, puis dépose ses offres basses avec ce qui lui reste. Les vendeurs entendent toujours les offres basses.
- (b) **Une offre basse ne compte ni dans le mois ni dans le budget.** Si plusieurs passent d'un coup, la scierie achète trop.
- (c) Laisser ainsi : le bois mal placé reste invendu, surtout en Nouvelle-Aquitaine.

Recommandation du développeur : (a), et corriger les deux tests selon D-0343. Non décidée.

### Remontée R-62 : le séchage a sa demande, il lui manque les séchoirs du premier jour et une raison d'en acheter
Où : D-0348 P2, D-0182, D-0344, U-0134, D-0243 P6.

Constat. Les règles pures sont écrites et testées (part de la demande séchée, prix de départ du sec), mais le séchage n'est pas branché dans la partie. Il manque :
1. **Qui a un séchoir le premier jour.** Quand une famille de sciages ne se demande plus que sèche, une scierie sans séchoir n'a plus d'acheteur pour elle. Rien ne dit si les scieries du bassin en ont, ni si le joueur en trouve un dans celle qu'il achète.
2. **Ce que devient un sciage vert dont personne ne veut** : se vend-il moins cher à quelqu'un qui le sèche, ou pas du tout ?
3. **Ce que le séchoir rapporte.** Le prix de départ du sec est celui du vert plus l'énergie dépensée. Le joueur récupère donc son énergie, et jamais le prix du séchoir (300 000 € dans les paramètres). L'écart ne se creuse que si le sec manque.
4. **La place.** Le séchage à l'air dure 6 à 32 semaines et occupe le parc à sciages. À confronter à la place de ce parc.
5. La story U-0134 est toujours marquée « à réécrire ».

Ce qui est bloqué : U-0134.

Options vues :
- (a) **Chaque scierie du bassin, celles à vendre comprises, a au départ le séchoir qu'il faut pour sa production.** Le marché démarre à l'équilibre. Le joueur gère ses cellules et en achète s'il s'agrandit.
- (b) **Personne n'en a, et le vert se vend avec une décote à un sécheur du dehors.** Acheter un séchoir devient un vrai choix, payé par cette décote. Il faut donner la décote.
- (c) Pas de séchage en janvier : tout se vend comme aujourd'hui.

Recommandation du développeur : (b), parce que la décision d'investir y a un sens pour le joueur et que les scieries bots n'ont rien de plus à gérer. Non décidée.

### Remontée R-63 : parc à sciages, reports, aide et assurance, lectures à confirmer
Où : D-0343 P3, D-0344, D-0347, D-0348 P1, U-0154, U-0140.

Ce qui est bloqué : rien. C'est construit avec les lectures suivantes.

Parc à sciages :
1. **Rien ne change tant que le joueur ne règle rien** : les sciages sans commande partent tout de suite, 5 % moins cher. Deux cases dans l'onglet « Carnet » : accepter seul ce que la scierie peut tenir, garder au parc ce qui n'est pas commandé. Quand le parc est plein, le surplus part au comptant.
2. Les 5 % de moins ne touchent que les scieries du joueur. Les autres n'ont pas de carnet : leur appliquer la baisse reviendrait à changer le prix de tout le bassin.
3. « Ce que la scierie peut tenir » se juge produit par produit (une famille dans une essence), au rythme de la semaine passée. **La consigne peut donc se tromper** : si l'essence manque la semaine suivante, la commande part en retard. C'est arrivé lors de l'essai dans le navigateur.
4. Les sciages mis de côté pour une commande occupent aussi le parc.
5. Un stock de sciages compte dans la valeur nette au prix du comptant.

Reports :
6. La part de coupes reportée d'un petit propriétaire est celle de ses lots invendus parmi ses lots invendus et ses ventes récentes. Chaque coupe est tirée au sort avec cette chance.
7. Une forêt publique ou un grand propriétaire ne représente pas la coupe d'une unité tant que son lot invendu est là.

Aide au renouvellement :
8. Un bot dépose toujours son dossier. **Le joueur a trois ans pour cliquer**, depuis la fiche de sa forêt. Passé ce délai, il perd l'aide. Un dossier demandé est toujours accordé.
9. Une forêt qui se ressème seule n'ouvre pas de dossier : il n'y a pas de travaux à payer.
10. La fiche d'encyclopédie de l'aide n'est pas écrite.

Assurance :
11. La valeur des arbres détruits est celle de la forêt (D-0303) moins son sol nu, au prorata du bois tombé. Elle comprend ce que de jeunes arbres vaudront plus tard.

Recommandation du développeur : garder ces lectures, non décidée. Pour le point 3, la consigne pourrait ne compter que le bois déjà au parc de la scierie.

### Remontée R-64 : les négociants sont branchés, mais presque inactifs même après une tempête
Où : D-0345 (P1 à P4 et condition de réouverture « Les négociants restent inactifs, même après une tempête »), D-0340.

Constat. Trois négociants par région achètent au bord de la route et expédient en conteneurs, avec leurs comptes. Mesures sur deux ans, bassins de 100 000 ha :

| Bois acheté en deux ans | sans tempête | avec une tempête majeure |
| --- | --- | --- |
| Nouvelle-Aquitaine | 0 à 100 m³ | 0 à 580 m³, aucun départ de conteneur |
| Auvergne-Rhône-Alpes | 0 à 100 m³ | environ 120 à 1 000 m³, 1 à 8 départs réservés |

Aucun ne fait faillite, aucun bois ni argent créé ou perdu. La cause est le prix : le trajet de 300 km jusqu'au port, l'empotage et la marge coûtent plus que l'écart entre le prix du bassin et celui de l'export, même quand la tempête fait baisser les résineux. La condition de réouverture est donc atteinte.

Lectures que j'ai faites, à confirmer :
1. Le prix à l'export est le prix de référence sur pied augmenté du coût moyen d'exploitation.
2. Un conteneur peut mélanger les essences ; on compte en équivalents-conteneurs.
3. Le nombre de négociants ne suit pas la taille du bassin.
4. À prix égal, une scierie passe avant un négociant.
5. Un négociant ne paie pas d'impôt sur ses bénéfices.
6. Il n'achète pas les coupes publiques sur pied qui contiennent du chêne, ni le bois bloqué sur une piste en saison humide.

Ce qui est bloqué : rien. Le débouché après tempête n'existe presque pas.

Options vues :
- (a) **Laisser ainsi.** Le négociant est un acheteur de secours, rare. Après une tempête, le joueur ne peut pas compter sur lui.
- (b) **Faire monter le prix à l'export quand le bassin est saturé**, avec une source sur les volumes exportés après Klaus ou Lothar.
- (c) **Une distance au port propre à chaque région.** Un bassin proche d'un port en profiterait, un bassin de montagne non.

Recommandation du développeur : (c), parce que c'est un fait vérifiable et non un réglage. Non décidée.

### Remontée R-65 : les forêts sont au bon prix au départ, puis montent avec le bois sur pied
Où : D-0343 P6, D-0313 P2 (`fourchette_prix_forets_ha`, 90 % des ventes entre 720 et 14 400 €/ha), D-0307 P4.

Constat.
- **Au départ, le repère est tenu** : sur les deux premières années, 91 % des ventes (Auvergne-Rhône-Alpes) et 93 % (Nouvelle-Aquitaine) sont dans la fourchette, médiane de 3 400 à 4 700 €/ha.
- **Les volumes sont bons** : 177 m³/ha en Nouvelle-Aquitaine comme à l'inventaire forestier, 237 en Auvergne-Rhône-Alpes pour 244. Les prix de départ du bois sur pied sont ceux de la source S-0151.
- **Après 30 ans, il ne reste que 64 % des ventes dans la fourchette**, médiane 9 900 €/ha.
- **La cause est le prix du bois sur pied.** En deux ans environ, il monte jusqu'à ce que les scieries peuvent payer, puis il y reste : le hêtre finit autour de trois fois son prix de départ, le chêne autour de deux fois, les pins entre 1,5 et 2 fois. Le frêne, lui, baisse. Les prix de départ des sciages et ceux du bois sur pied ne vont donc pas ensemble, essence par essence.

Ce qui est bloqué : D-0343 P6 sur la durée d'une partie, et l'équilibre entre le propriétaire et le scieur, puisque tout l'écart passe au premier.

Options vues :
- (a) **Recaler, essence par essence, le prix de départ des sciages ou le rendement de sciage** pour qu'une scierie moyenne puisse payer juste le prix de départ du bois sur pied. Les prix restent alors stables sans choc.
- (b) **Partir du prix du bois sur pied que les scieries peuvent payer.** Les forêts valent alors plus cher dès le premier jour, au-dessus de la fourchette.
- (c) **Diviser par deux les prix du bois sur pied** : 94 à 96 % des forêts sont dans la fourchette au départ, mais le prix remonte ensuite de la même façon.
- (d) **Faire suivre à la fourchette le prix du bois.** Le repère passe, le déséquilibre reste.

Recommandation du développeur : (a), en commençant par le hêtre. Non décidée.

### Remontée R-66 : ce qui manque aux stories dont la règle est déjà écrite
Où : U-0045, U-0080, U-0110, U-0111, U-0132, U-0136, U-0152, U-0167, U-0171, U-0172.

**Stories non branchées, et pourquoi :**
1. **Revendre une forêt (U-0045).** `decote_revente` vaut 0,5 : le joueur vendrait sa forêt à la moitié de sa valeur. Or une forêt saisie par la banque se vend à sa pleine estimation (D-0309, D-0316) : mieux vaudrait se laisser saisir que vendre. La décote vaut-elle pour les forêts, ou seulement pour le matériel ?
2. **Certifier sa forêt (U-0136).** Il manque au fichier les surfaces maximales de coupe rase (S-0194 donne 2, 5 et 10 ha), ce que sont les « conditions » qui permettent 10 ha, et la durée d'une suspension. Sans ces règles, la certification serait un cadeau : 20 € d'entrée pour dix points d'aide en plus.
3. **Surveiller par satellite et par LiDAR (U-0171, U-0172).** Aucune valeur au fichier pour `delai_carte_publique_deperissement`, `avance_detection_jours`, `cout_surveillance_ha_an`, `cout_lidar_ha` et `reduction_erreur_estimation`.
4. **Gérer la forêt d'un autre, ou confier la sienne (U-0110, U-0111).** Durée, préavis et taux sont écrits (D-0226). Rien ne dit comment un propriétaire bot fixe ses objectifs, en particulier le volume maximal par an, ni combien d'offres il publie.
5. **Dégâts de gibier (U-0080).** La pression de gibier par massif n'est pas dans le bassin.
6. **Redécouper ses parcelles (U-0167).** Rien ne dit ce que devient l'âge quand on réunit deux peuplements différents.
7. **Plateforme de fret (U-0132).** Elle a besoin des prévisions de production, pas construites.

**Couper sans autorisation (U-0152), construit, avec ces lectures :**
1. Le contrôle vient à une date tirée dans l'année qui suit la première vente, et une seule fois.
2. L'amende vaut 4,5 fois le prix de vente des bois, sans dépasser le plafond par hectare. C'est le maximum légal, pris à chaque fois.
3. Une coupe retirée avant d'être vendue ne laisse pas de trace.
4. Un contrat, une aide ou une autorisation future n'en souffrent pas.

Pas construits : l'arrêt du chantier et la saisie du matériel ; le défrichement, car rien ne dit à quoi sert un terrain défriché ; la non-reconstitution, car le jeu replante d'office après une coupe finale.

**Changer de traitement (U-0038), construit, avec ces lectures :**
1. Vers l'irrégulier, le changement vaut tout de suite et ne coûte rien. Vers le régulier, il commence à la coupe finale.
2. Le choix n'existe que pour les chênaies, les autres feuillus et les résineux de montagne (D-0020).
3. Une forêt de feuillus irrégulière redevient une chênaie si le chêne y domine, et sinon un peuplement d'autres feuillus.
4. La fertilité du terrain ne change pas ; seule sa traduction dans la nouvelle loi de croissance change.

Ce qui est bloqué : les sept stories du premier point.

Options vues, pour la plus gênante, la revente d'une forêt :
- (a) **Aucune décote** : le vendeur paie ses frais de vente et attend un acheteur, comme n'importe quel propriétaire du bassin.
- (b) La décote de 0,5 s'applique, et une forêt saisie la subit aussi.
- (c) Une décote plus faible, propre aux forêts, à sourcer.

Recommandation du développeur : (a). La machine est déjà là, puisque les forêts saisies passent par le même marché. Non décidée.

## Closes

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
