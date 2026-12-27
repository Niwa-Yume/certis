import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IssuerGuard, type IssuerRequest } from '../issuer/issuer.guard';
import { AssetService } from './asset.service';
import { HouseService } from './house.service';

class TermsDto {
  // null : la maison ne promet rien, et l'app n'en dit rien.
  @ValidateIf((dto: TermsDto) => dto.warrantyMonths !== null)
  @IsInt()
  @Min(1)
  @Max(120)
  warrantyMonths: number | null;

  // Une pièce reprise puis remise par la maison. Absente : rien n'est promis de nouveau (ADR-0028).
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  resaleWarrantyMonths?: number | null;

  @ValidateIf((dto: TermsDto) => dto.serviceYears !== null)
  @IsInt()
  @Min(1)
  @Max(15)
  serviceYears: number | null;
}

class ContactDto {
  @IsBoolean()
  allowed: boolean;
}

// Le lien entre la maison et ceux qui portent ses montres (ADR-0026).
@UseGuards(JwtAuthGuard)
@Controller()
export class HouseController {
  constructor(
    private readonly houses: HouseService,
    private readonly assets: AssetService,
  ) {}

  @UseGuards(IssuerGuard)
  @Get('house')
  overview(@Req() request: IssuerRequest) {
    return this.houses.overview(request.user.issuerId!);
  }

  @UseGuards(IssuerGuard)
  @Put('house')
  setTerms(@Body() dto: TermsDto, @Req() request: IssuerRequest) {
    return this.houses.setTerms(request.user.issuerId!, dto);
  }

  // Ce que cette personne doit savoir en ouvrant l'app.
  @Get('notices')
  notices(@Req() request: IssuerRequest) {
    return this.houses.notices(request.user.id);
  }

  @Put('assets/:id/contact')
  setContact(
    @Param('id') id: string,
    @Body() dto: ContactDto,
    @Req() request: IssuerRequest,
  ) {
    return this.assets.setContact(id, request.user.id, dto.allowed);
  }
}
