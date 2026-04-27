import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { loadEnv } from './env.js';

export type Role = 'RECEPTION' | 'EMPLOYEE' | 'ADMIN';

export interface AccessTokenPayload extends JWTPayload {
  sub: string; // user id
  role: Role;
  email: string;
}

const ISSUER = 'visitorapp';

function accessSecret() {
  return new TextEncoder().encode(loadEnv().JWT_ACCESS_SECRET);
}

function refreshSecret() {
  return new TextEncoder().encode(loadEnv().JWT_REFRESH_SECRET);
}

export async function signAccessToken(payload: { sub: string; role: Role; email: string }) {
  const env = loadEnv();
  return new SignJWT(payload as unknown as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_TTL)
    .sign(accessSecret());
}

export async function signRefreshToken(payload: { sub: string; jti: string }) {
  const env = loadEnv();
  return new SignJWT(payload as unknown as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(env.JWT_REFRESH_TTL)
    .sign(refreshSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, accessSecret(), { issuer: ISSUER });
  return payload as AccessTokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string; jti: string }> {
  const { payload } = await jwtVerify(token, refreshSecret(), { issuer: ISSUER });
  return { sub: payload.sub as string, jti: payload.jti as string };
}
