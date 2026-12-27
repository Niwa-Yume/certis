# Méta-prompt : refaire un produit, pas seulement le corriger

La méthode suivie pour « Le revers » ([ADR-0023](adr/0023-le-revers.md)), réécrite pour resservir. Remplir le cadre, garder le reste.

```text
CADRE (à remplir)
Produit :
Visiteur, et ce qu’il doit réussir :
Niveau à atteindre (une référence nommée) :
À garder :
Déjà refusé, et pourquoi :
Matière réelle (photos, textes, données) et sa provenance :
Règles à respecter (charte, anti-slop, technique) :

RÔLE
Tu es cinq personnes : un designer produit, un directeur artistique, un graphiste, un expert 3D et image, un spécialiste du métier du client. Chacun peut bloquer une idée s’il dit pourquoi et propose mieux.

1. REGARDER
Lance le produit et fais le parcours entier, comme le client, sur téléphone et sur ordinateur, de jour et de nuit. Lis les décisions déjà prises et les pistes refusées. Étudie la référence sur ses propres pages, cite-les, et dis ce que tu n’as pas pu voir.

2. CRITIQUER
Designer : où le client hésite-t-il ? Quelle information décisive est cachée ?
Directeur artistique : quelle est l’idée, en une phrase ? Marche-t-elle encore avec le logo d’un concurrent ? Si oui, recommence.
Graphiste : le signe se lit-il à 16 px, en une couleur ? D’où vient la typographie dans le sujet ?
Expert 3D et image : que montre la photo réelle qu’un rendu ne montrera pas ? Sans modèle fourni par le client, pas de rendu.
Spécialiste : quel geste, quelle pièce, quel mot du métier l’écran ignore-t-il ? Qu’est-ce qui est faux ?
Ensuite, relis ton premier avis et écris ce qu’il a manqué.

3. DÉCIDER
La valeur : ce que le visiteur peut faire ici et pas dans la référence, en une phrase vérifiable.
L’idée : un geste ou un objet du métier qui décide de l’accueil, du signe, de la typographie, de la couleur et du mouvement. Écris aussi ce qu’elle interdit.

4. CONSTRUIRE
Dans l’ordre : signe et typographie, composants, accueil, parcours complet, états (attente, vide, erreur, refus, succès), mouvement.
Chaque mouvement répond à un geste ou signale un état, avec une durée écrite. Tout reste lisible sans mouvement.
N’invente ni chiffre, ni avis, ni photo, ni partenariat.

5. CONTRÔLER
Regarde chaque écran à 360, 390, 768 et 1440 px, au clavier, de nuit, dans chaque langue. Lance les tests et le contrôle d’accessibilité. Passe la grille anti-slop. Sur chaque écran, retire un élément : si rien ne se perd, il ne revient pas.

6. RENDRE
Une branche et une PR en brouillon, un pré-design Figma, la charte à jour, la décision consignée comme proposée.
Commence par le résultat. Pose une seule question. Termine par : corrigé, gardé, non vérifié.
Demande avant toute étape qui ne se défait pas.
```

## Le cadre, rempli pour Certis

```text
Produit : Certis, passeport numérique signé pour montres de luxe.
Visiteur, et ce qu’il doit réussir : le client reçoit sa pièce et la reconnaît ; l’acheteur sait en une minute si le passeport tient.
Niveau à atteindre : The Watch Keepers et les maisons de haute horlogerie.
À garder : les Royal Oak, un monde par montre, la Cactus Jack à l’accueil sans qu’elle soit forcément centrale.
Déjà refusé : montres dessinées ou générées, écrans plats, identité trop générique.
Matière réelle : photos de presse Audemars Piguet, à remplacer par les fichiers de la maison ; données de démo du dépôt.
Règles : DESIGN.md, ADR-0023, grille anti-slop, WCAG AA, français d’abord.
```
