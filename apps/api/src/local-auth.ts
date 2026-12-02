import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import type { LocalAccount, LocalAccountStorage } from './local-storage.ts'
import { json, type Auth } from './index.ts'

const passwordHash = (password: string, salt: string) => scryptSync(password, salt, 64)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const token = () => randomBytes(32).toString('base64url')
const sessionAge = 3600
type Challenge = { email: string; purpose: 'verify' | 'reset'; expires: number }

export function localAuth(storage?: LocalAccountStorage): Auth & { mailbox: Map<string, { purpose: Challenge['purpose']; code: string }[]>; grantAdmin(email: string): boolean } {
  const people = new Map(storage?.load())
  const save = (email: string,account: LocalAccount) => {
    storage?.save(email,account)
    people.set(email,account)
  }
  const mailbox = new Map<string, { purpose: Challenge['purpose']; code: string }[]>()
  const challenges = new Map<string, Challenge>()
  const sessions = new Map<string, { email: string; expires: number }>()
  let attempts = 0
  let windowStart = Date.now()
  const sessionKey = (request: Request) => digest(/(?:^|;\s*)aftercart_session=([\w-]{43})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? '')
  const cookie = (value: string, age: number, secure: boolean) => `aftercart_session=${value}; HttpOnly; SameSite=Strict; Path=/v1; Max-Age=${age}${secure ? '; Secure' : ''}`
  const challenge = (email: string, purpose: Challenge['purpose']) => {
    const code = token()
    for (const [key, record] of challenges) if (record.email === email && record.purpose === purpose) challenges.delete(key)
    challenges.set(digest(code), { email, purpose, expires: Date.now() + 900_000 })
    mailbox.set(email, [{ purpose, code }])
  }
  return {
    mailbox,
    grantAdmin(email) {
      const person = people.get(email)
      if (!person?.identity.verified) return false
      save(email,{...person,identity:{...person.identity,role:'admin'}})
      return true
    },
    async authenticate(request) {
      const session = sessions.get(sessionKey(request))
      return session && session.expires > Date.now() ? people.get(session.email)?.identity ?? null : null
    },
    async handle(request) {
      const endpoint = new URL(request.url).pathname.split('/').at(-1)
      if (request.method === 'GET' && endpoint === 'session') {
        const identity = await this.authenticate(request)
        return identity ? json(identity) : json({ error:'authentication-required' }, 401)
      }
      const origin = localOrigin(request)
      if (request.method !== 'POST' || !origin || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
        return json({ error:'invalid-request' }, 403)
      }
      if (Date.now() - windowStart >= 60_000) { attempts = 0; windowStart = Date.now() }
      if (++attempts > 30) return json({ error:'rate-limited' }, 429)
      const secure = origin.startsWith('https:')
      if (endpoint === 'sign-out') {
        sessions.delete(sessionKey(request))
        return new Response(null, {status:204, headers:{'Set-Cookie':cookie('', 0, secure), 'Cache-Control':'no-store'}})
      }
      let input: Record<string, unknown>
      try {
        const value = await request.text()
        if (value.length > 4096) return json({error:'invalid-input'}, 400)
        input = JSON.parse(value)
        if (!input || typeof input !== 'object' || Array.isArray(input)) return json({error:'invalid-input'}, 400)
      } catch { return json({error:'invalid-input'}, 400) }
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input.password === 'string' ? input.password : ''
      const acceptable = password.length >= 12 && password.length <= 128
      const person = people.get(email)
      if (endpoint === 'sign-up') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !acceptable) return json({error:'invalid-input'}, 400)
        if (!person) {
          const salt = token()
          save(email, { identity: {userId:crypto.randomUUID(), workspaceId:crypto.randomUUID(), role:'member', verified:false}, salt, hash:passwordHash(password, salt) })
        }
        if (!person?.identity.verified) challenge(email, 'verify')
        return json({status:'verification-pending'}, 202)
      }
      if (endpoint === 'request-reset') {
        if (person) challenge(email, 'reset')
        return json({status:'accepted'}, 202)
      }
      if (endpoint === 'verify' || endpoint === 'reset') {
        const key = digest(typeof input.code === 'string' ? input.code : '')
        const record = challenges.get(key)
        const account = record && people.get(record.email)
        if (!record || !account || record.purpose !== endpoint || record.expires <= Date.now() || (endpoint === 'reset' && !acceptable)) {
          return json({error:'invalid-challenge'}, 400)
        }
        if (endpoint === 'verify') save(record.email,{...account,identity:{...account.identity,verified:true}})
        else {
          const salt = token()
          save(record.email,{...account,salt,hash:passwordHash(password,salt)})
          for (const [id, session] of sessions) if (session.email === record.email) sessions.delete(id)
        }
        challenges.delete(key)
        mailbox.delete(record.email)
        return json({status:'ok'})
      }
      if (endpoint !== 'sign-in') return json({error:'not-found'}, 404)
      if (!acceptable) return json({error:'invalid-credentials'}, 401)
      const candidate = passwordHash(password, person?.salt ?? 'local-dummy')
      if (!person || !timingSafeEqual(person.hash, candidate) || !person.identity.verified) return json({error:'invalid-credentials'}, 401)
      const id = token()
      sessions.delete(sessionKey(request))
      for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key)
      sessions.set(digest(id), {email, expires:Date.now() + sessionAge * 1000})
      return new Response(null, { status:204, headers:{'Set-Cookie':cookie(id, sessionAge, secure), 'Cache-Control':'no-store'} })
    },
  }
}

export function localOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return origin && /^https?:\/\/(localhost|127\.0\.0\.1):(5173|5174|3000)$/.test(origin) ? origin : null
}
