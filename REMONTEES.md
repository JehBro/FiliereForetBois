# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-81 : une ligne de sciage neuve de la même taille, et ce qui manque pour en changer
Où : U-0070, D-0068, D-0243 P7, D-0316 P3, D-0322 P7.

**Ce qui est fait.** Le joueur peut remplacer la ligne de sa scierie par une neuve de la même taille, avec ou sans prêt. Une vieille ligne perd de la cadence et coûte plus d'entretien : jusqu'ici, le joueur ne pouvait que subir cette usure, alors que les bots rachetaient déjà leurs lignes.

Lectures à confirmer :
1. Même prix que pour un bot : la part « lignes » du prix neuf de la scierie.
2. En service le jour même, comme chez un bot. Aucun dossier ICPE, puisque la puissance ne change pas.
3. L'ancienne ligne ne se revend pas, et les séchoirs gardent leur âge.

**Ce qui manque pour passer d'une petite ligne à une moyenne.** La règle dit le prix, le seuil de diamètre, la capacité et le délai ICPE. Elle ne dit pas :
- si le bâtiment, le parc et le terrain d'une petite scierie suffisent à une ligne plus grande, ou s'il faut payer la différence ;
- si la scierie s'arrête pendant les travaux, ou tourne avec son ancienne ligne jusqu'à la mise en service ;
- si les salariés en plus arrivent le jour de la mise en service.

Ce qui est bloqué : le changement de taille (reste de U-0070), et la grande ligne du joueur (D-0322 P7) pour les mêmes raisons.

Options vues :
- (a) **Payer la différence de prix neuf pour le bâtiment, le parc et le terrain ; l'ancienne ligne tourne jusqu'à la mise en service ; les salaires suivent la ligne en service.** Cohérent avec le prix d'une scierie, et le délai se voit sans ruiner le joueur.
- (b) Payer la ligne seule. Plus simple, mais agrandir une petite scierie coûterait bien moins cher que d'en acheter une moyenne.
- (c) Ne pas permettre le changement de taille en janvier : pour grandir, on achète une autre scierie, ce que le jeu permet déjà.

Recommandation du développeur : (a), non décidée. (c) tient l'échéance sans rien casser si le temps manque.

### Remontée R-80 : le bois certifié a ses acheteurs, mais une scierie du joueur ne peut pas encore être certifiée
Où : U-0137, U-0138, D-0158 (C2 et C3), D-0244 P4, R07-16.

**Ce qui est fait.** La moitié des scieries bots (`part_scieries_bots_certifie`) n'achète plus que du bois rond certifié. Le joueur voit lesquelles, et combien elles sont, au moment de certifier une forêt. Mesuré sur cinq ans avec une graine : environ un tiers du bois à scier mis en vente est certifié (0,32 en Nouvelle-Aquitaine, 0,37 en Auvergne-Rhône-Alpes). Le volume scié bouge peu : 2 à 3 % de moins en Nouvelle-Aquitaine, inchangé en Auvergne-Rhône-Alpes. Aucune scierie de plus ne ferme.

**Ce qui manque.** La cotisation d'une scierie certifiée « suit le barème PEFC (S-0193) ». Ce barème n'est pas dans le fichier de paramètres : seul le coût de l'audit y est. Sans lui, le joueur ne peut pas certifier sa scierie.

Ce qui est bloqué : U-0137, et la partie « sciages » de U-0138. J'ai laissé de côté la demande de sciages certifiés (`part_demande_certifiee`) : les bots certifiés la serviraient, et le joueur en serait exclu sans pouvoir y remédier.

Lectures à confirmer :
1. Une scierie bot qui n'achète que du certifié est elle-même certifiée en chaîne de contrôle.
2. Le bois qu'elle achète hors du bassin n'est pas contrôlé : on ne sait pas s'il est certifié.
3. Elle ne signe pas de contrat avec un joueur exploitant : il revend du bois acheté, qui a perdu sa mention.

