import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { normalizeEmail } from '../../common/dto-transforms';

/** Une action sensible (effacer le compte, changer le code de secours) : le mot de passe est redemandé. */
export class EraseAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

/** Un compte qui naît d'un lien : l'e-mail est déjà connu, il ne manque que le mot de passe. */
export class NewPasswordDto {
  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt ignore tout au-delà de 72 octets
  password: string;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  // Pas de longueur minimale ici : un compte existant garde son mot de passe.
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class RecoverDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
