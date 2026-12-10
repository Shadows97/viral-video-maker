import { Body, Controller, Get, HttpCode, HttpException, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createSessionToken, loadAuthConfig, passwordMatches, SESSION_COOKIE, SESSION_TTL_MS } from './auth.config';
import { Public } from './auth.guard';
import { LoginThrottle } from './login-throttle';

@Controller('auth')
export class AuthController {
  private readonly config = loadAuthConfig();
  private readonly throttle = new LoginThrottle();

  private cookieOptions() {
    return { httpOnly: true, sameSite: 'strict' as const, secure: this.config.cookieSecure, path: '/api' };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body('password') password: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const client = req.ip || 'unknown';
    if (this.throttle.isBlocked(client)) {
      throw new HttpException('Trop d’essais. Réessayez dans 15 minutes.', 429);
    }
    if (typeof password !== 'string' || !passwordMatches(password, this.config)) {
      this.throttle.recordFailure(client);
      throw new UnauthorizedException('Mot de passe incorrect.');
    }
    this.throttle.reset(client);
    res.cookie(SESSION_COOKIE, createSessionToken(this.config), { ...this.cookieOptions(), maxAge: SESSION_TTL_MS });
    return { ok: true };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
    return { ok: true };
  }

  @Get('me')
  me() {
    return { ok: true };
  }
}
