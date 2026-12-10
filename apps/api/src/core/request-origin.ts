import type { Request } from 'express';

/** Resolve the public origin (protocol + host) for an incoming HTTP request. */
export function getRequestOrigin(req?: Request): string | undefined {
  if (!req) return undefined;
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto?.split(',')[0]?.trim() || req.protocol || 'https';
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost?.split(',')[0]?.trim() || req.get('host');
  return host ? `${proto}://${host}` : undefined;
}
