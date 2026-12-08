// Makes the key pair push notifications are signed with. Run once: node scripts/vapid-keys.mjs
// The public key goes in both wrangler.toml files; the private key is a secret (see docs/PUSH.md).
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
const b64url = (b) => Buffer.from(b).toString('base64url')
console.log(`VAPID_PUBLIC_KEY=${b64url(raw)}`)
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`)
