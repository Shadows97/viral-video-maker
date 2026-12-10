import { createHmac, timingSafeEqual, createHash } from 'crypto';

export const SESSION_COOKIE = 'virale_session';
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
export const MIN_PASSWORD_LENGTH = 12;

export interface AuthConfig {
  password: string;
  /** Clé de signature des sessions : change avec le mot de passe, ce qui déconnecte tout le monde. */
  sessionKey: Buffer;
  allowedOrigins: string[];
  cookieSecure: boolean;
}

/** Lit la configuration. L'API refuse de démarrer sans mot de passe plutôt que de rester ouverte. */
export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const password = env.APP_PASSWORD || '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`APP_PASSWORD manquant ou trop court (${MIN_PASSWORD_LENGTH} caractères minimum).`);
  }
  const secret = env.ENCRYPTION_MASTER_KEY || '';
  if (!secret) throw new Error('ENCRYPTION_MASTER_KEY manquant.');
  return {
    password,
    sessionKey: createHmac('sha256', secret).update(`session:${password}`).digest(),
    allowedOrigins: (env.CORS_ORIGINS || 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
    cookieSecure: env.COOKIE_SECURE === 'true',
  };
}

export function passwordMatches(candidate: string, config: AuthConfig): boolean {
  const hash = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(hash(candidate), hash(config.password));
}

const sign = (payload: string, config: AuthConfig) =>
  createHmac('sha256', config.sessionKey).update(payload).digest('base64url');

export function createSessionToken(config: AuthConfig, now = Date.now()): string {
  const expires = String(now + SESSION_TTL_MS);
  return `${expires}.${sign(expires, config)}`;
}

export function isValidSession(token: string | undefined, config: AuthConfig, now = Date.now()): boolean {
  const [expires, signature, ...rest] = (token || '').split('.');
  if (!expires || !signature || rest.length > 0) return false;
  const expected = Buffer.from(sign(expires, config));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return false;
  return Number(expires) > now;
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}
