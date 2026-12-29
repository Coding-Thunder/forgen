import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminAuthController, TenantAuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminAuthGuard, TenantAuthGuard } from './guards/auth.guards';
import { Session, SessionSchema } from './schemas/session.schema';
import { User, UserSchema } from './schemas/user.schema';

@Module({
  imports: [
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Session.name, schema: SessionSchema },
    ]),
  ],
  controllers: [TenantAuthController, AdminAuthController],
  providers: [AuthService, TenantAuthGuard, AdminAuthGuard],
  exports: [AuthService, TenantAuthGuard, AdminAuthGuard],
})
export class AuthModule {}
