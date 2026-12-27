import { Module } from '@nestjs/common';
import { AssetModule } from '../asset/asset.module';
import {
  EntrustedController,
  HouseRetailersController,
} from './retailer.controller';
import { RetailerService } from './retailer.service';

@Module({
  imports: [AssetModule],
  controllers: [HouseRetailersController, EntrustedController],
  providers: [RetailerService],
  exports: [RetailerService],
})
export class RetailerModule {}
