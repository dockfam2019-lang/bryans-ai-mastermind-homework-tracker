import { beforeEach, describe, expect, it } from 'vitest'
import { WEEK_CAPS } from '../domain/academy'
import { handle, type D1Like, type Env } from './api'
import type { Jwk } from './google'
import { createTestDb } from './testDb'

// Tue Nov 17 2026, 18:00 UTC. The academy week started Monday Nov 16.
const NOW = Date.UTC(2026, 10, 17, 18, 0, 0)
const WEEK = '2026-11-16'
const ORIGIN = 'http://localhost:8788'

let db: D1Like
let env: Env
let clock = NOW
const deps = (jwks: Jwk[] = []) => ({ jwks: async () => jwks, now: () => clock })

/** A tiny browser: keeps its own session cookie. */
function browser(e = () => env, d = deps()) {
  let cookie = ''
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await handle(new Request(ORIGIN + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), origin: ORIGIN, ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }), e(), d)
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0]
    return { status: res.status, body: (await res.json()) as Record<string, unknown> & { error?: string } }
  }
  return {
    call,
    async devJoin(who: string, name = who, grade: number | null = 10) {
      expect((await call('POST', '/api/auth/dev', { who })).status).toBe(200)
      expect((await call('POST', '/api/me/join', { displayName: name, grade, consent: true })).status).toBe(200)
      return this
    },
    score: (xp: number, extra: Record<string, unknown> = {}) => call('PUT', '/api/scores', { week: WEEK, xp, focusMin: xp, onTime: 1, streak: 2, ...extra }),
  }
}

beforeEach(async () => {
  db = await createTestDb()
  env = { DB: db, DEV_LOGIN: '1' }
  clock = NOW
})

describe('sign-in', () => {
  it('reports when Google sign-in is not configured', async () => {
    const b = browser()
    expect((await b.call('GET', '/api/config')).body).toEqual({ googleClientId: null, devLogin: true })
    expect((await b.call('POST', '/api/auth/google', { credential: 'x' })).status).toBe(503)
  })

  it('only allows the test sign-in on localhost with DEV_LOGIN set', async () => {
    const res = await handle(new Request('https://studyboard.example/api/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), env, deps())
    expect(res.status).toBe(404)
    env = { DB: db }
    expect((await browser().call('POST', '/api/auth/dev', {})).status).toBe(404)
  })

  describe('Google ID tokens', () => {
    let jwk: Jwk
    let sign: (claims: Record<string, unknown>, kid?: string) => Promise<string>
    beforeEach(async () => {
      const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
      const pub = await crypto.subtle.exportKey('jwk', pair.publicKey)
      jwk = { kid: 'k1', kty: 'RSA', n: pub.n!, e: pub.e! }
      const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      const enc = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)))
      sign = async (claims, kid = 'k1') => {
        const data = `${enc({ alg: 'RS256', kid, typ: 'JWT' })}.${enc(claims)}`
        const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(data)))
        return `${data}.${b64(sig)}`
      }
      env = { DB: db, GOOGLE_CLIENT_ID: 'client-123' }
    })
    const good = () => ({ iss: 'https://accounts.google.com', aud: 'client-123', sub: 'g-42', exp: NOW / 1000 + 600 })

    it('signs in with a genuine token and remembers the same person next time', async () => {
      const b = browser(() => env, deps([jwk]))
      expect((await b.call('POST', '/api/auth/google', { credential: await sign(good()) })).status).toBe(200)
      expect((await b.call('GET', '/api/me')).body).toMatchObject({ signedIn: true, joined: false })
      const again = browser(() => env, deps([jwk]))
      await again.call('POST', '/api/auth/google', { credential: await sign(good()) })
      const users = await db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>()
      expect(users?.n).toBe(1)
    })

    it('rejects tokens for another app, expired tokens, unknown keys and tampered tokens', async () => {
      const b = browser(() => env, deps([jwk]))
      for (const token of [
        await sign({ ...good(), aud: 'someone-else' }),
        await sign({ ...good(), exp: NOW / 1000 - 3600 }),
        await sign({ ...good(), iss: 'evil.example' }),
        await sign(good(), 'unknown-kid'),
        (await sign(good())).replace(/\.[^.]+$/, '.AAAA'),
      ]) expect((await b.call('POST', '/api/auth/google', { credential: token })).status).toBe(401)
      expect((await b.call('GET', '/api/me')).body).toEqual({ signedIn: false })
    })
  })

  it('signs out', async () => {
    const b = await browser().devJoin('ana')
    await b.call('POST', '/api/auth/logout', {})
    expect((await b.call('GET', '/api/me')).body).toEqual({ signedIn: false })
  })
})

