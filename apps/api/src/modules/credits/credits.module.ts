import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { CreditsController } from './credits.controller';
import { CreditsService } from './credits.service';
import {
  CreditAccount,
  CreditAccountSchema,
} from './schemas/credit-account.schema';
import {
  CreditTransaction,
  CreditTransactionSchema,
} from './schemas/credit-transaction.schema';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    TenancyModule,
    MongooseModule.forFeature([
      { name: CreditAccount.name, schema: CreditAccountSchema },
      { name: CreditTransaction.name, schema: CreditTransactionSchema },
    ]),
  ],
  controllers: [CreditsController],
  providers: [CreditsService],
  exports: [CreditsService],
})
export class CreditsModule {}
