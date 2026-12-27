# ADR-0023 : « Le revers », une identité tirée du fond de boîte

- Statut : proposé. La direction finale appartient au propriétaire du projet (ADR-0009).
- Date : 2026-12-27
- Modifié par : [ADR-0024](0024-la-lumiere.md) (lumière, WebGL, teintes)
- Remplace : ADR-0021 (typographie), et dans ADR-0014 les polices, les couleurs et l'accent métal.

## Contexte

L'audit de direction artistique du 2026-12-27 a relevé trois faiblesses : l'icône de l'app était celle d'Expo, l'accueil enchaînait seize blocs de texte, et le client acceptait une pièce sans voir laquelle. Il proposait surtout de retirer des signes (flèches, halos, italiques dorés, fond crème). Retirer ne donne pas d'identité.

Audemars Piguet a ouvert le 26 octobre 2026 *The Watch Keepers*, sa plateforme de montres d'occasion certifiées. Elle certifie au moment de la revente, pour une seule maison. Certis suit la montre toute sa vie, pour n'importe quelle maison. L'interface doit le montrer.

## Décision

**Une idée : un horloger retourne toujours la montre.** La maison grave l'essentiel sur le fond du boîtier. Le passeport Certis est ce fond gravé.

- **Un geste.** La vitrine a un recto, la photo de la pièce, et un verso, son passeport. Le même composant (`Vitrine`) sert à la fiche, à l'invitation, à la remise, à la vérification, à la cession, à la carte et au partage.
- **Une figure par passeport, la minuterie.** L'API renvoie `seal`, les vingt premiers caractères du SHA-256 du passeport signé : 120 bits, soixante traits de quatre longueurs. La même figure s'affiche chez le vendeur, autour du QR, et chez l'acheteur. Elle se trace quand la vérification réussit, se brise quand la signature ne concorde plus, et sert de compte à rebours au QR. C'est un repère visuel : la preuve reste la signature.
- **Un signe.** Onze index en couronne. Il manque celui de 3 h, la place du guichet de date, et la couronne ouverte se lit « C ».
- **Une famille de caractères, deux largeurs.** Archivo (SIL OFL) large pour les titres et la gravure, normale pour lire et agir. La gravure au pantographe des fonds de boîte est une linéale large. La chasse fixe du système ne sert qu'aux empreintes et aux liens.
- **Acier et encre.** La couleur vient de la montre : sa photo, et la teinte de sa vitrine, tirée du cadran ou du boîtier (`lib/worlds.ts`). Le vert dit « vérifié », et devient matière lumineuse sur fond sombre. Le rouge dit « volée » ou « refusé ».
- **De vraies photos, pas de rendu.** Aucune montre modélisée ou générée : la version B4 de l'ADR-0009 a été refusée pour cette raison. Le relief vient de deux photos de la maison, calées sur le même axe, et d'une rotation CSS. Pas de WebGL.
- **Le mouvement dit un état.** Retourner (900 ms), tracer (1 s), se poser (320 ms), répondre au doigt (160 ms). Une seule boucle est permise, l'attente : une trotteuse qui bat huit fois par seconde. Tout s'arrête si la personne réduit les animations.
- **Voir avant d'accepter.** `POST /assets/:id/transfer-offers/preview` montre la pièce à qui présente un QR de cession valable. Sans pièce à montrer, il n'y a pas de bouton « Accepter ».
- **Le numéro gravé remonte.** Sa comparaison (ADR-0005) sort du volet « Preuves » : c'est le seul lien entre la montre et son passeport.

## Conséquences

- `Passport`, `Piece` et les réponses d'invitation, de carte et de remise portent `seal` et `specs`.
- La loupe (`WatchPhoto`), l'entrée échelonnée (`Rise`), la lueur (`Glow`), le sceau (`Seal`) et les petites capitales disparaissent.
- Les polices passent de 102 Ko à 56 Ko sur le web.
- L'aperçu d'une cession révèle le nom, la photo et la minuterie de la pièce à qui tient le QR. Il ne dit rien du propriétaire, n'use pas le QR et suit la même limite de débit que la vérification.
- Soixante traits se comparent mal d'un coup d'œil si deux figures sont proches. La figure ne remplace donc ni la signature ni le numéro gravé, et l'interface ne le prétend pas.
- **Photos à remplacer.** Celles de la Cactus Jack sont les photos de presse d'Audemars Piguet, reprises d'un article de SJX (2023-12), assemblées et recalées pour l'écran. La marque a donné son accord pour la démo, le dépôt est privé. Avant toute présentation publique, la maison doit fournir ses fichiers (backlog S-16).

## Options écartées

- **Une montre en 3D temps réel** : lourde sur mobile, et toujours en dessous d'une photo de la maison.
- **Une villa ou un salon virtuel**, comme The Watch Keepers : c'est leur langage, et il retarde la réponse.
- **Une serif « de luxe »** : c'est l'uniforme du secteur, et le fond d'une Royal Oak n'en porte pas.
- **Garder l'accent doré** : il ne disait rien, et rapprochait Certis d'un gabarit.
