import { randomBytes } from 'crypto';
import { sha256 } from '../crypto/crypto.service';

// Alphabet de Crockford : ni I, ni L, ni O, ni U. Ce code se recopie à la main (ADR-0027).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Vingt signes, soit 100 bits : hors de portée d'une recherche, même si l'empreinte fuit. */
export const newRecoveryCode = () =>
  [...randomBytes(20)]
    .map((byte) => ALPHABET[byte % 32])
    .join('')
    .replace(/(.{5})(?=.)/g, '$1-');

/** Tel qu'on le recopie : minuscules, espaces, O pour 0, I ou L pour 1. */
export const recoveryDigest = (code: string) =>
  sha256(
    code
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1'),
  );
