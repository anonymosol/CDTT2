import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env';
import {
  accountRepository,
  type AccountRepository,
  type AccountUser,
  type PublicUser,
} from '../db/accountRepository';
import { ApiError } from '../errors';
import { hashSessionToken } from '../services/authentication';

export const sessionCookieName = 'session';
const authenticatedUsers = new WeakMap<Request, PublicUser>();

function isAdminEmail(email: string): boolean {
  return env.ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function toPublicUser(user: AccountUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'admin' && isAdminEmail(user.email) ? 'admin' : 'user',
  };
}

function sessionToken(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;

  for (const cookie of cookieHeader.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== sessionCookieName) continue;
    const token = cookie.slice(separator + 1).trim();
    return /^[0-9a-f]{64}$/i.test(token) ? token : null;
  }
  return null;
}

function setSessionCookie(response: Response, token: string, maxAgeSeconds: number): void {
  const secure = env.COOKIE_SECURE ? '; Secure' : '';
  response.append(
    'Set-Cookie',
    `${sessionCookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`,
  );
}

export function clearSessionCookie(response: Response): void {
  const secure = env.COOKIE_SECURE ? '; Secure' : '';
  response.append(
    'Set-Cookie',
    `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`,
  );
}

export function createRequireSession(
  repository: AccountRepository = accountRepository,
): RequestHandler {
  return async (request, response, next) => {
    const token = sessionToken(request);
    if (!token) {
      next(new ApiError(401, 'AUTH_REQUIRED', 'Bạn cần đăng nhập để tiếp tục.'));
      return;
    }

    const user = await repository.findSession(hashSessionToken(token));
    if (!user) {
      clearSessionCookie(response);
      next(new ApiError(401, 'SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn.'));
      return;
    }

    authenticatedUsers.set(request, toPublicUser(user));
    next();
  };
}

export const requireTrustedOrigin: RequestHandler = (
  request,
  _response,
  next: NextFunction,
) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    next();
    return;
  }

  const origin = request.get('origin');
  if (!origin || !env.FRONTEND_ORIGIN.includes(origin)) {
    next(new ApiError(403, 'CSRF_REJECTED', 'Nguồn yêu cầu không được phép.'));
    return;
  }
  next();
};

export const requireAdmin: RequestHandler = (request, _response, next) => {
  const user = authenticatedUsers.get(request);
  if (!user) {
    next(new ApiError(401, 'AUTH_REQUIRED', 'Bạn cần đăng nhập để tiếp tục.'));
    return;
  }
  if (user.role !== 'admin') {
    next(new ApiError(403, 'FORBIDDEN', 'Tài khoản không có quyền quản trị.'));
    return;
  }
  next();
};

export function currentUser(request: Request): PublicUser {
  const user = authenticatedUsers.get(request);
  if (!user) {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Bạn cần đăng nhập để tiếp tục.');
  }
  return user;
}

export function issueSessionCookie(response: Response, token: string, expiresAt: Date): void {
  const maxAgeSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  setSessionCookie(response, token, maxAgeSeconds);
}

export function requestSessionToken(request: Request): string | null {
  return sessionToken(request);
}
