# ADR-0025 : L'acheteur entre par la cession

- Statut : accepté (fusion de la PR 28, 2026-12-27)
- Date : 2026-12-27
- Revient sur l'ADR-0020 en un point : la question qu'elle laissait ouverte (« une invitation émise par un propriétaire, pour sa propre cession »)

## Contexte

Depuis l'ADR-0020, un compte ne naît que de l'invitation d'une maison. Or presque tous les acheteurs de seconde main arrivent sans compte. Ils vérifiaient la montre, lisaient « Acceptez la pièce », scannaient le QR de cession, puis tombaient sur « Demandez une invitation à votre maison ». La montre changeait de mains, pas son passeport. Le cycle s'arrêtait à la première revente, là où un passeport sert le plus.

## Décision

- `POST /assets/:id/claim/account`, public, limité à dix par minute : le QR de cession, un e-mail, un mot de passe. Le compte et la cession tiennent dans la même transaction. Si la montre ne passe pas, le compte n'existe pas.
- La capacité reste le QR : présenté par le propriétaire, valable cinq minutes, une fois, pour cette montre. Il n'y a toujours pas d'inscription ouverte.
- Le QR est contrôlé avant l'e-mail. Sans QR valable, on n'apprend pas si une adresse a un compte.
- Une cession réservée à un compte (ADR-0019) ne peut pas en créer un autre.
- La maison peut remettre une pièce à un client présent sans l'inviter d'abord. L'invitation garde son usage : préparer la pièce avant la visite.

## Conséquences

- L'e-mail n'est pas vérifié (S-08). Une faute de frappe laisse un compte utilisable, mais injoignable. Le code de secours (ADR-0027) couvre la perte du mot de passe.
- Un vendeur qui laisse photographier son QR peut voir la montre partir chez un inconnu, comme avant. L'écran demande de le montrer en personne.

## Options écartées

- **Rouvrir l'inscription à tous.** Elle recrée des comptes sans montre, ce que l'ADR-0020 a fermé.
- **Une invitation envoyée par le vendeur.** Elle ajoute un écran et un délai à une vente qui se fait face à face. Le QR de cession porte déjà tout ce qu'il faut.
