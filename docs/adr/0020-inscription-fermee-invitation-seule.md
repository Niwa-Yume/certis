# ADR-0020 — Inscription fermée : un compte naît d'une invitation

- Statut : accepté
- Date : 2026-11-30
- Remplace ADR-0012 sur un point : la pièce d'essai n'est plus donnée à l'inscription

## Contexte

`POST /auth/register` ouvrait l'app à n'importe qui : un e-mail, un mot de passe, un compte, et une pièce d'essai. Or la démo et le modèle reposent sur la maison : elle inscrit la pièce, elle invite son client en boutique (ADR-0017), et la revente passe par elle. Un compte ouvert hors de ce circuit n'a ni maison, ni pièce, ni provenance.

## Décision

- Plus aucune inscription publique : la route `POST /auth/register`, son DTO et son écran mobile sont supprimés.
- Un compte naît de l'acceptation d'une invitation (`POST /invitations/:token/accept`), qu'une maison envoie sur une pièce de son stock (ADR-0017). Le compte reçoit la pièce, attendue dans sa collection.
- Le compte de la maison lui-même se crée hors de l'app, par `issuer:grant`, avec `ISSUER_PASSWORD`. C'est le seul chemin hors invitation, et il n'est pas exposé par l'API.
- La connexion reste ouverte (`POST /auth/login`, limitée à 10 par minute par IP).
- Les comptes de test et de démo naissent sans HTTP : le seed (dev), les helpers e2e (invitation), `registerUser` côté tests (service et jeton signé).

## Conséquences

- Un propriétaire ne peut plus céder une pièce à une adresse sans compte : la cession refuse, et renvoie vers l'invitation de la maison. Une invitation émise par un propriétaire, pour sa propre cession, est une autre décision, non prise ici.
- La pièce d'essai n'est plus donnée à personne : le code (`giveTrialPiece`, la maison fictive d'essai) reste en place, à retirer ou à garder selon la suite (question ouverte).
- Les tests e2e contrôlent que `POST /auth/register` répond 404 (P10 dans `try-certis.e2e-spec.ts`).

## Options écartées

- **Garder l'inscription, mais la masquer dans l'interface.** Une route ouverte reste une route ouverte : l'API la sert à qui la trouve.
- **Une commande « créer un compte » hors invitation, pour les clients.** Un compte sans maison n'a pas de sens dans ce modèle ; seule la maison, par son émetteur, ouvre un compte d'émetteur.
