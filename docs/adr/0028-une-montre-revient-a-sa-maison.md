# ADR-0028 : Une montre revient à sa maison, ou y entre déjà vendue

- Statut : accepté (fusion de la PR 28, 2026-12-27)
- Date : 2026-12-27

## Contexte

L'audit produit a été rejoué avec des maisons réelles. Plusieurs reprennent leurs montres, les contrôlent et les revendent avec une nouvelle garantie. Toutes ont, dans la nature, bien plus de montres déjà vendues que de montres à vendre.

L'app ne tenait ni l'un ni l'autre :

- Une montre reprise puis remise par sa maison signait une nouvelle garantie, mais l'acheteur lisait l'ancienne, souvent terminée.
- Son histoire disait trois fois « Cession à un nouveau propriétaire » : rien ne montrait que la maison l'avait eue entre les mains.
- Inscrire une montre vendue en 2021 faisait repartir sa garantie de zéro à la remise du passeport.

## Décision

- **La plus longue garantie vaut.** La chaîne peut en porter plusieurs. L'app affiche celle qui finit le plus tard : une promesse signée ne se raccourcit pas.
- **Une durée à part pour une pièce reprise** (`Issuer.resaleWarrantyMonths`). Elle part quand la maison remet la pièce à son nouveau propriétaire. Vide, rien de nouveau n'est promis.
- **Le maillon de cession dit le rôle de la maison** (`house` : `handover` ou `return`). L'histoire se lit alors « Remise par la maison », « Reprise par la maison ». Entre deux propriétaires, rien n'est ajouté.
- **Une pièce déjà vendue s'inscrit avec la date de sa première vente** (`soldAt`), signée dans le premier maillon. Sa garantie ne repart pas. Si elle court encore, la maison recopie sa date de fin. La révision conseillée se compte depuis la vente.
- **Entre deux comptes de la même maison, ce n'est pas une vente** : ni remise, ni garantie.

## Conséquences

- La maison atteste une date de vente qu'elle lit dans ses propres archives. Certis ne la vérifie pas : le passeport reste daté du jour de sa signature, et l'histoire montre les deux dates.
- Un acheteur voit qu'une montre est passée par sa maison. C'est ce qu'il cherche, et cela ne dit rien des personnes.
- Le vérificateur indépendant relit ces maillons sans changement : tout est couvert par l'empreinte et la signature.
- Les cessions signées avant cette décision gardent leur ancien libellé.

## Options écartées

- **Afficher la dernière garantie signée.** Une pièce neuve garantie cinq ans, reprise au bout d'un an et revendue avec deux ans, perdrait deux ans de garantie.
- **Appliquer les conditions d'aujourd'hui à une vente passée.** La durée a pu changer entre-temps : Certis signerait une promesse que la maison n'a jamais faite.
- **Repasser la pièce en stock à la main.** La cession existe déjà, elle est signée et le propriétaire l'accepte lui-même.
