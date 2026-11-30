import { DEMO_HOUSE, DEMO_HOUSE_LOCAL } from '../catalog/catalog';
import { CreateAssetDto } from './dto/create-asset.dto';

/**
 * La pièce d'essai (ADR-0012). Plus donnée à l'inscription depuis la fermeture de l'inscription
 * (ADR-0020) : code gardé, à retirer ou à garder selon la suite. Sa marque est celle de la maison de
 * démo locale (DEMO_HOUSE_FILE) si elle existe, sinon « Certis ». Ses caractéristiques restent fictives :
 * elle ne peut faire passer aucune vraie montre pour authentique.
 */
export const TRIAL_PIECE: Omit<CreateAssetDto, 'ownerEmail'> = {
  brand: DEMO_HOUSE_LOCAL ? DEMO_HOUSE : 'Certis',
  model: 'Pièce d’essai',
  name: 'Pièce d’essai',
  reference: 'ESSAI-01',
  // Le même pour toutes : chacun peut essayer le contrôle du numéro de série.
  serial: 'ESSAI-0001',
  movement: 'Aucun : pièce de démonstration',
  case: 'Fictif',
  dial: 'Fictif',
  bracelet: 'Fictif',
};

export const TRIAL_ISSUER = 'Certis · pièces d’essai';

// Compte système qui détient les pièces d'essai rendues. Sans domaine de premier niveau :
// l'inscription (IsEmail) le refuse, personne ne peut le réclamer.
export const TRIAL_ACCOUNT = 'essai@certis';
