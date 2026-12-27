# ADR-0027 : Un code de secours pour rouvrir son compte

- Statut : accepté (fusion de la PR 28, 2026-12-27)
- Date : 2026-12-27

## Contexte

L'app n'envoie aucun e-mail (S-08) et n'offrait aucun moyen de changer un mot de passe perdu. Perdre son mot de passe revenait à perdre le droit de présenter et de céder sa montre. Le passeport restait valable, sans personne pour l'ouvrir. Une succession posait le même problème.

## Décision

- Chaque compte créé reçoit un code de vingt signes (100 bits, alphabet sans I, L, O ni U), affiché une seule fois. La base n'en garde que l'empreinte.
- `POST /auth/recover` : e-mail, code, nouveau mot de passe. Le code sert une fois, et un nouveau le remplace dans le même geste. Une saisie en minuscules, avec des espaces ou un O pour un 0, est acceptée.
- La même réponse pour un code faux, un e-mail inconnu et un compte sans code. Cinq essais par minute.
- Un compte existant crée ou remplace son code depuis sa collection, mot de passe à l'appui.
- L'écran conseille de garder le code loin de la montre, et d'en confier un double à une personne de confiance.

## Conséquences

- Sans mot de passe ni code, le compte reste fermé. L'aide le dit sans détour. Laisser une maison réattribuer un passeport, montre en main, est une autre décision, non prise : elle lui donnerait le pouvoir de déplacer une montre sans l'accord de son propriétaire.
- Une session ouverte avant le changement reste valable jusqu'à une heure (durée du jeton).

## Options écartées

- **Un lien envoyé par e-mail.** C'est la suite logique, avec S-08. Il demande un service d'envoi et une adresse vérifiée. Le code reste utile après : il ne dépend pas d'une boîte aux lettres, ni de la vie de son titulaire.
- **Une question secrète.** Elle se devine.