Options vues :
- (a) **Ajouter le barème S-0193 au fichier de paramètres** (une ligne par tranche de chiffre d'affaires : base et part variable). U-0137 et U-0138 se terminent ensuite sans autre question.
- (b) Un coût unique par taille de scierie. Plus simple, mais sans source.

Recommandation du développeur : (a), non décidée.

### Remontée R-79 : livrer ses coupes à sa scierie, lectures à confirmer
Où : U-0155, D-0165 (R1 et R2).

Le joueur qui possède une forêt et une scierie peut maintenant livrer une coupe à sa scierie, sans la mettre en vente. La règle ne disait rien des points suivants. J'ai pris la lecture la plus simple.

1. Le « prix de référence » inscrit dans les comptes de la scierie est l'indice du marché du jour, appliqué au bois de cette coupe.
2. Les contributions du propriétaire restent dues, comme pour une vente.
3. La coupe entière va à une seule scierie, et seulement si cette scierie sait scier toutes ses essences.
4. Une livraison qui attend une autorisation ne peut pas partir sans elle, alors qu'une vente le peut.
5. Rattacher une forêt à une scierie ne fait que proposer cette scierie d'abord. Les équipes, les camions et le dépôt du joueur servent déjà son propre bois en premier : il n'y avait rien à rattacher de plus.
6. Hors de cette story, une lecture de négociation : un vendeur bot tient sa contre-proposition pendant `delai_relance_jours`, même si le marché monte. Avant, il pouvait refuser le lendemain le prix qu'il venait de proposer.

Ce qui est bloqué : rien.

Options vues :
- (a) **Garder ces lectures.**
- (b) Livrer automatiquement chaque coupe d'une forêt rattachée à sa scierie. Moins de gestes, mais le joueur ne compare plus avec le marché.

Recommandation du développeur : (a), non décidée.

### Remontée R-78 : confier sa forêt à un gestionnaire, lectures à confirmer
Où : U-0111, D-0361, D-0353 P4.

Le joueur peut maintenant confier ses forêts : il fixe un volume maximal et la part versée au gestionnaire. La règle ne disait rien des points suivants. J'ai pris la lecture la plus simple.

1. Le contrat couvre **toutes** les forêts du joueur, y compris celles qu'il achète ensuite.
2. Le gestionnaire vend une coupe entière ou rien : si elle dépasse le volume restant, il ne la fait pas.
3. Le joueur peut encore vendre une coupe lui-même. Il ne doit alors rien au gestionnaire.
4. Quand le joueur reprend sa gestion, une coupe déjà mise en vente mais pas encore vendue ne rapporte plus rien au gestionnaire.
5. Après cinq ans, le contrat continue d'année en année, et chaque année ajoute un cinquième du volume. La même règle vaut quand le joueur gère la forêt d'un autre.
6. « Un propriétaire bot de même taille » : le propriétaire privé dont la surface est la plus proche de celle du joueur.

Ce qui est bloqué : rien.

Options vues :
- (a) **Garder ces lectures.**
- (b) Permettre de confier une forêt et pas une autre (point 1). Plus souple pour un joueur qui a beaucoup de parcelles, mais un volume à fixer pour chacune.

Recommandation du développeur : (a), non décidée.

### Remontée R-77 : le rachat par le dehors fait monter la récolte, mais l'industrie pèse encore trop en Auvergne-Rhône-Alpes
Où : D-0360 (conditions de réouverture), D-0359, D-0321 P4.

Une grande scierie du dehors rachète maintenant les lots restés invendus, de toutes les essences. Mesures sur deux ans sans tempête, bassins de 100 000 ha, deux graines par région :

| | N.-Aquitaine avant | maintenant | Auvergne-Rhône-Alpes avant | maintenant |
| --- | --- | --- | --- | --- |
| Récolte, année 1 | 252 000 et 253 000 m³ | 290 000 et 296 000 m³ | 246 000 et 260 000 m³ | 255 000 et 260 000 m³ |
| Récolte, année 2 | 284 000 et 270 000 m³ | 328 000 et 275 000 m³ | 216 000 et 246 000 m³ | 235 000 et 244 000 m³ |
| Référence | 361 000 m³ | 361 000 m³ | 251 000 m³ | 251 000 m³ |
| Lots rachetés par le dehors, par an | 5 à 9 | 125 à 180 | 1 à 4 | 10 à 54 |
| Part de l'industrie et de l'énergie dans la récolte | 55 à 62 % | 56 à 63 % | 36 à 44 % | 39 à 44 % |
| Repère Agreste de cette part | 53 % | 53 % | 28 % | 28 % |

**Récolte** : la Nouvelle-Aquitaine reste 9 à 24 % sous sa référence, donc dans les 25 % admis, mais de justesse une année sur quatre. L'Auvergne-Rhône-Alpes est à sa référence, à 7 % près.

**Part de l'industrie** : bonne en Nouvelle-Aquitaine. En Auvergne-Rhône-Alpes, elle dépasse le repère de 40 à 57 %. **C'est une condition de réouverture de D-0360.** Les quatre autres régions ne sont pas mesurées.

**Lots sans offre à une séance** : 19 à 58 % en Nouvelle-Aquitaine, 14 à 47 % en Auvergne-Rhône-Alpes. Le dehors propose en médiane 70 à 80 % du prix demandé : le transport sur une longue distance mange la différence, et un propriétaire sur deux ou plus refuse.

Ce qui est bloqué : le calage de la récolte d'Auvergne-Rhône-Alpes par usage (banc B6). Rien d'autre.

Options vues :
- (a) **Chercher d'abord d'où vient ce bois d'industrie** : le jeu y compte aussi les rebuts et les petits bois des feuillus, que la région laisse peut-être en forêt ou qui échappent à l'enquête Agreste (bois de chauffage des particuliers). Le repère serait alors trop bas, et le jeu juste.
- (b) Changer dans cette région la part de bois d'œuvre de chaque essence. Le joueur y vendrait plus de sciage et moins de trituration, mais il faut une source.
- (c) Accepter l'écart, puisque le volume total récolté est bon.

Recommandation du développeur : (a), non décidée.

**Lectures à confirmer :**
1. Le dehors passe après chaque séance, sur tous les lots invendus, et pas seulement sur ceux qui n'ont eu aucune offre. Il passe aussi sur les lots vendus de gré à gré, le jour où leur vente se termine.
2. La part d'industrie d'un lot racheté reste dans le bassin, au prix du bord de la route, sans transport.
3. Le dehors n'achète pas un lot qui ne contient aucun bois d'œuvre.

### Remontée R-70 : le hêtre et le frêne sont corrigés, le chêne et trois pins restent payables trop cher
Où : D-0355 (réouverture si un écart de plus de 25 % demeure), D-0356 (offres des lots invendus), D-0343 P4.

**Prix payables.** Rapport entre ce qu'une petite scierie peut payer sur pied au premier jour et le prix de référence, avec les prix par qualité :

| Essence | Avant | Maintenant (Auvergne-Rhône-Alpes / N.-Aquitaine) |
| --- | --- | --- |
| Hêtre | environ 2 | 0,8 / 0,9 |
| Frêne | environ 0,6 | **1,4 / 1,4** |
| Chêne | environ 1,4 | **1,4 / 1,4** |
| Pin sylvestre | environ 1,4 | **1,4 / 1,5** |
| Pin laricio et autres pins | non relevé | **1,4 / 1,5** |
| Pin maritime, douglas, peuplier, mélèze | 1,2 à 1,3 | 1,15 à 1,25 |
| Sapin | environ 1 | 1,1 / 1,2 |
| Châtaignier | environ 1 | 1,0 / 1,0 |
| Épicéa | environ 0,8 | 0,8 / 0,9 |

En gras, l'écart dépasse encore 25 % : c'est la condition de réouverture de D-0355. Sur deux ans sans tempête, le prix sur pied du chêne monte d'environ 40 %, celui du pin sylvestre de 60 à 100 %, celui du frêne de 30 à 60 %. Celui du hêtre ne monte plus que de 5 à 25 %, alors qu'il triplait.

**Lots en séance**, deux ans, bassins de 100 000 ha, deux graines par région, séchoirs compris :

| | N.-Aquitaine | Auvergne-Rhône-Alpes |
| --- | --- | --- |
| Lots vendus à une séance, année 1 | 39 et 30 % | 43 et 32 % |
| Lots vendus à une séance, année 2 | 31 et 22 % | 45 et 31 % |
| Lots de la première année vendus en fin de compte | 84 et 74 % | 92 et 86 % |

On reste sous les 63 % attendus par séance. D-0356 demande alors l'écart, par essence, entre l'offre et la demande des lots invendus. Meilleure offre refusée, divisée par le prix demandé ce jour-là (médiane de chaque partie, de la plus basse à la plus haute) :

| Chêne | Frêne | Châtaignier | Pin maritime | Pin sylvestre | Hêtre | Sapin | Douglas | Épicéa |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0,81 à 0,97 | 0,77 à 0,88 | 0,79 à 0,88 | 0,79 à 0,83 | 0,76 à 0,93 | 0,71 à 0,85 | 0,67 à 0,91 | 0,63 à 0,92 | 0,54 à 0,83 |

Mais **beaucoup de lots ne reçoivent aucune offre** : 14 à 50 % en Auvergne-Rhône-Alpes, 33 à 60 % en Nouvelle-Aquitaine. Pour ceux-là, le prix n'est pas en cause : les scieries n'ont plus de place.

**Mise à jour du 2026-12-29.** D-0360 annule la nouvelle taille des scieries et ajoute le rachat par le dehors (R-77). Les prix payables du premier jour ne changent pas : le tableau du haut reste valable, et l'écart dépasse toujours 25 % pour le chêne, le frêne et trois pins. Les deux réponses attendues sont là. **La question des prix peut donc être reprise.**

Options vues :
- (a) **Revoir les prix sur pied de référence du chêne, du frêne et de ces pins**, s'ils datent d'avant la hausse des prix des sciages.
- (b) Revoir le coût de sciage de ces essences. Les scieries y gagneraient moins.
- (c) Accepter un écart plus grand pour elles. Leur prix sur pied continue alors de monter en début de partie.

Recommandation du développeur : (a), non décidée.

**D-0358 (2026-12-29) gardait les prix, les coûts de sciage et la tolérance de 25 % jusqu'à une nouvelle mesure**, faite avec les nouvelles tailles de scieries et l'achat sur pied par l'industrie. L'achat par l'industrie est mesuré dans R-74 : les lots sans offre reculent peu. Les tailles attendent R-73. La question des prix reste donc ouverte jusqu'à ces deux réponses.

Ce qui est bloqué : le repère d'invendus du banc B2, et D-0343 P6 (prix des forêts sur la durée d'une partie).

## Closes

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
