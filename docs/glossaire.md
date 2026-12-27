# Glossaire

Un mot, un sens, partout : dans l'interface, le code et la base. Quand l'interface et le code divergent pour une raison historique, la colonne « Code et base » le dit. Le texte anglais de l'app suit la colonne « Anglais ».

| Terme | Anglais | Code et base | Sens |
|---|---|---|---|
| Maison | House | `Issuer` | La Maison Orvène dans la démo (fictive). L'entreprise horlogère qui inscrit ses pièces et signe leur passeport. La seule à pouvoir inscrire une pièce (ADR-0003). |
| Émetteur | Issuer | `Issuer`, rôle `ISSUER` | Une maison, vue comme signataire. À l'écran, on écrit « la maison » ; « émetteur » ne sert que dans les écrans métier. |
| Pièce | Piece, watch | `Asset` | Une montre précise, inscrite au registre. Jamais « actif » à l'écran. |
| Référence | Reference | `Asset.reference` | Le modèle tel que la maison le catalogue (une référence, plusieurs pièces). |
| Numéro de série | Serial number | `serialHash` | Le numéro gravé de la pièce. Jamais stocké en clair, seulement son empreinte (ADR-0005). Jamais demandé au client. |
| Passeport | Passport | `Asset.passport` | L'attestation signée par la maison : la pièce, sa référence, l'empreinte du numéro de série. Une JWS (ADR-0004). |
| Passeport vérifié | Verified passport | `GET /assets/:id/verify`, `/authenticate` | La signature de la maison et la chaîne concordent. Prouve l'enregistrement, pas l'objet physique : on n'écrit jamais « montre authentique ». |
| Propriétaire | Owner | `Asset.ownerId`, rôle `OWNER` | Le compte qui détient la pièce. |
| Collection | Collection | `GET /assets` | Les pièces d'un propriétaire. Pour une maison : son stock, le même pour tous ses comptes (ADR-0029). |
| Fiche de vie | Life record | `GET /assets/:id` | Le récit d'une pièce : remise, révisions, cessions. Les preuves sont dans un volet dépliable. |
| Visage | Face | `User.displayName`, `title`, `photoUrl`, `Asset.issuedById` | La personne de la maison qui a émis le passeport : nom, rôle, photo. Hors du passeport signé (ADR-0016). |
| Prochaine révision | Next service | `Issuer.serviceYears`, `nextService` | Conseillée après la dernière intervention, à l'intervalle que la maison a fixé. Rien si elle n'en a pas fixé (ADR-0026). |
| Garantie | Warranty | `Issuer.warrantyMonths`, `warrantyUntil` | Part de la remise. Sa date de fin est signée dans le maillon de remise et suit la montre à la revente (ADR-0026). S'il y en a plusieurs, la plus longue vaut (ADR-0028). |
| Reprise | Return | `house: 'return'`, `Issuer.resaleWarrantyMonths` | La maison redevient propriétaire d'une de ses pièces. Quand elle la remet, sa garantie de pièce reprise part (ADR-0028). |
| Première vente | First sale | `soldAt` | La date de vente d'une pièce que la maison inscrit après coup. Sa garantie ne repart pas (ADR-0028). |
| Contact | Contact | `Asset.houseContact` | Le propriétaire laisse son e-mail à la maison, pour une montre. Jamais coché d'avance, repris quand il veut, effacé à la cession (ADR-0026). |
| Avis | Notice | `GET /notices` | Un fait qui attend le propriétaire, en tête de sa collection, sous « À savoir ». Il disparaît quand il n'est plus vrai (ADR-0026). |
| Code de secours | Recovery code | `User.recoveryHash`, `/auth/recover` | Rouvre un compte sans le mot de passe. Montré une fois, sert une fois (ADR-0027). |
| Maillon | Link | `Event` | Une entrée de la chaîne d'une pièce, signée, qui pointe vers la précédente (ADR-0006). |
| Inscription | Registration | `MINT` | Le premier maillon : la maison inscrit la pièce. |
| Invitation | Invitation | `Invitation`, `/invitations/:token` | La maison invite son client : un QR ou un lien montré en boutique, un mot de passe, et la pièce l'attend dans sa collection (ADR-0017). |
| Détaillant | Retailer | `Retailer`, `GET /house/retailers` | La boutique qui remet à ses clients les pièces d'une maison. Un compte ordinaire, relié à la maison par un lien d'accès. Il ne possède pas les pièces (ADR-0029). |
| Pièce confiée | Entrusted piece | `Asset.retailerId`, `GET /entrusted` | Une pièce en stock que la maison a remise à un détaillant. Elle appartient à la maison jusqu'à ce que le client l'accepte (ADR-0029). |
| Attendue | Awaiting | `pending` | Une pièce promise à un client, encore dans le stock de la maison ou chez son détaillant. |
| Remise | Handover | `claim` → `handover: true` | La maison remet la pièce à son premier propriétaire : une cession réservée à son compte. Le passeport devient actif devant lui, avec le seul geste animé de l'app. |
| Carte | Card | `Asset.cardId`, `/cards/:id` | La carte physique remise avec la pièce. Son QR permanent ne dit que l'état du passeport. |
| Cession | Change of ownership | `TRANSFER`, `/transfer-offers`, `/claim` | Le passage d'un propriétaire à un autre. Un acheteur sans compte ouvre le sien en acceptant (ADR-0025). Jamais « transfert d'actif » à l'écran. |
| Révision | Service | `SERVICE`, `ServiceRequest` | Un entretien : demandé par le propriétaire, reçu en atelier, puis rendu par la maison, qui l'inscrit dans l'histoire (ADR-0018). |
| Partage | Share | `Share`, `/shares/:token` | Un lien, ou son QR, créé par le propriétaire : 1 h, 24 h ou 7 jours, avec ou sans l'histoire, arrêtable. |
| Déclaration de vol | Theft report | `STOLEN_REPORTED` | Le propriétaire déclare la pièce volée. À l'écran : « Déclarée volée le [date] par son propriétaire », un fait daté. La pièce ne peut plus être cédée. |
| Retrouvée | Recovered | `RECOVERED` | Le propriétaire lève sa déclaration de vol. |
| QR de vérification | Verification QR | `NoncePurpose.VERIFY` | Un code à durée limitée que le propriétaire présente pour qu'un tiers vérifie le passeport. |
| QR de cession | Transfer QR | `NoncePurpose.TRANSFER` | Un code à usage unique, lié à la pièce, qui permet à l'acheteur de recevoir la pièce. |
| Révocation | Revocation | `IssuerKey.revokedAt` | Une clé de maison déclarée compromise à une date : ce qu'elle a signé depuis n'est plus valable (ADR-0011). |
| Ancrage | Anchoring | `Anchor` | L'horodatage des têtes de chaîne par une autorité tierce (ADR-0007). |
| Pièce d'essai | Trial piece | `Issuer.trial` | Une pièce fictive donnée à chaque nouveau compte (ADR-0012). |
| Preuves | Proofs | `GET /assets/:id/history` | Le volet technique : signature, chaîne, ancrages. Jamais en premier. |
