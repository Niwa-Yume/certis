import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeEmail } from '../../common/dto-transforms';
import { NonceDto } from '../../nonce/dto/nonce.dto';

export class ClaimDto extends NonceDto {
  // Le nouveau propriétaire laisse son contact à la maison. Absent : non (ADR-0026).
  @IsOptional()
  @IsBoolean()
  houseContact?: boolean;
}

/** L'acheteur sans compte : le QR de cession, un e-mail, un mot de passe (ADR-0025). */
export class ClaimAccountDto extends ClaimDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt ignore tout au-delà de 72 octets
  password: string;
}
