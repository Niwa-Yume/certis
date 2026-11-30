# DESIGN.md : Certis

Direction « Registre » (voir `docs/adr/0014-tokens-maison-et-theme-sombre.md`). Source de vérité : `mobile/theme/tokens.ts`. Ce document décrit les tokens ; il ne les remplace pas.

## Principes

- Une montre en premier. Le texte encadre la pièce, il ne lui fait pas concurrence.
- Un seul accent : le métal, et seulement sur fond sombre.
- Le vert ne dit que « vérifié », le rouge que « déclarée volée ».
- Un seul appel à l'action principal par écran.

## Couleurs

| Rôle | Jour | Nuit |
|---|---|---|
| Fond de page (`paper`) | `#F4F1EA` | `#121110` |
| Surface posée (`card`) | `#FBF9F4` | `#1A1917` |
| Texte (`ink`) | `#1A1814` | `#EEEAE2` |
| Texte secondaire (`slate`) | `#5E5A52` | `#A39D92` |
| Surface sombre (`deep`) | `#18231E` (maison) | `#1F2C26` (maison) |
| Texte sur sombre (`onDeep`) | `#F4F1EA` | `#F4F1EA` |
| Texte atténué sur sombre (`mist`) | `#B8B0A2` | `#B8B0A2` |
| Accent métal (`metal`) | `#C2A56A` | `#CDB27C` |
| Vérifié (`verified`) | `#17603F` | `#6FCF97` |
| Refusé (`refused`) | `#A3172A` | `#FF8A8A` |

Contraste : chaque couple texte/fond dépasse 4,5:1. Le métal ne s'écrit jamais sur fond clair (2,4:1).

## Typographie

- **Serif** (Brygada 1918, ADR-0021) : titres, grands mots, italique pour l'accent. Titre de vitrine à `clamp(52px, 7vw, 120px)`, interligne 1,02.
- **Sans** (Geist) : texte courant 16 px, interligne 24 px. Petites capitales espacées (`caps`) pour les étiquettes.
- **Mono** (Geist Mono) : références, dates, numéros de série.
- Équilibrage des titres (`text-wrap: balance`), texte courant sans orphelin (`text-wrap: pretty`).

## Espacement et mise en page

- Échelle : 4, 8, 16, 24, 40, 64 px.
- Largeur de contenu maximale : `maxContent`. Marges latérales : 24 px (compact), 40 px (moyen), 64 px (large).
- Points de rupture : 600 px (moyen), 1024 px (large).
- Pas de rayon : angles droits partout. Les cercles ne servent qu'aux avatars et aux points.

## Surfaces

- Filets fins (`hairline`) pour séparer, pas de dégradé de fond.
- Liseré d'un pixel à 8 % de blanc à l'intérieur des photos.
- Une seule lueur (`Glow`) par écran, derrière la pièce.

## Composants

- **Bouton** : `primary` (fond sombre, texte clair, flèche métal), `light` (sur sombre), `secondary` (contour). Hauteur minimale 52 px, cible tactile 44 px minimum, légère réduction au clic (0,98).
- **Lien** : `TextLink`, hauteur minimale 44 px.
- **Champ** : libellé au-dessus, aide sous le champ, erreur en rouge avec `aria-live`.
- **Sceau** : cercle de 80 à 112 px, texte circulaire, toujours en métal sur sombre.

## Mouvement

- Entrées échelonnées (`Rise`), 100 ms d'écart entre éléments.
- Transitions ciblées (`transform`, `opacity`), jamais `transition: all`.
- Préférence « réduire les animations » respectée : pas de mouvement.

## Accessibilité

- Un seul `h1` par page ; les titres de section sont des `h2`.
- Focus visible sur tous les contrôles.
- Textes alternatifs : le nom de la pièce, pas seulement la marque.
- Langue : français par défaut, `?lang=en` pour la version anglaise de démonstration.
