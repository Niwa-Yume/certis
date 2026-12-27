import { Global, Module } from '@nestjs/common';
import { CustodyService } from './custody.service';

@Global()
@Module({ providers: [CustodyService], exports: [CustodyService] })
export class CustodyModule {}
