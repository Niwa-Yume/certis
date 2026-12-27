import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsBoolean,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { cleanText, normalizeEmail } from '../../common/dto-transforms';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_HINT = {
  message: 'saisissez une date complète, par exemple 2021-03-14',
};

/** Inscription d'une pièce par son émetteur. */
export class CreateAssetDto {
  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  brand: string;

  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  model: string;

  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reference: string;

  /** Gravé sur le boîtier. Jamais stocké : seule son empreinte entre dans le passeport (ADR-0005). */
  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  serial: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  movement?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  case?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  dial?: string;

  @IsOptional()
  @Transform(cleanText)
  @IsString()
  @MaxLength(120)
  bracelet?: string;

  /** URL de l'émetteur, ou photo servie par l'API (`/public/…`), qui suit l'adresse de l'API d'un appareil à l'autre. */
  @IsOptional()
  @Transform(cleanText)
  @Matches(/^(https?:\/\/\S+|\/public\/[\w./-]+)$/, {
    message: 'une adresse qui commence par https://, ou un chemin /public/…',
  })
  @MaxLength(2048)
  imageUrl?: string;

  /** Photo détourée (fond transparent) : la montre flotte sur le fond de la page. */
  @IsOptional()
  @IsBoolean()
  imageCutout?: boolean;

  /** Pièce déjà vendue quand la maison l'inscrit : le jour de sa première vente (ADR-0028). */
  @IsOptional()
  @Transform(cleanText)
  @Matches(DAY, DAY_HINT)
  @IsISO8601({ strict: true }, DAY_HINT)
  soldAt?: string;

  /** La fin de sa garantie d'origine, recopiée de ses papiers. Seulement avec `soldAt`. */
  @IsOptional()
  @Transform(cleanText)
  @Matches(DAY, DAY_HINT)
  @IsISO8601({ strict: true }, DAY_HINT)
  warrantyUntil?: string;

  /** Premier propriétaire, enregistré à la vente. Sans lui, la pièce reste dans le stock de l'émetteur. */
  @IsOptional()
  @Transform(normalizeEmail)
  @IsEmail()
  ownerEmail?: string;
}

export class ServiceDto {
  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  note: string;
}

export class SerialDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  serial: string;
}

export class SerialCheckDto extends SerialDto {
  @IsUUID('4')
  nonce: string;
}

/** La maison invite le client d'une pièce de son stock : son e-mail, rien d'autre. */
export class InviteDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;
}
