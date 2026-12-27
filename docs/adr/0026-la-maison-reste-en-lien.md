# ADR-0026 : La maison reste en lien avec ceux qui portent ses montres

- Statut : accepté (fusion de la PR 28, 2026-12-27)
- Date : 2026-12-27

## Contexte

Une maison signe un passeport, invite, remet, révise. Après la vente, l'app ne lui rendait presque rien : une file de révisions, et le silence si personne n'en demande. C'est pourtant ce qui justifie qu'elle paie. À l'inverse, un propriétaire ne veut pas être suivi. Il fallait donner l'un sans prendre l'autre.

Côté client, rien ne prévenait de rien, et l'app affichait un « retour prévu » de six semaines que la maison n'avait jamais donné.

## Décision

- **Garantie.** La maison fixe une durée. Elle part de la remise, et sa date de fin entre dans le maillon signé (`warrantyUntil`). Elle suit la montre : l'acheteur la lit en vérifiant. Changer la durée ne touche pas une garantie déjà donnée. Sans durée fixée, l'app n'en parle pas.
- **Révision conseillée.** L'intervalle vient de la maison, plus d'une constante de l'app.
- **Contact choisi.** Une case, jamais cochée d'avance : « La maison peut me joindre ». Elle vaut pour une montre, se reprend depuis la fiche, et repart de non à chaque cession. La maison voit alors l'e-mail, et lui seul.
- **Montres en circulation.** La maison lit des nombres : chez leurs propriétaires, revendues, révision à proposer, volées. Aucune pièce n'est nommée, sauf celles dont le propriétaire a laissé son contact.
- **Avis.** Une liste en tête de la collection, calculée à chaque lecture : vol, pièce attendue, atelier, retour, révision, fin de garantie, partage ouvert, code de secours manquant. Pas de fenêtre par-dessus l'écran, pas de compteur rouge. L'avis disparaît quand le fait n'est plus vrai.
- **Date de retour d'atelier.** Celle que la maison annonce, ou aucune.

## Conséquences

- Pour une très petite maison, un nombre peut en dire long : « une montre revendue » sur trois vendues. Aucune identité n'en sort, mais l'analyse d'impact doit le mentionner.
- Le contact est une donnée personnelle partagée sur consentement. Il rejoint l'AIPD, avec le visage (ADR-0016) et la demande de révision (ADR-0018).
- Les avis n'existent que dans l'app. Prévenir quelqu'un qui ne l'ouvre pas demande l'e-mail (S-08).
- Le vérificateur indépendant relit les maillons tels quels : `warrantyUntil` est couvert par l'empreinte et la signature, sans changement de l'outil.

## Options écartées

- **Donner à la maison la liste des propriétaires.** C'est ce qu'elle demandera en premier. Le jour où un collectionneur l'apprend, il cesse d'accepter le passeport.
- **Offrir une garantie plus longue contre le contact.** Plusieurs maisons le font. C'est à elles d'en décider ; la case reste libre et l'app ne la monnaie pas.
- **Des fenêtres surgissantes.** Elles coupent un geste en cours, souvent devant un acheteur.
