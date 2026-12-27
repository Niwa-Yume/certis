# Méta-prompt : repenser le produit et son positionnement

Les questions du 27 décembre 2026, réécrites pour resservir. L'autre méta-prompt, [`META_PROMPT.md`](META_PROMPT.md), traite de l'image ; celui-ci traite de ce qu'on vend, à qui, et de ce que l'app doit faire pour le mériter.

Il se lance une fois par contexte (une cible, une situation), puis une dernière fois pour départager. On le répète tant qu'une réponse reste vague.

```text
CADRE (à remplir à chaque passage)
Contexte testé : quelle cible, quelle situation, quelle année :
Ce que le produit fait aujourd'hui, vérifié dans l'app :
Ce qui est acquis et ne se rediscute pas :
Sources ouvertes, avec leur date :
Ce qu'on ne sait pas :

RÔLE
Quatre personnes autour de la table. Chacune peut opposer un refus, si elle dit pourquoi.
- Le créateur de produit : quel travail le produit fait, et pour qui.
- L'horloger : ce qui se passe à l'établi, au comptoir et au service après-vente.
- L'expert de la seconde main et du marché gris : comment une montre se revend, comment on triche.
- L'expert de la marque : ce qu'on dit, ce qu'on tait, ce qu'on retient.

1. LE BESOIN
Qui a mal, à quel moment précis, combien de fois par an ? Que fait cette personne aujourd'hui sans nous, et combien cela lui coûte ?
Sépare celui qui utilise, celui qui décide et celui qui paie.

2. LA VALEUR
Nomme le moment où le client gagne quelque chose, puis celui où la maison gagne quelque chose. Un moment, un gain, une preuve.
Si le gain n'arrive que lorsque tout le marché sera équipé, écris-le : ce n'est pas un premier marché.
Que font déjà les concurrents, et que refusent-ils de faire ?

3. LE CYCLE
Suis une montre de l'atelier à l'héritier : inscription, vente, garantie, port, révision, perte ou vol, revente, revente encore, succession, fermeture de la maison ou du service.
À chaque étape, fais le geste dans l'app avec le compte de la bonne personne. Note ce qui marche, ce qui bute, ce qui n'existe pas.

4. LA PHRASE
Une phrase, moins de vingt mots, qu'un client répète à un ami sans se tromper. Pas de mot technique, pas de promesse que l'app ne tient pas.
Puis une phrase par personne : la maison, le propriétaire, l'acheteur.

5. L'APP
Pour chaque personne : trouve-t-elle quoi faire en arrivant ? Sait-elle ce qui vient de se passer ? Est-elle prévenue de ce qu'elle doit savoir, sans être dérangée ? Quand cela échoue, lit-elle ce qui s'est passé, puis comment s'en sortir ?
Cherche les culs-de-sac : un écran sans suite, un message qui renvoie vers personne.

6. VENDRE
À qui parler en premier, avec quelle question d'ouverture, quelle preuve montrée en deux minutes, quel premier engagement, quel prix ? Marque chaque chiffre : lu dans une source, calculé, ou supposé.

7. L'AVOCAT DU DIABLE
Écris les cinq meilleures raisons de ne pas acheter, dans la bouche de la cible. Réponds, ou change le produit. « Ils comprendront » n'est pas une réponse.

8. DÉPARTAGER
Quand tous les contextes sont passés, note-les sur la même grille, de 0 à 3 : douleur, fréquence, budget, avance sur l'existant, cycle déjà couvert par l'app.
Choisis-en un. Dis ce que deviennent les autres : plus tard, partenaire, ou jamais.

9. CORRIGER
Classe les manques par ce qu'ils empêchent. Construis tout de suite ce qui bloque la phrase de l'étape 4, avec ses tests. Le reste va au backlog, avec la décision qu'il attend.

10. RENDRE
Le verdict d'abord. Une recommandation, pas un catalogue. Une seule question. Rien d'irréversible sans mon accord.
```

## Les contextes passés à cette grille

| Contexte | Douleur | Fréquence | Budget | Avance | Cycle couvert | Total | Ce qu'il devient |
|---|---|---|---|---|---|---|---|
| Maison indépendante, avec son atelier et des détaillants | 3 | 2 | 2 | 2 | 3 | 12 | Premier marché |
| Grande maison qui a déjà son occasion certifiée | 2 | 3 | 3 | 1 | 2 | 11 | Deuxième marché, par intégration |
| Marchand de seconde main | 3 | 3 | 2 | 0 | 1 | 9 | Utilisateur gratuit, qui fait circuler le geste |
| Assureur, expert, maison de ventes | 2 | 2 | 2 | 0 | 1 | 7 | Partenaire, quand des montres circulent |
| Collectionneur, seul client payant | 2 | 1 | 1 | 1 | 2 | 7 | Bénéficiaire, ne paie pas |

Les notes sont un jugement, pas une mesure. Elles se révisent après cinq conversations avec des maisons.

## Ce que ce méta-prompt a donné

- La phrase : « Certis est le passeport d'une montre : sa maison le signe, et il suit la montre à chaque revente. »
- Le trou principal : la deuxième moitié de la phrase était fausse. Un acheteur sans compte ne pouvait pas recevoir la montre ([ADR-0025](adr/0025-l-acheteur-entre-par-la-cession.md)).
- Le gain de la maison, rendu visible : garantie signée à la remise, contact laissé par le propriétaire s'il le veut, vue de ses montres en circulation ([ADR-0026](adr/0026-la-maison-reste-en-lien.md)).
- Le compte perdu, première cause d'un passeport perdu ([ADR-0027](adr/0027-code-de-secours.md)).
