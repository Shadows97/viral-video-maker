import 'reflect-metadata';
import { beforeAll, describe, expect, it } from 'vitest';
import { Reflector } from '@nestjs/core';
import {
  createSessionToken,
  isValidSession,
  loadAuthConfig,
  passwordMatches,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from '../auth/auth.config';
import { AuthGuard, Public } from '../auth/auth.guard';
import { LoginThrottle } from '../auth/login-throttle';

const env = {
  APP_PASSWORD: 'mot-de-passe-de-test',
  ENCRYPTION_MASTER_KEY: 'a'.repeat(64),
  CORS_ORIGINS: 'http://localhost:3000',
};

describe('authentification', () => {
  beforeAll(() => {
    Object.assign(process.env, env);
  });

  it('refuse de démarrer sans mot de passe assez long', () => {
    expect(() => loadAuthConfig({ ENCRYPTION_MASTER_KEY: 'x' })).toThrow(/APP_PASSWORD/);
    expect(() => loadAuthConfig({ APP_PASSWORD: 'court', ENCRYPTION_MASTER_KEY: 'x' })).toThrow(/APP_PASSWORD/);
  });

  it('reconnaît le bon mot de passe et ses sessions', () => {
    const config = loadAuthConfig(env);
    expect(passwordMatches('mot-de-passe-de-test', config)).toBe(true);
    expect(passwordMatches('mot-de-passe-de-tesT', config)).toBe(false);

    const token = createSessionToken(config, 1000);
    expect(isValidSession(token, config, 2000)).toBe(true);
    expect(isValidSession(token, config, 1001 + SESSION_TTL_MS)).toBe(false);
    expect(isValidSession(`9999999999999.${token.split('.')[1]}`, config, 2000)).toBe(false);
    expect(isValidSession(undefined, config)).toBe(false);
    // Changer de mot de passe déconnecte.
    const changed = loadAuthConfig({ ...env, APP_PASSWORD: 'un-autre-mot-de-passe' });
    expect(isValidSession(token, changed, 2000)).toBe(false);
  });

  it('ferme toutes les routes par défaut et refuse les écritures d’un autre site', () => {
    class Routes {
      closed() {}
      @Public()
      open() {}
    }
    const guard = new AuthGuard(new Reflector());
    const call = (handler: () => void, headers: Record<string, string>, method = 'GET') =>
      guard.canActivate({
        getHandler: () => handler,
        getClass: () => Routes,
        switchToHttp: () => ({ getRequest: () => ({ headers, method }) }),
      } as any);
    const cookie = `${SESSION_COOKIE}=${createSessionToken(loadAuthConfig(env))}`;

    expect(() => call(Routes.prototype.closed, {})).toThrow('Connexion requise');
    expect(call(Routes.prototype.open, {})).toBe(true);
    expect(call(Routes.prototype.closed, { cookie, origin: 'http://localhost:3000' }, 'POST')).toBe(true);
    expect(() => call(Routes.prototype.closed, { cookie, origin: 'https://autre.exemple' }, 'POST')).toThrow(
      'Origine',
    );
  });

  it('bloque après cinq mots de passe faux', () => {
    const throttle = new LoginThrottle();
    for (let i = 0; i < 5; i++) throttle.recordFailure('ip', i);
    expect(throttle.isBlocked('ip', 10)).toBe(true);
    expect(throttle.isBlocked('autre', 10)).toBe(false);
    expect(throttle.isBlocked('ip', 16 * 60 * 1000)).toBe(false);
  });
});
