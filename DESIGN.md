# DESIGN.md : Certis

Direction « Le revers » ([ADR-0023](docs/adr/0023-le-revers.md)). Source de vérité : `mobile/theme/tokens.ts` et `mobile/theme/web.ts`. Ce document les décrit ; il ne les remplace pas.

## Principes

- Une montre a deux faces. Recto : la photo. Verso : le passeport. On la retourne, partout de la même façon.
- L'interface est en acier et en encre. La couleur vient de la montre.
- Le vert ne dit que « vérifié », le rouge que « volée » ou « refusé ».
- Un seul bouton plein par écran.
- Aucune montre dessinée, modélisée ou générée. Sans photo, on montre le passeport.

## Signe

Onze index en couronne, celui de 3 h manque. `Sign` et `Wordmark` dans `components/ui.tsx`. Sous 20 px (favicon), la version pleine. Une seule couleur, jamais d'effet.

## Couleurs

| Rôle | Jour | Nuit |
|---|---|---|
| Fond de page (`paper`) | `#E9ECEB` | `#0E1011` |
| Surface posée (`card`) | `#F6F8F7` | `#17191B` |
| Survol (`hover`) | `#DDE2E0` | `#212527` |
| Filet (`hairline`) | `#C5CCC9` | `#2F3436` |
| Texte et bouton plein (`ink`) | `#121516` | `#E8ECEA` |
| Texte secondaire (`slate`) | `#4F5755` | `#9CA4A1` |
| Vitrine (`deep`) | `#101213`, `#15100E` pour la maison | `#000000`, `#080605` |
| Texte dans la vitrine (`onDeep`, `mist`) | `#ECEFEE`, `#A7AEAC` | idem |
| Vérifié (`verified`), dans la vitrine (`lume`) | `#0B5E50`, `#8FE3D3` | `#8FE3D3` |
| Refusé (`refused`), dans la vitrine (`alarm`) | `#A3172A`, `#FF8F8F` | `#FF8F8F` |
| Aplats (`verifiedFill`, `refusedFill`) | `#0B5E50`, `#A3172A` | idem : une alerte ne devient pas rose la nuit |

Chaque couple texte et fond dépasse 4,5:1. La teinte d'une vitrine vient du cadran, sinon du boîtier (`lib/worlds.ts`).

## Typographie

Une famille, Archivo (SIL OFL), en deux largeurs.

- **Large** (`t.large`, `t.section`, `Title`) : titres, noms de pièces, gravure du passeport. 42, 28 et 20 px.
- **Normale** (`t.body`, `t.small`) : texte à 16 px, notes à 14 px. Graisses 400, 500, 600.
- **Chasse fixe du système** (`t.code`) : empreintes, clés et liens, rien d'autre.
- Pas de capitales, pas d'interlettrage, pas d'italique. Dates et références en chiffres de même chasse (`t.figures`).
- Titres équilibrés, texte sans orphelin, espaces insécables devant les signes doubles (`glue`).

## La minuterie

Soixante traits, quatre longueurs, tirés de `seal` (`components/Minuterie.tsx`).

| État | Figure |
|---|---|
| Signé, vérifié | complète, claire ou lumineuse |
| Vérification réussie | se trace une fois, dans le sens des aiguilles |
| Signature rompue | la moitié basse se décale |
| En attente | traits courts, éteints |
| QR en cours | les traits s'éteignent avec le temps qui reste |

## Mouvement

| Geste | Durée | Où |
|---|---|---|
| Répondre au doigt | 160 ms | boutons, liens, choix |
| Se poser | 320 ms | un contenu qui en remplace un autre |
| Retourner | 900 ms | la vitrine (1 200 ms sur l'accueil) |
| Tracer | 1 000 ms | la minuterie |
| Attendre | 8 pas par seconde | `Beat`, la seule boucle |

Rien n'apparaît au défilement, rien ne se soulève au survol. Tout s'arrête avec « réduire les animations », et chaque état reste lisible sans mouvement. De la collection à la fiche, la photo glisse à sa place (View Transitions, sinon navigation normale).

## Mise en page

- Échelle : 4, 8, 16, 24, 40, 64, 112 px. Rayon : 2 px.
- Marges : 24 px (compact), 40 px (moyen), 64 px (large). Contenu : 1 240 px au plus.
- Une pièce : la vitrine prend la moitié gauche sur ordinateur, le haut de l'écran sur mobile.
- Une ou deux pièces se montrent en grand, un stock se parcourt en trois colonnes.
- Pas de cartes : photo, nom, état. Une surface posée sert à une file de travail ou à un encart unique.

## Accessibilité

- Un seul `h1` par page, un repère `main`, une fenêtre QR nommée.
- La face cachée de la vitrine l'est aussi pour un lecteur d'écran. Le passeport gravé est décoratif : tout ce qu'il porte est écrit dans la page.
- Cibles de 44 px au moins. Focus : un double anneau, visible sur l'acier comme dans la vitrine.
- Français par défaut, `?lang=en` pour l'anglais.
