import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { z } from 'zod';
import type { AuthAdapter, AuthUser } from './types.js';

export const oidcOptionsSchema = z.object({
  /** The identity provider's issuer URL. */
  issuer: z.url(),
  /** The audience the API token must carry. */
  audience: z.string().min(1),
  /** The browser app's client ID (public: PKCE, no secret). */
  clientId: z.string().min(1),
  /** Where the signing keys are; discovered from the issuer when omitted. */
  jwksUri: z.url().optional(),
  scope: z.string().default('openid profile email'),
  aliasClaim: z.string().default('preferred_username'),
  nameClaim: z.string().default('name'),
  emailClaim: z.string().default('email'),
  groupsClaim: z.string().default('groups'),
});
export type OidcOptions = z.infer<typeof oidcOptionsSchema>;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** `Olive@example.test` -> `olive`. A plain alias is just lower-cased. */
const toAlias = (v: string): string => (v.split('@')[0] ?? v).toLowerCase();

export function userFromClaims(claims: JWTPayload, o: OidcOptions): AuthUser | null {
  const raw = text(claims[o.aliasClaim]) ?? text(claims[o.emailClaim]);
  if (!raw) return null;
  const groups = claims[o.groupsClaim];
  return {
    alias: toAlias(raw),
    name: text(claims[o.nameClaim]) ?? toAlias(raw),
    email: text(claims[o.emailClaim]) ?? '',
    groups: Array.isArray(groups) ? groups.filter((g): g is string => typeof g === 'string') : [],
  };
}

/** Validates JWTs from any OIDC provider by issuer, audience and signature (JWKS). */
export function oidcAuth(input: z.input<typeof oidcOptionsSchema>): AuthAdapter {
  const options = oidcOptionsSchema.parse(input);
  let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

  async function jwks() {
    if (!keys) {
      const uri =
        options.jwksUri ??
        (
          (await (
            await fetch(`${options.issuer.replace(/\/$/, '')}/.well-known/openid-configuration`)
          ).json()) as { jwks_uri: string }
        ).jwks_uri;
      keys = createRemoteJWKSet(new URL(uri));
    }
    return keys;
  }

  return {
    async getUser(headers) {
      const token = headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
      if (!token || token.startsWith('dev:')) return null;
      try {
        const { payload } = await jwtVerify(token, await jwks(), {
          issuer: options.issuer,
          audience: options.audience,
        });
        return userFromClaims(payload, options);
      } catch {
        return null; // expired, wrong issuer or audience, bad signature, malformed: all just "not signed in"
      }
    },
  };
}
