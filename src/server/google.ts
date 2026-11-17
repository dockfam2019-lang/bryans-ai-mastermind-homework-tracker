// Verifies a Google Sign-In ID token (a JWT signed with RS256) using Web Crypto, so it runs in
// Cloudflare Workers without libraries. Checks the signature against Google's published keys,
// the issuer, the audience (our client id) and the expiry.

export interface Jwk { kid: string; kty: string; n: string; e: string; alg?: string }
export type JwksFetcher = () => Promise<Jwk[]>

const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs'
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com']

let cache: { keys: Jwk[]; until: number } | null = null

/** Google's signing keys, cached for an hour in the Worker's memory. */
export const fetchGoogleJwks: JwksFetcher = async () => {
  if (cache && cache.until > Date.now()) return cache.keys
  const res = await fetch(GOOGLE_JWKS)
  if (!res.ok) throw new Error(`Could not load Google keys (${res.status})`)
  const body = (await res.json()) as { keys: Jwk[] }
  cache = { keys: body.keys, until: Date.now() + 60 * 60 * 1000 }
  return body.keys
}

export function b64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const decodeJson = (s: string) => JSON.parse(new TextDecoder().decode(b64urlDecode(s))) as Record<string, unknown>

export interface GoogleIdentity { sub: string }

/** Returns the Google account id (`sub`) when the token is genuine, otherwise throws. */
export async function verifyGoogleIdToken(token: string, clientId: string, jwks: JwksFetcher = fetchGoogleJwks, nowSec = Math.floor(Date.now() / 1000)): Promise<GoogleIdentity> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed token')
  const [h, p, sig] = parts
  const header = decodeJson(h)
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('Unexpected token algorithm')
  const jwk = (await jwks()).find((k) => k.kid === header.kid)
  if (!jwk) throw new Error('Unknown signing key')
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(sig) as BufferSource, new TextEncoder().encode(`${h}.${p}`))
  if (!ok) throw new Error('Bad signature')
  const claims = decodeJson(p)
  if (!ISSUERS.includes(String(claims.iss))) throw new Error('Wrong issuer')
  if (claims.aud !== clientId) throw new Error('Wrong audience')
  if (typeof claims.exp !== 'number' || claims.exp < nowSec - 60) throw new Error('Token expired')
  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('No account id')
  return { sub: claims.sub }
}
