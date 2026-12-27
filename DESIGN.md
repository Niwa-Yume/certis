# DESIGN.md : Certis

Direction « Le revers » ([ADR-0023](docs/adr/0023-le-revers.md)), éclairée par une seule lampe ([ADR-0024](docs/adr/0024-la-lumiere.md)). Source de vérité : `mobile/theme/tokens.ts` et `mobile/theme/web.ts`. Ce document les décrit ; il ne les remplace pas.

## Principes

- Une montre a deux faces. Recto : la photo. Verso : le passeport. On la retourne, partout de la même façon.
- Une seule lampe. Une surface a un grain, une pente de lumière et une ombre ; aucune n'invente la sienne.
- L'interface est en acier satiné et en encre. La couleur vient de la montre.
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
| Anneau de focus sur un mur (`deep`) | `#101213` | `#000000` |
| Texte dans la vitrine (`onDeep`, `mist`) | `#ECEFEE`, `#A7AEAC` | idem |
| Vérifié (`verified`), dans la vitrine (`lume`) | `#0B5E50`, `#8FE3D3` | `#8FE3D3` |
| Refusé (`refused`), dans la vitrine (`alarm`) | `#A3172A`, `#FF8F8F` | `#FF8F8F` |
| Aplats (`verifiedFill`, `refusedFill`) | `#0B5E50`, `#A3172A` | idem : une alerte ne devient pas rose la nuit |

Chaque couple texte et fond dépasse 4,5:1.

## Lumière et matière

| Teinte d'une pièce (`lib/worlds.ts`) | |
|---|---|
| Bleu | `#2B4263` |
| Vert | `#2F4A3D` |
| Bordeaux | `#5B2A31` |
| Or, bronze, saumon | `#6B4836` |
| Brun | `#5E3F2E` |
| Gris, acier | `#585C60` |
| Sans couleur connue | `#463730` (maison), `#43494C` (neutre) |

La teinte vient du cadran, sinon du boîtier. Ce sont des tons moyens : la lampe les monte et les descend.

- **Mur** (`<Matiere form="wall">`) : enduit, ou tapisserie du cadran. La minuterie du passeport y est en relief. La fenêtre projetée évite le texte (`quiet`).
- **Fond de boîte** (`<Revers>`) : chanfrein poli, satiné circulaire, bande microbillée pour les gravures, centre soleillé. La minuterie y est creusée.
- **Photo** (`<Piece>`) : détourée, elle déborde du cadre et porte son ombre. Non détourée, c'est un tirage accroché.
- **Page** (`paper`) : acier satiné, traits presque invisibles.
- Texte sur un mur : `onDeep`, pas `mist`.
- La lampe suit l'heure ; à l'accueil, le défilement. Ne jamais poser une ombre ou un reflet à la main : lire `useLamp`.

## Typographie

Une famille, Archivo (SIL OFL), en deux largeurs.

- **Large** (`t.large`, `t.section`, `Title`) : titres, noms de pièces, gravure du passeport. 42, 28 et 20 px.
- **Normale** (`t.body`, `t.small`) : texte à 16 px, notes à 14 px. Graisses 400, 500, 600.
- **Chasse fixe du système** (`t.code`) : empreintes, clés et liens, rien d'autre.
- Pas de capitales, pas d'interlettrage, pas d'italique. Dates et références en chiffres de même chasse (`t.figures`).
- Titres équilibrés, texte sans orphelin, espaces insécables devant les signes doubles (`glue`).

## La minuterie

Soixante traits, quatre longueurs, tirés de `seal` (`components/Minuterie.tsx`).

| État | Lampe | Figure |
|---|---|---|
| Signé | pleine | creusée dans le métal |
| Vérifié | basse | s'allume en `lume`, la seconde y passe |
| Déclarée volée | basse | s'allume en `alarm` |
| Signature rompue | basse | le métal se fend, le morceau du bas ne répond plus |
| Vérification en cours | fait le tour de la pièce | absente |
| En attente | retenue | métal vierge |
| QR en cours | jour clair | un index rentre dans le mur à chaque soixantième du temps |

## Mouvement

| Geste | Durée | Où |
|---|---|---|
| Répondre au doigt | 120 à 160 ms | boutons (ils s'enfoncent), liens, choix |
| Se poser | 320 ms | un contenu qui en remplace un autre |
| Changer d'état | 640 ms | lampe, matière lumineuse, relief |
| Reteindre | 900 ms | le mur, quand on saisit un autre cadran |
| Retourner | ressort, environ 1 s | à la main ou d'un bouton, soixante crans par tour |
| Tracer | 1 000 ms | la minuterie |
| Ouvrir | 1 500 ms | l'accueil : la lampe s'allume, les index se posent |
| Attendre | 8 pas par seconde | `Beat`, et la seconde dans la matière lumineuse |

Aucun contenu n'attend le défilement pour apparaître, rien ne se soulève au survol. Tout s'arrête avec « réduire les animations », et chaque état reste lisible sans mouvement. De la collection à la fiche, la photo glisse à sa place (View Transitions, sinon navigation normale). À l'accueil, une pièce reste en place pendant que la suivante glisse devant elle.

Le son (`lib/son.ts`) est éteint tant qu'on ne l'a pas activé.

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
