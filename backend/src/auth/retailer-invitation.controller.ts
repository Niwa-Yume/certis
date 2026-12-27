import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RetailerService } from '../retailer/retailer.service';
import { AuthService } from './auth.service';
import { NewPasswordDto } from './dto/auth-credentials.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

// Public : le détaillant n'a pas encore de compte. La capacité, c'est le lien que la maison lui remet (ADR-0029).
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('retailer-invitations')
export class RetailerInvitationController {
  constructor(
    private readonly retailers: RetailerService,
    private readonly auth: AuthService,
  ) {}

  @Get(':token')
  async show(@Param('token') token: string) {
    return (await this.retailers.open(token)).view;
  }

  @Post(':token/accept')
  accept(@Param('token') token: string, @Body() dto: NewPasswordDto) {
    return this.auth.acceptRetailer(token, dto.password);
  }

  // Un compte existe déjà (un détaillant de deux maisons, ou un collectionneur) : il présente le lien, connecté.
  @UseGuards(JwtAuthGuard)
  @Post(':token/link')
  link(
    @Param('token') token: string,
    @Req() request: { user: { id: string; email: string } },
  ) {
    return this.retailers.bind(token, request.user);
  }
}
