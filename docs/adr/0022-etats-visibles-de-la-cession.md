# ADR-0022 : la cession a des états visibles, et le refus est enregistré

## Statut

Accepté.

## Contexte

Une offre de cession est un nonce `TRANSFER` à usage unique, valable 5 minutes (ADR-0002). Le vendeur voyait seulement un compte à rebours. Il ne savait pas si l'acheteur avait accepté. Le bouton « Refuser » de l'acheteur ne faisait que changer d'écran : le QR restait valable jusqu'à son expiration, et le vendeur n'en savait rien.

## Décision

- L'offre porte un champ `AuthNonce.declinedAt`. Son état se déduit des champs existants : `accepted` si `used`, `declined` si `declinedAt`, `expired` si `expiresAt` est passé, sinon `pending`. Pas de table ni d'énumération en plus.
- `POST /assets/:id/transfer-offers/status` (nonce dans le corps, hors des journaux d'URL) renvoie l'état. Seul le compte qui a émis l'offre peut le lire, même après la cession.
- `POST /assets/:id/decline` enregistre le refus. Une offre réservée ne peut être refusée que par son destinataire. Le refus est un `UPDATE` conditionnel, comme la consommation : une offre acceptée ne peut plus être refusée, et une offre refusée ne peut plus être acceptée.
- La feuille du vendeur interroge l'état toutes les 2 secondes tant que l'offre est en attente, et s'arrête dès qu'elle ne l'est plus.

## Conséquences

- Le vendeur voit « En attente », « Cession acceptée » ou « Cession refusée » sans recharger. Après un refus, il crée un nouveau QR.
- Interroger le serveur plutôt que le pousser (WebSocket, SSE) suffit pour une offre de 5 minutes, sans nouvelle infrastructure. À revoir si les offres durent des heures.
- Tests : `backend/test/transfer-states.e2e-spec.ts` (7 cas), et le parcours Playwright de la démo refuse puis accepte une cession.
