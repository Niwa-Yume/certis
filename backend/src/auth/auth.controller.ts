import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import {
  EraseAccountDto,
  LoginDto,
  RecoverDto,
} from './dto/auth-credentials.dto';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

// Pas d'inscription ouverte (ADR-0020) : un compte naît d'une invitation (InvitationController)
// ou d'une cession présentée en personne (ClaimAccountController, ADR-0025).
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Force brute : 10 tentatives par minute et par IP.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  // Un code de 100 bits ne se devine pas ; la limite protège surtout le calcul du mot de passe (bcrypt).
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('recover')
  recover(@Body() dto: RecoverDto) {
    return this.authService.recover(dto.email, dto.code, dto.password);
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('recovery-code')
  recoveryCode(
    @Body() dto: EraseAccountDto,
    @Req() request: Request & { user: { id: string } },
  ) {
    return this.authService.renewRecoveryCode(request.user.id, dto.password);
  }

  // Le front adapte l'interface au rôle : seul un émetteur voit « Inscrire une pièce ».
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() request: Request & { user: { id: string } }) {
    return this.authService.me(request.user.id);
  }

  // Droit à l'effacement (S-01). Même limite que la connexion : le mot de passe y est vérifié.
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Delete('me')
  @HttpCode(204)
  erase(
    @Body() dto: EraseAccountDto,
    @Req() request: Request & { user: { id: string } },
  ) {
    return this.authService.erase(request.user.id, dto.password);
  }
}
