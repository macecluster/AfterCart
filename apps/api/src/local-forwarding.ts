import { forwardingSample, forwardingSamples, type ForwardingSample } from '../../../fixtures/forwarding.ts'
import type { localInbox } from '../../../packages/email-parser/src/inbox.ts'
import { json } from './index.ts'
import { localOrigin } from './local-auth.ts'

export function localForwarding(inbox: ReturnType<typeof localInbox>) {
  return async (request: Request, workspaceId: string) => {
    if (request.method === 'GET') return json(inbox.snapshot(workspaceId))
    if (request.method !== 'POST') return json({error:'method-not-allowed'},405)
    if (!localOrigin(request) || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      return json({error:'invalid-request'},403)
    }
    let input: unknown
    try { input = await request.json() } catch { return json({error:'invalid-input'},400) }
    if (!input || typeof input !== 'object') return json({error:'invalid-input'},400)
    const {action,sample,id,correction} = input as Record<string,unknown>
    if (action === 'create' || action === 'revoke') inbox.address(workspaceId,action)
    else if (action === 'dismiss' && typeof id === 'string') {
      if (!inbox.dismiss(workspaceId,id)) return json({error:'not-found'},404)
    } else if (action === 'correct' && typeof id === 'string') {
      const result = inbox.correct(workspaceId,id,correction)
      if (result === 'unavailable') return json({error:result},404)
      if (result !== 'corrected') return json({error:result},result === 'conflict' ? 409 : 400)
      return json({...inbox.snapshot(workspaceId),result})
    } else if (action === 'simulate' && forwardingSamples.includes(sample as ForwardingSample)) {
      const address = inbox.snapshot(workspaceId).address
      if (!address) return json({error:'forwarding-inactive'},409)
      const result = await inbox.receive(forwardingSample(sample as ForwardingSample,address))
      if (result === 'rate-limited') return json({error:result},429)
      if (result !== 'accepted' && result !== 'duplicate') return json({error:result},409)
      return json({...inbox.snapshot(workspaceId),result})
    } else return json({error:'invalid-input'},400)
    return json(inbox.snapshot(workspaceId))
  }
}
