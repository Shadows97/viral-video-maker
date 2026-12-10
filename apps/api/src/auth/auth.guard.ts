import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthConfig, isValidSession, loadAuthConfig, readCookie, SESSION_COOKIE } from './auth.config';

const PUBLIC_ROUTE = 'publicRoute';
/** Route accessible sans session (santé, connexion). */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Toutes les routes sont fermées par défaut. */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly config: AuthConfig = loadAuthConfig();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    // Une écriture venue d'un autre site (même un sous-domaine voisin) est refusée.
    const origin = request.headers.origin;
    if (origin && !SAFE_METHODS.has(request.method) && !this.config.allowedOrigins.includes(origin)) {
      throw new ForbiddenException('Origine non autorisée.');
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    if (!isValidSession(readCookie(request.headers.cookie, SESSION_COOKIE), this.config)) {
      throw new UnauthorizedException('Connexion requise.');
    }
    return true;
  }
}
