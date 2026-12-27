# ADR-0024 : une lampe pour toute l'app

- Statut : proposé, avec l'ADR-0023 qu'il prolonge. La direction finale appartient au propriétaire du projet (ADR-0009).
- Date : 2026-12-27
- Modifie : l'ADR-0023 sur deux points, « pas de WebGL » et les teintes presque noires des vitrines.

## Contexte

« Le revers » donne une idée et un geste, mais ses surfaces sont des aplats. À côté de *The Watch Keepers*, l'écart se voit : là-bas, chaque pièce a une seule teinte, et la profondeur vient d'une lumière rasante, d'ombres portées et de tranches épaisses. Le propriétaire du projet a demandé cette couche, avec du grain et des animations.

Copier leur décor (salons octogonaux, neige) serait se tromper de maison. Reprendre leur principe suppose une raison à nous.

## Décision

**Un horloger incline la montre sous sa lampe pour en lire le fini.** Toute l'app est donc éclairée par une seule lampe, et chaque surface y répond.

- **La lampe** (`lib/lumiere.ts`). Sa position suit l'heure de la personne, comme sur un cadran solaire. Elle s'incline un peu avec la souris ou le téléphone. À l'accueil, le défilement fait passer la journée, du matin au soir. Les murs, les ombres et les reflets lisent la même valeur.
- **La matière** (`lib/matiere.ts`, `components/Matiere.tsx`). Un nuanceur WebGL2 sans bibliothèque peint deux surfaces : un mur enduit avec la minuterie du passeport en relief, et un fond de boîte (chanfrein poli, satiné circulaire, microbillé, centre soleillé) où elle est creusée. Il est calculé sur place parce que la figure change à chaque passeport et la lumière à chaque heure : aucune image livrée d'avance ne le pourrait.
- **Le mur prend le guillochage du cadran.** Petite, Grande ou Méga Tapisserie, lue dans la fiche de la pièce (`tileOf`) ; un mur enduit sinon.
- **Une pièce, une teinte moyenne**, que la lumière monte et descend (`worldOf`).
- **Aucune montre n'est dessinée.** Les montres restent les photos de la maison, détourées. Leur ombre est leur propre silhouette, leur reflet une bande claire découpée à leur forme. Une photo non détourée devient un tirage accroché au mur.
- **On tourne la pièce à la main** (`lib/tourner.ts`), avec un poids et soixante crans. Le bouton reste, pour le clavier et pour qui ne devine pas le geste.
- **La lumière dit l'état.** Vérifié : la lampe baisse, la matière lumineuse s'allume et bat la seconde. Volé : elle s'allume en rouge. Rompu : le métal se fend. En cours : la lampe fait le tour de la pièce. En attente : le métal est vierge.
- **Le son est éteint par défaut**, et un lien l'active : les crans d'une lunette, un verrou quand le passeport se ferme.

## Garde-fous

- Au repos, rien ne tourne : une surface n'est repeinte que si la lampe, la figure ou la taille changent, et seulement si elle est à l'écran. Seule la seconde d'un passeport vérifié bat, huit fois par seconde. Un seul contexte WebGL sert à toutes.
- La compilation du nuanceur ne bloque pas la page. Une machine lente peint plus petit pendant le mouvement. Sans carte graphique, une seule image. Sans WebGL2 ou en natif, la teinte et la figure en SVG de l'ADR-0023.
- « Réduire les animations » arrête la lampe, l'ouverture et les transitions. Chaque état reste lisible.
- La fenêtre projetée s'efface là où on lit. Les textes posés sur la matière sont mesurés sur l'image rendue : 4,9:1 au plus bas.
- Le QR reste à l'encre sur une plaque claire, de nuit aussi.

## Conséquences

- La grille anti-slop interdit le grain et les effets de lumière. Ils sont ici une demande explicite, et ils portent une information : la figure du passeport et son état.
- La photo du dos de la Cactus Jack a été détourée pour être posée devant un mur. Les photos à remplacer (S-16) devront être détourées aussi.
- La fluidité n'a pas été mesurée sur de vraies cartes graphiques : l'environnement de travail n'en a pas (S-17).

## Options écartées

- **Des décors 3D précalculés**, comme The Watch Keepers : superbes, mais identiques pour tous les passeports, et à refaire pour chaque montre.
- **Une texture de grain posée sur toute la page** : elle salit les photos et ne dit rien.
- **Un halo ou un projecteur qui suit la souris** : un effet de vitrine de site, pas une lampe.
- **Three.js** : 150 Ko pour dessiner un rectangle.
