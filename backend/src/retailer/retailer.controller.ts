import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { cleanText, normalizeEmail } from '../common/dto-transforms';
import { IssuerGuard, type IssuerRequest } from '../issuer/issuer.guard';
import { RetailerService } from './retailer.service';

class RetailerDto {
  @Transform(cleanText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail()
  email: string;
}

class EntrustDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  assetIds: string[];

  // null : la maison reprend les pièces.
  @ValidateIf((dto: EntrustDto) => dto.retailerId !== null)
  @IsString()
  retailerId: string | null;
}

// Côté maison : ses détaillants, et les pièces qu'elle leur confie (ADR-0029).
@UseGuards(JwtAuthGuard, IssuerGuard)
@Controller('house')
export class HouseRetailersController {
  constructor(private readonly retailers: RetailerService) {}

  @Get('retailers')
  list(@Req() request: IssuerRequest) {
    return this.retailers.list(request.user.issuerId!);
  }

  @Post('retailers')
  invite(@Body() dto: RetailerDto, @Req() request: IssuerRequest) {
    return this.retailers.invite(request.user.issuerId!, dto.name, dto.email);
  }

  @Post('retailers/:id/invitation')
  renew(@Param('id') id: string, @Req() request: IssuerRequest) {
    return this.retailers.renew(request.user.issuerId!, id);
  }

  @Delete('retailers/:id')
  revoke(@Param('id') id: string, @Req() request: IssuerRequest) {
    return this.retailers.revoke(request.user.issuerId!, id);
  }

  @Put('entrusted')
  entrust(@Body() dto: EntrustDto, @Req() request: IssuerRequest) {
    return this.retailers.entrust(
      request.user.issuerId!,
      dto.assetIds,
      dto.retailerId,
    );
  }
}

// Côté détaillant : les pièces confiées. Il les remet par les routes communes (invitation, QR de remise).
@UseGuards(JwtAuthGuard)
@Controller('entrusted')
export class EntrustedController {
  constructor(private readonly retailers: RetailerService) {}

  @Get()
  entrusted(@Req() request: IssuerRequest) {
    return this.retailers.entrusted(request.user.id);
  }
}
