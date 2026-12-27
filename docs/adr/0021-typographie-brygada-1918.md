# ADR-0021 : Brygada 1918 remplace Instrument Serif pour les titres et l'accent

## Statut

Remplacé par [ADR-0023](0023-le-revers.md) (2026-12-27).

## Contexte

La direction « Registre » (ADR-0009, ADR-0014) utilisait Instrument Serif en romain et en italique. Le serif fin et étroit est très courant dans les sites de luxe, et ne donnait pas au produit d'identité propre.

## Décision

Les titres et l'accent italique passent à **Brygada 1918** (400 romain et 400 italique, SIL OFL). Cette famille est chaude, légèrement irrégulière, et son italique a du corps. Geist reste pour le texte, Geist Mono pour les identifiants.

## Conséquences

- Les tokens `font.serif` et `font.serifItalic` pointent vers Brygada.
- Sur le web, les sous-ensembles latins WOFF2 (19 Ko et 20 Ko) sont dans `mobile/public/fonts/`, avec leur licence.
- La police d'Instrument Serif et son paquet sont retirés du projet.
- Brygada est plus large : les titres de vitrine tiennent sur plus de lignes à largeur égale. À régler avant la prochaine démo.
