import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { normalizeEmail } from '../../common/dto-transforms';

/** Suppression du compte : action irréversible, le mot de passe est redemandé. */
export class EraseAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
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
