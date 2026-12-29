import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AUTH_SCOPES, ERROR_CODES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import { EnvService } from '../../config/env.service';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  AuthService,
  TENANT_ACCESS_COOKIE,
  TENANT_REFRESH_COOKIE,
  type IssuedAuthTokens,
} from './auth.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';
import { AdminAuthGuard, TenantAuthGuard } from './guards/auth.guards';

function setAuthCookies(
  res: Response,
  env: EnvService,
  accessCookie: string,
  refreshCookie: string,
  tokens: IssuedAuthTokens,
) {
  const base = {
    httpOnly: true,
    secure: env.all.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/',
    ...(env.all.COOKIE_DOMAIN ? { domain: env.all.COOKIE_DOMAIN } : {}),
  };
  res.cookie(accessCookie, tokens.accessToken, {
    ...base,
    maxAge: tokens.accessTtlSeconds * 1000,
  });
  res.cookie(refreshCookie, tokens.refreshToken, {
    ...base,
    maxAge: tokens.refreshTtlSeconds * 1000,
  });
}

function clearAuthCookies(
  res: Response,
  env: EnvService,
  accessCookie: string,
  refreshCookie: string,
) {
  const base = {
    httpOnly: true,
    secure: env.all.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/',
    ...(env.all.COOKIE_DOMAIN ? { domain: env.all.COOKIE_DOMAIN } : {}),
  };
  res.clearCookie(accessCookie, base);
  res.clearCookie(refreshCookie, base);
}

@Controller('auth')
export class TenantAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly env: EnvService,
  ) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.authService.registerTenantUser(
      dto,
      req.header('user-agent') ?? null,
    );
    setAuthCookies(res, this.env, TENANT_ACCESS_COOKIE, TENANT_REFRESH_COOKIE, tokens);
    return { user: tokens.user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.authService.login(
      dto,
      AUTH_SCOPES.TENANT,
      req.header('user-agent') ?? null,
    );
    setAuthCookies(res, this.env, TENANT_ACCESS_COOKIE, TENANT_REFRESH_COOKIE, tokens);
    return { user: tokens.user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = req.cookies?.[TENANT_REFRESH_COOKIE];
    if (typeof raw !== 'string' || !raw) {
      throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Refresh token missing', HttpStatus.UNAUTHORIZED);
    }
    const tokens = await this.authService.refresh(
      raw,
      AUTH_SCOPES.TENANT,
      req.header('user-agent') ?? null,
    );
    setAuthCookies(res, this.env, TENANT_ACCESS_COOKIE, TENANT_REFRESH_COOKIE, tokens);
    return { user: tokens.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req.cookies?.[TENANT_REFRESH_COOKIE], AUTH_SCOPES.TENANT);
    clearAuthCookies(res, this.env, TENANT_ACCESS_COOKIE, TENANT_REFRESH_COOKIE);
    return { signedOut: true };
  }

  @Get('me')
  @UseGuards(TenantAuthGuard)
  me(@Req() req: Request) {
    return { user: req.authUser };
  }
}

@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly env: EnvService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.authService.login(
      dto,
      AUTH_SCOPES.ADMIN,
      req.header('user-agent') ?? null,
    );
    setAuthCookies(res, this.env, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, tokens);
    return { user: tokens.user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = req.cookies?.[ADMIN_REFRESH_COOKIE];
    if (typeof raw !== 'string' || !raw) {
      throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Refresh token missing', HttpStatus.UNAUTHORIZED);
    }
    const tokens = await this.authService.refresh(
      raw,
      AUTH_SCOPES.ADMIN,
      req.header('user-agent') ?? null,
    );
    setAuthCookies(res, this.env, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, tokens);
    return { user: tokens.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req.cookies?.[ADMIN_REFRESH_COOKIE], AUTH_SCOPES.ADMIN);
    clearAuthCookies(res, this.env, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE);
    return { signedOut: true };
  }

  @Get('me')
  @UseGuards(AdminAuthGuard)
  me(@Req() req: Request) {
    return { user: req.authUser };
  }
}