describe('joining', () => {
  it('needs consent and a reasonable display name; signing in alone does not put you on a board', async () => {
    const b = browser()
    await b.call('POST', '/api/auth/dev', { who: 'ben' })
    expect((await b.call('GET', '/api/leaderboard')).status).toBe(403)
    expect((await b.call('POST', '/api/me/join', { displayName: 'Ben', consent: false })).status).toBe(400)
    expect((await b.call('POST', '/api/me/join', { displayName: 'x', consent: true })).body.error).toMatch(/2 to 24/)
    expect((await b.call('POST', '/api/me/join', { displayName: 'fuck0ff', consent: true })).body.error).toMatch(/different name/)
    expect((await b.call('POST', '/api/me/join', { displayName: 'Ben', grade: 13, consent: true })).status).toBe(400)
    expect((await b.call('POST', '/api/me/join', { displayName: 'Ben K', grade: 10, consent: true })).status).toBe(200)
    expect((await b.call('GET', '/api/me')).body).toMatchObject({ joined: true, displayName: 'Ben K', grade: 10, week: WEEK })
  })

  it('blocks cross-site changes', async () => {
    const b = browser()
    expect((await b.call('POST', '/api/auth/dev', { who: 'x' }, { origin: 'https://evil.example' })).status).toBe(403)
  })
})

