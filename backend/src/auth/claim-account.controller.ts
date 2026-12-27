import { Body, Controller, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ClaimAccountDto } from '../transfer/dto/claim.dto';
import { AuthService } from './auth.service';

// Public : l'acheteur n'a pas encore de compte. La capacité, c'est le QR de cession, montré en personne
// par le propriétaire : cinq minutes, une seule fois, pour cette montre (ADR-0025).
@Controller('assets')
export class ClaimAccountController {
  constructor(private readonly auth: AuthService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/claim/account')
  claim(@Param('id') id: string, @Body() dto: ClaimAccountDto) {
    return this.auth.claimWithAccount(id, dto);
  }
}
