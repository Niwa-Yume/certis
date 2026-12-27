import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

// Les refus en anglais, pour la version anglaise de la démo (ADR-0013, ADR-0015). Même forme :
// ce qui s'est passé, puis comment corriger. La clé est le message français, mot pour mot.
// shortcut: les erreurs de validation (champ par champ) restent en français ; à traduire si un
// formulaire anglais en produit dans la démo.
export const ENGLISH: Record<string, string> = {
  'Cette invitation est introuvable : vérifiez le lien, ou demandez-en une nouvelle à la maison.':
    'This invitation cannot be found: check the link, or ask the house for a new one.',
  'Cette invitation a expiré : elle ne vaut que sept jours. Demandez-en une nouvelle à la maison.':
    'This invitation has expired: it is valid for seven days only. Ask the house for a new one.',
  'Un compte existe déjà avec cet e-mail : connectez-vous, puis ouvrez à nouveau l’invitation pour ajouter la pièce à votre collection.':
    'An account already exists with this e-mail: sign in, then open the invitation again to add the piece to your collection.',
  'Cette invitation est adressée à une autre adresse : connectez-vous avec le compte de l’e-mail invité.':
    'This invitation is addressed to another e-mail: sign in with the account of the invited e-mail.',
  'Cette invitation a déjà été acceptée : demandez-en une nouvelle à la maison.':
    'This invitation has already been accepted: ask the house for a new one.',
  'Le client n’a pas encore accepté l’invitation : il doit l’ouvrir avec le QR remis en boutique avant la remise.':
    'The client has not accepted the invitation yet: they must open it with the QR shown in the shop before the handover.',
  'Cette demande de révision est introuvable : rechargez la liste des révisions.':
    'This service request cannot be found: reload the list of services.',
  'Ce partage n’est plus valable : demandez au propriétaire un nouveau lien.':
    'This share is no longer valid: ask the owner for a new link.',
  'Ce partage est introuvable : vérifiez le lien, ou demandez-en un nouveau au propriétaire.':
    'This share cannot be found: check the link, or ask the owner for a new one.',
  'Cette montre est déclarée volée : elle ne peut pas partir en révision. Si elle a été retrouvée, déclarez-la retrouvée d’abord.':
    'This watch is reported stolen: it cannot go for service. If it has been recovered, report it recovered first.',
  'Une révision est déjà en cours pour cette pièce : suivez son avancement sur sa fiche.':
    'A service is already under way for this piece: follow its progress on its record.',
  'Cette pièce est déjà en atelier, ou déjà rendue : rechargez la liste des révisions.':
    'This piece is already in the workshop, or already returned: reload the list of services.',
  'Cette pièce n’est pas en atelier : recevez-la d’abord, ou rechargez la liste des révisions.':
    'This piece is not in the workshop: receive it first, or reload the list of services.',
  'Aucun compte Certis n’utilise cet e-mail : vérifiez-le, ou laissez-le vide. L’acheteur créera son compte en scannant le QR.':
    'No Certis account uses this e-mail: check it, or leave it empty. The buyer will create their account when they scan the QR.',
  'Un compte existe déjà avec cet e-mail : connectez-vous, puis acceptez la pièce.':
    'An account already exists with this e-mail: sign in, then accept the piece.',
  'E-mail ou code de secours incorrect : vérifiez la saisie. Le code compte vingt signes et ne sert qu’une fois.':
    'Wrong e-mail or recovery code: check what you typed. The code has twenty characters and works only once.',
  'Mot de passe incorrect : aucun code n’a été créé. Saisissez le mot de passe de ce compte.':
    'Wrong password: no code was created. Enter this account’s password.',
  'Aucun compte Certis n’utilise l’e-mail du premier propriétaire : vérifiez-le, ou laissez-le vide pour garder la pièce en stock.':
    'No Certis account uses the first owner’s e-mail: check it, or leave it empty to keep the piece in stock.',
  'Seuls la maison et ses détaillants peuvent inviter un client : pour vendre votre montre, créez un QR de cession.':
    'Only the house and its retailers can invite a client: to sell your watch, create a transfer QR.',
  'Ce détaillant est introuvable, ou son accès a été retiré : rechargez la liste des détaillants.':
    'This retailer cannot be found, or its access was withdrawn: reload the list of retailers.',
  'Ce lien de détaillant est introuvable ou a déjà servi : demandez-en un nouveau à la maison.':
    'This retailer link cannot be found or has already been used: ask the house for a new one.',
  'Ce lien de détaillant a expiré : il ne vaut que sept jours. Demandez-en un nouveau à la maison.':
    'This retailer link has expired: it is valid for seven days only. Ask the house for a new one.',
  'Ce lien est adressé à une autre adresse : connectez-vous avec le compte de l’e-mail invité.':
    'This link is addressed to another e-mail: sign in with the account of the invited e-mail.',
  'Ce compte est celui d’une maison : pour un accès de détaillant, demandez un lien pour une autre adresse.':
    'This account belongs to a house: for a retailer access, ask for a link to another address.',
  'Ce détaillant a déjà ouvert son accès : il se connecte avec son e-mail et son mot de passe.':
    'This retailer has already opened its access: it signs in with its e-mail and password.',
  'Ce détaillant n’a pas encore ouvert son accès : attendez qu’il ouvre son lien, puis confiez-lui la pièce.':
    'This retailer has not opened its access yet: wait until it opens its link, then entrust the piece.',
  'Un compte existe déjà avec cet e-mail : connectez-vous, puis ouvrez à nouveau ce lien.':
    'An account already exists with this e-mail: sign in, then open this link again.',
  'Cette pièce est déjà dans le stock de votre maison : ce QR sert à la remettre à un client.':
    'This piece is already in your house’s stock: this QR is for handing it to a client.',
  'Cette pièce vous est confiée : ce QR sert à la remettre à un client, pas à votre propre compte.':
    'This piece is entrusted to you: this QR is for handing it to a client, not to your own account.',
  'Cette pièce n’est plus confiée à ce détaillant : ce QR ne vaut plus. Demandez-en un nouveau à la maison.':
    'This piece is no longer entrusted to this retailer: this QR is no longer valid. Ask the house for a new one.',
  'Aucune pièce que vous avez en stock ne porte ce numéro : relisez-le sur le boîtier. Une pièce déjà remise ou reprise n’y est plus.':
    'No piece you hold in stock carries this number: read it again on the case. A piece already handed over or taken back is no longer there.',
  'Un détaillant a déjà un accès avec cette adresse : créez-lui un nouveau lien, ou retirez d’abord cet accès.':
    'A retailer already has an access with this address: create a new link for it, or withdraw that access first.',
  'Une fin de garantie demande la date de la première vente : ajoutez-la, ou laissez les deux champs vides. La garantie partira alors de la remise.':
    'A warranty end date needs the date of the first sale: add it, or leave both fields empty. The warranty will then start at the handover.',
  'La date de première vente est dans le futur : corrigez-la, ou laissez-la vide si la pièce n’a pas encore été vendue.':
    'The date of the first sale is in the future: correct it, or leave it empty if the piece has not been sold yet.',
  'La fin de garantie précède la première vente : vérifiez les deux dates sur la carte de garantie.':
    'The warranty ends before the first sale: check both dates on the warranty card.',
  'Cette cession a été refusée : ce QR ne vaut plus. Demandez au propriétaire d’en créer un nouveau.':
    'This transfer was declined: this QR is no longer valid. Ask the owner to create a new one.',
  'Ce QR a déjà servi : il ne vaut qu’une fois. Demandez-en un nouveau au propriétaire.':
    'This QR has already been used: it is valid only once. Ask the owner for a new one.',
  'Ce QR a expiré : il ne vaut que quelques minutes. Demandez-en un nouveau au propriétaire.':
    'This QR has expired: it is valid for a few minutes only. Ask the owner for a new one.',
  'Ce QR ne correspond pas à cette pièce, ou à une autre action : demandez au propriétaire d’en créer un nouveau.':
    'This QR does not match this piece, or is meant for another action: ask the owner to create a new one.',
  'Cette cession est réservée à un autre compte : connectez-vous avec l’e-mail indiqué par le vendeur, ou demandez-lui un nouveau QR.':
    'This change of ownership is reserved for another account: sign in with the e-mail the seller gave, or ask for a new QR.',
  'Cette montre est déclarée volée : elle ne peut pas changer de propriétaire. Si elle a été retrouvée, son propriétaire peut lever l’alerte.':
    'This watch is reported stolen: it cannot change owner. If it has been recovered, its owner can lift the alert.',
  'Cette montre est déjà déclarée volée : l’alerte est en place, rien d’autre à faire.':
    'This watch is already reported stolen: the alert is in place, nothing else to do.',
  'Cette montre n’est pas déclarée volée : il n’y a pas d’alerte à lever.':
    'This watch is not reported stolen: there is no alert to lift.',
  'Cette pièce est introuvable : vérifiez son lien ou son numéro de registre.':
    'This piece cannot be found: check its link or its registry number.',
  'Cette pièce est introuvable, ou elle ne vous appartient pas : vérifiez le lien, ou connectez-vous avec le compte qui la détient.':
    'This piece cannot be found, or it is not yours: check the link, or sign in with the account that holds it.',
  'Cédez d’abord vos pièces : le registre ne peut pas laisser une montre sans propriétaire.':
    'Pass on your pieces first: the registry cannot leave a watch without an owner.',
  'E-mail ou mot de passe incorrect : vérifiez la saisie, ou choisissez un nouveau mot de passe avec votre code de secours.':
    'Wrong e-mail or password: check what you typed, or set a new password with your recovery code.',
  'La montre a changé de propriétaire depuis la création de ce QR : il ne vaut plus. Demandez-en un nouveau au propriétaire actuel.':
    'The watch has changed owner since this QR was created: it is no longer valid. Ask the current owner for a new one.',
  'La montre a changé entre-temps : rechargez la page et réessayez.':
    'The watch changed in the meantime: reload the page and try again.',
  'Mot de passe incorrect : votre compte n’a pas été supprimé. Saisissez le mot de passe de ce compte.':
    'Wrong password: your account has not been deleted. Enter this account’s password.',
  'Nombre de contrôles atteint pour ce QR : demandez-en un nouveau au vendeur.':
    'Check limit reached for this QR: ask the seller for a new one.',
  'Session absente ou expirée (elle dure une heure) : reconnectez-vous.':
    'No session, or it has expired (it lasts one hour): sign in again.',
  'Seul le propriétaire de cette pièce peut créer ce QR : connectez-vous avec le compte qui la détient.':
    'Only the owner of this piece can create this QR: sign in with the account that holds it.',
  'Seul l’émetteur de cette pièce peut y enregistrer une révision : elle a été inscrite par une autre maison.':
    'Only the issuer of this piece can record a service on it: another house registered it.',
  'Seul un compte émetteur (une maison, ou un expert) peut inscrire une pièce ou enregistrer une révision : votre compte est un compte de propriétaire.':
    'Only an issuer account (a house, or an expert) can register a piece or record a service: yours is an owner account.',
  'Trop de demandes en peu de temps : patientez une minute, puis réessayez.':
    'Too many requests in a short time: wait a minute, then try again.',
  'Un compte existe déjà avec cet e-mail : connectez-vous, ou utilisez une autre adresse.':
    'An account already exists with this e-mail: sign in, or use another address.',
  'Vous êtes déjà propriétaire de cette montre : ce QR sert à la céder à quelqu’un d’autre.':
    'You already own this watch: this QR is for passing it on to someone else.',
  'Vérifiez d’abord la pièce avec le QR du vendeur : le contrôle du numéro de série n’est ouvert que dans les 10 minutes qui suivent.':
    'Check the piece with the seller’s QR first: the serial number check is open only in the 10 minutes that follow.',
};

/** Un refus en anglais quand le client le demande (Accept-Language: en…), en français sinon. */
@Catch(HttpException)
export class EnglishRefusals implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const status = exception.getStatus();
    const raw = exception.getResponse();
    // Même corps que le filtre par défaut de Nest : un texte devient { statusCode, message }.
    const body =
      typeof raw === 'string' ? { statusCode: status, message: raw } : raw;
    const message = (body as { message?: unknown }).message;
    const english =
      typeof message === 'string' &&
      /^en\b/i.test(request.headers['accept-language'] ?? '')
        ? ENGLISH[message]
        : undefined;
    http
      .getResponse<Response>()
      .status(status)
      .json(english ? { ...body, message: english } : body);
  }
}
