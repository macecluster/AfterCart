import { demo, type DemoState } from '../../../fixtures/demo.ts'
import { reconcile } from '../../../packages/domain/src/index.ts'

export type Identity = { userId: string; workspaceId: string; role: 'member' | 'admin'; verified: boolean }
export interface Auth {
  authenticate(request: Request): Promise<Identity | null>
  handle(request: Request): Promise<Response>
}
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
} })
interface Store {
  read(workspaceId: string): Promise<ReturnType<typeof demo> | null>
}
export interface PrivateDocuments {
  get(key: string): Promise<{body: ReadableStream; contentType: string} | null>
}
export interface ProviderAdapter<Connection, Event> {
  verify(connection: Connection): Promise<boolean>
  sync(connection: Connection, cursor?: string): Promise<{ events: Event[]; cursor: string }>
  revoke(connection: Connection): Promise<void>
}
export function application(auth?: Auth, store?: Store, forwarding?: (request: Request, workspaceId: string) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    const { pathname } = url
    if (pathname.startsWith('/v1/auth/')) return auth ? auth.handle(request) : json({ error: 'unavailable' }, 503)
    if (request.method !== 'GET' && pathname !== '/v1/forwarding') return json({ error:'method-not-allowed' }, 405)
    if (pathname === '/v1/health') return json({ status: 'ok' })
    if (pathname === '/v1/demo') {
      const state = url.searchParams.get('state') ?? 'full'
      if (!['full','sparse','empty'].includes(state)) return json({ error:'invalid-demo-state' }, 400)
      return json({ synthetic:true, ...demo(state as DemoState) })
    }
    const identity = await auth?.authenticate(request)
    if (!identity?.verified) return json({ error:'authentication-required' }, 401)
    const requestedWorkspace = url.searchParams.get('workspace')
    if (requestedWorkspace && requestedWorkspace !== identity.workspaceId) return json({ error:'forbidden' }, 403)
    if (pathname === '/v1/forwarding') return forwarding ? forwarding(request,identity.workspaceId) : json({error:'unavailable'},503)
    if (pathname === '/v1/admin') return identity.role === 'admin'
      ? json({ status:'local', providers: [] }) : json({ error:'forbidden' }, 403)
    const data = await store?.read(identity.workspaceId)
    if (!data) return json({ error:'workspace-unavailable' }, 404)
    if (pathname === '/v1/overview') return json(data)
    if (pathname === '/v1/orders') return json(data.orders)
    if (pathname.startsWith('/v1/orders/')) {
      const order = data.orders.find(record => record.id === pathname.split('/').at(-1))
      return order ? json(order) : json({ error:'not-found' }, 404)
    }
    if (pathname === '/v1/returns') return json(data.returns)
    if (pathname === '/v1/refunds') return json(reconcile(data.refunds, data.credits, data.allocations))
    if (pathname === '/v1/shipments') return json(data.orders.flatMap(order => order.shipments))
    return json({ error:'not-found' }, 404)
  }
}
export default { fetch: application() }
