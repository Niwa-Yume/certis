# ADR-0029 : Le détaillant remet la pièce, la maison la garde

- Statut : accepté (fusion de la PR 29, 2026-12-27)
- Date : 2026-12-27

## Contexte

Une maison indépendante vend une bonne partie de ses montres chez des détaillants. C'est dans leur boutique que le client reçoit la sienne, et donc là que son passeport doit devenir actif.

L'app ne connaissait que la maison et le propriétaire :

- Pour qu'un détaillant remette une montre, il fallait lui donner le mot de passe de la maison, avec son stock, ses chiffres et sa signature. Ou lui céder la montre : il en devenait le premier propriétaire, et la garantie partait sans client.
- Le stock appartenait au compte qui avait inscrit la pièce : un collègue de la même maison ne la voyait pas.

## Décision

- **La pièce confiée reste à la maison**, en base comme dans la chaîne signée. Le détaillant la tient (`Asset.retailerId`), il ne la possède pas. Quand son client l'accepte, le maillon dit « Remise par la maison » et la garantie part ce jour-là.
- **Une seule règle dit qui tient une pièce** (`CustodyService`) : son propriétaire, sa maison ou son détaillant. La fiche, les QR, l'invitation et la cession la relisent en base à chaque geste.
- **Le détaillant peut** voir les pièces confiées, inviter un client, montrer le QR de remise, présenter le passeport à vérifier. **Il ne peut pas** inscrire, partager, déclarer un vol, enregistrer une révision, ni lire le reste du stock, les chiffres ou les propriétaires.
- **L'accès s'ouvre par un lien** que la maison transmet elle-même : sept jours, une seule fois, lié à l'adresse invitée. Un détaillant sert plusieurs maisons avec le même compte ; aucune ne voit l'autre.
- **L'accès retiré vaut tout de suite.** Les pièces reviennent à la maison, et un QR déjà affiché ne sert plus : celui qui l'a créé doit encore tenir la pièce quand le client l'accepte.
- **La maison lit des nombres** : pièces confiées, pièces remises, date de la dernière remise. Jamais le client, qui choisit lui-même de laisser son contact (ADR-0026).
- **Le numéro gravé ouvre la bonne fiche** (`POST /assets/find`). Dix montres d'une même référence ne se distinguent que par lui, et une remise faite sur la mauvaise fiche ne se reprend pas. La recherche porte seulement sur les pièces en stock que le compte tient, et compare des empreintes (ADR-0005).
- **Le stock est celui de la maison** : tous ses comptes le voient et peuvent remettre ses pièces.

## Conséquences

- Le client lit qui lui tend sa montre (« Boutique du Lac, détaillant Orvène, vous la remet ») et où elle l'attend.
- Le nom de la boutique n'entre pas dans l'histoire signée. Un acheteur de seconde main n'apprend pas où la montre a été vendue : ce serait un indice sur son premier propriétaire.
- Une boutique, c'est un compte, partagé par ses vendeurs. La maison sait quelle boutique a remis une pièce, pas quelle personne.
- La maison confie, elle ne sait pas si la montre est physiquement arrivée. Certis suit le passeport, pas le transport.

## Options écartées

- **Céder la pièce au détaillant.** Il serait inscrit comme premier propriétaire, la garantie partirait à la livraison, et chaque client recevrait une montre « d'occasion ».
- **Un compte de la maison pour chaque détaillant.** Il verrait tout le stock et pourrait signer des passeports.
- **Écrire le détaillant dans la chaîne.** Permanent et lisible par tout acheteur, pour une information qui n'intéresse que la maison.
- **Vérifier le numéro gravé à chaque remise.** Une saisie de plus devant le client, même pour une pièce unique. La recherche rend le même service avant, quand il y a plusieurs montres.