describe('scores and leaderboards', () => {
  it('ranks the whole school by XP this week, ties broken by focus', async () => {
    const ana = await browser().devJoin('ana', 'Ana', 10)
    const ben = await browser().devJoin('ben', 'Ben', 11)
    const cy = await browser().devJoin('cy', 'Cy', 10)
    await ana.score(120); await ben.score(300); await cy.score(120, { focusMin: 200 })
    const res = await ana.call('GET', '/api/leaderboard?scope=school')
    expect((res.body.rows as { name: string; rank: number }[]).map((r) => [r.rank, r.name])).toEqual([[1, 'Ben'], [2, 'Cy'], [3, 'Ana']])
    expect(res.body.me).toMatchObject({ rank: 3, name: 'Ana', me: true })
    const grade = await ana.call('GET', '/api/leaderboard?scope=grade')
    expect((grade.body.rows as { name: string }[]).map((r) => r.name)).toEqual(['Cy', 'Ana'])
  })

  it('caps unbelievable numbers instead of trusting them', async () => {
    const ana = await browser().devJoin('ana')
    const res = await ana.score(999999, { focusMin: 99999, onTime: 500, streak: -4 })
    expect(res.body.saved).toEqual({ week: WEEK, xp: WEEK_CAPS.xp, focusMin: WEEK_CAPS.focusMin, onTime: WEEK_CAPS.onTime, streak: 0 })
  })

  it('accepts this week, and last week only until Tuesday', async () => {
    const ana = await browser().devJoin('ana')
    expect((await ana.score(10, { week: '2026-11-09' })).status).toBe(200) // Tuesday: last week still open
    clock = Date.UTC(2026, 10, 19, 12) // Thursday
    expect((await ana.score(10, { week: '2026-11-09' })).status).toBe(400)
    expect((await ana.score(10, { week: '2026-11-23' })).status).toBe(400)
    expect((await ana.score(10, { week: '2026-11-17' })).status).toBe(400) // not a Monday
  })

  it('rate limits uploads', async () => {
    const ana = await browser().devJoin('ana')
    for (let i = 0; i < 120; i++) await ana.score(i)
    expect((await ana.score(1)).status).toBe(429)
  })

  it('shows friends only once both have added each other', async () => {
    const ana = await browser().devJoin('ana', 'Ana')
    const ben = await browser().devJoin('ben', 'Ben')
    await ana.score(10); await ben.score(20)
    const benCode = (await ben.call('GET', '/api/me')).body.friendCode as string
    expect((await ana.call('POST', '/api/friends', { code: benCode })).body).toEqual({ name: 'Ben', mutual: false })
    expect((await ana.call('GET', '/api/leaderboard?scope=friends')).body.rows).toHaveLength(1)
    expect((await ben.call('GET', '/api/friends')).body.incoming).toEqual([expect.objectContaining({ name: 'Ana' })])
    const anaId = ((await ben.call('GET', '/api/friends')).body.incoming as { id: string }[])[0].id
    expect((await ben.call('POST', '/api/friends', { id: anaId })).body).toEqual({ name: 'Ana', mutual: true })
    expect((await ana.call('GET', '/api/leaderboard?scope=friends')).body.rows).toHaveLength(2)
    expect((await ana.call('POST', '/api/friends', { code: (await ana.call('GET', '/api/me')).body.friendCode })).status).toBe(400)
  })

  it('class boards are for members, and classes are compared by focus per active member', async () => {
    const ana = await browser().devJoin('ana', 'Ana')
    const ben = await browser().devJoin('ben', 'Ben')
    const cy = await browser().devJoin('cy', 'Cy')
    const dee = await browser().devJoin('dee', 'Dee')
    const math = (await ana.call('POST', '/api/classes', { name: 'Algebra II' })).body as { id: string; code: string }
    const chem = (await cy.call('POST', '/api/classes', { name: 'Chemistry' })).body as { id: string; code: string }
    expect((await ben.call('POST', '/api/classes/join', { code: math.code.toLowerCase() })).status).toBe(200)
    await dee.call('POST', '/api/classes/join', { code: chem.code })
    await ana.score(10, { focusMin: 100 }); await ben.score(10, { focusMin: 0 })
    await cy.score(10, { focusMin: 120 }) // Dee logged nothing, so Chemistry averages over Cy only
    expect((await cy.call('GET', `/api/leaderboard?scope=class:${math.id}`)).status).toBe(403)
    expect(((await ana.call('GET', `/api/leaderboard?scope=class:${math.id}`)).body.rows as unknown[]).length).toBe(2)
    const st = (await ana.call('GET', '/api/standings')).body.classes as { name: string; perPerson: number; mine: boolean }[]
    expect(st.map((c) => [c.name, c.perPerson, c.mine])).toEqual([['Chemistry', 120, false], ['Algebra II', 50, true]])
    await ana.call('POST', `/api/classes/${math.id}/leave`, {})
    expect((await ana.call('GET', '/api/classes')).body.classes).toEqual([])
  })
})

describe('leaving', () => {
  it('deletes every trace of the account', async () => {
    const ana = await browser().devJoin('ana', 'Ana')
    const ben = await browser().devJoin('ben', 'Ben')
    await ana.score(50)
    await ana.call('POST', '/api/classes', { name: 'Solo club' })
    await ana.call('POST', '/api/friends', { code: (await ben.call('GET', '/api/me')).body.friendCode })
    expect((await ana.call('DELETE', '/api/me')).status).toBe(200)
    expect((await ana.call('GET', '/api/me')).body).toEqual({ signedIn: false })
    for (const t of ['users WHERE display_name = \'Ana\'', 'weekly_scores', 'friend_links', 'classes', 'class_members']) {
      expect((await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())?.n, t).toBe(0)
    }
    expect((await ben.call('GET', '/api/leaderboard')).body.rows).toEqual([])
  })
})
