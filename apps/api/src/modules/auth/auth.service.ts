import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  AUTH_SCOPES,
  ERROR_CODES,
  USER_STATUSES,
  type AuthScope,
  type AuthUserSummary,
} from '@forge/shared';
import { getDictionary } from '@forge/content';
import { AppError } from '../../common/app.error';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../../common/crypto.util';
import { EnvService } from '../../config/env.service';
import type { LoginDto, RegisterDto } from './dto/auth.dto';
import { Session, type SessionDocument } from './schemas/session.schema';
import { User, type UserDocument } from './schemas/user.schema';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  scope: AuthScope;
  isPlatformAdmin: boolean;
  tokenVersion: number;
  tenantId: string | null;
}

export interface IssuedAuthTokens {
  accessToken: string;
  refreshToken: string;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  user: AuthUserSummary;
}

export const TENANT_ACCESS_COOKIE = 'forge_access';
export const TENANT_REFRESH_COOKIE = 'forge_refresh';
export const ADMIN_ACCESS_COOKIE = 'forge_admin_access';
export const ADMIN_REFRESH_COOKIE = 'forge_admin_refresh';

const TENANT_JWT_AUD = 'forge:tenant';
const ADMIN_JWT_AUD = 'forge:admin';

@Injectable()
export class AuthService {
  private readonly errorsCopy = getDictionary('en').errors;

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Session.name) private readonly sessionModel: Model<SessionDocument>,
    private readonly jwtService: JwtService,
    private readonly env: EnvService,
  ) {}

  private getScopeConfig(scope: AuthScope) {
    if (scope === AUTH_SCOPES.ADMIN) {
      return {
        accessSecret: this.env.all.JWT_ADMIN_ACCESS_SECRET,
        accessTtlSeconds: this.env.all.ADMIN_ACCESS_TTL_SECONDS,
        refreshTtlSeconds: this.env.all.ADMIN_REFRESH_TTL_SECONDS,
        audience: ADMIN_JWT_AUD,
      };
    }
    return {
      accessSecret: this.env.all.JWT_ACCESS_SECRET,
      accessTtlSeconds: this.env.all.JWT_ACCESS_TTL_SECONDS,
      refreshTtlSeconds: this.env.all.JWT_REFRESH_TTL_SECONDS,
      audience: TENANT_JWT_AUD,
    };
  }

  private async issueTokens(
    user: UserDocument,
    scope: AuthScope,
    userAgent: string | null,
    tenantId: string | null = null,
  ): Promise<IssuedAuthTokens> {
    const scopeCfg = this.getScopeConfig(scope);
    const payload: AccessTokenPayload = {
      sub: user._id.toString(),
      email: user.email,
      scope,
      isPlatformAdmin: user.isPlatformAdmin,
      tokenVersion: user.tokenVersion,
      tenantId,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: scopeCfg.accessSecret,
      expiresIn: scopeCfg.accessTtlSeconds,
      audience: scopeCfg.audience,
      issuer: 'forge-api',
    });

    const refreshToken = generateOpaqueToken(48);
    const expiresAt = new Date(Date.now() + scopeCfg.refreshTtlSeconds * 1000);

    await this.sessionModel.create({
      userId: user._id,
      scope,
      tenantId: tenantId ? new Types.ObjectId(tenantId) : null,
      refreshTokenHash: sha256Hex(refreshToken),
      expiresAt,
      revokedAt: null,
      userAgent,
    });

    return {
      accessToken,
      refreshToken,
      accessTtlSeconds: scopeCfg.accessTtlSeconds,
      refreshTtlSeconds: scopeCfg.refreshTtlSeconds,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        isPlatformAdmin: user.isPlatformAdmin,
        scope,
        tenantId,
      },
    };
  }

  async registerTenantUser(
    dto: RegisterDto,
    userAgent: string | null,
  ): Promise<IssuedAuthTokens> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'An account with this email already exists',
        HttpStatus.CONFLICT,
      );
    }

    const passwordHash = await hashPassword(dto.password);
    const user = await this.userModel.create({
      email: normalizedEmail,
      name: dto.name.trim(),
      passwordHash,
      status: USER_STATUSES.ACTIVE,
      isPlatformAdmin: false,
      tokenVersion: 0,
      lastLoginAt: new Date(),
    });

    return this.issueTokens(user, AUTH_SCOPES.TENANT, userAgent, null);
  }

  async login(
    dto: LoginDto,
    scope: AuthScope,
    userAgent: string | null,
  ): Promise<IssuedAuthTokens> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.userModel.findOne({ email: normalizedEmail });

    if (!user || user.status !== USER_STATUSES.ACTIVE) {
      throw new AppError(
        ERROR_CODES.INVALID_CREDENTIALS,
        this.errorsCopy.invalidCredentials,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const valid = await verifyPassword(dto.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        ERROR_CODES.INVALID_CREDENTIALS,
        this.errorsCopy.invalidCredentials,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (scope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
      throw new AppError(
        ERROR_CODES.ADMIN_ACCESS_REQUIRED,
        this.errorsCopy.adminRequired,
        HttpStatus.FORBIDDEN,
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    return this.issueTokens(user, scope, userAgent, null);
  }

  async verifyAccessToken(token: string, expectedScope: AuthScope): Promise<AccessTokenPayload> {
    const scopeCfg = this.getScopeConfig(expectedScope);
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: scopeCfg.accessSecret,
        audience: scopeCfg.audience,
        issuer: 'forge-api',
      });
    } catch {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        this.errorsCopy.unauthorized,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (payload.scope !== expectedScope) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        this.errorsCopy.forbidden,
        HttpStatus.FORBIDDEN,
      );
    }

    if (expectedScope === AUTH_SCOPES.ADMIN && !payload.isPlatformAdmin) {
      throw new AppError(
        ERROR_CODES.ADMIN_ACCESS_REQUIRED,
        this.errorsCopy.adminRequired,
        HttpStatus.FORBIDDEN,
      );
    }

    const user = await this.userModel.findById(payload.sub).lean();
    if (
      !user ||
      user.status !== USER_STATUSES.ACTIVE ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        this.errorsCopy.unauthorized,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (expectedScope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
      throw new AppError(
        ERROR_CODES.ADMIN_ACCESS_REQUIRED,
        this.errorsCopy.adminRequired,
        HttpStatus.FORBIDDEN,
      );
    }

    return payload;
  }

  async refresh(
    refreshToken: string,
    expectedScope: AuthScope,
    userAgent: string | null,
  ): Promise<IssuedAuthTokens> {
    const tokenHash = sha256Hex(refreshToken);
    const session = await this.sessionModel.findOne({
      refreshTokenHash: tokenHash,
      scope: expectedScope,
      revokedAt: null,
    });

    if (!session || session.expiresAt.getTime() < Date.now()) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        this.errorsCopy.unauthorized,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const user = await this.userModel.findById(session.userId);
    if (!user || user.status !== USER_STATUSES.ACTIVE) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        this.errorsCopy.unauthorized,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (expectedScope === AUTH_SCOPES.ADMIN && !user.isPlatformAdmin) {
      throw new AppError(
        ERROR_CODES.ADMIN_ACCESS_REQUIRED,
        this.errorsCopy.adminRequired,
        HttpStatus.FORBIDDEN,
      );
    }

    session.revokedAt = new Date();
    await session.save();

    return this.issueTokens(
      user,
      expectedScope,
      userAgent,
      session.tenantId ? session.tenantId.toString() : null,
    );
  }

  async logout(refreshToken: string | undefined, scope: AuthScope): Promise<void> {
    if (!refreshToken) {
      return;
    }
    await this.sessionModel.updateOne(
      { refreshTokenHash: sha256Hex(refreshToken), scope, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
}
