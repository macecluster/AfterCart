import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { application, json } from './index.ts'
import { localAuth } from './local-auth.ts'
import { demo } from '../../../fixtures/demo.ts'

import { localInbox } from '../../../packages/email-parser/src/inbox.ts'
import { localForwarding } from './local-forwarding.ts'

import { localStorage } from './local-storage.ts'

const path = process.env.AFTERCART_LOCAL_DB
const storage = path ? localStorage(path) : undefined
const auth = localAuth(storage?.accounts)
const inbox = localInbox(undefined,Date.now,storage?.inbox)
const fetch = application(auth, { async read(workspaceId) { return inbox.dataset(workspaceId,demo('empty')) } }, localForwarding(inbox))
const port = Number(process.env.AFTERCART_API_PORT ?? 8787)
createServer(async (req, res) => {
  try {
    const buffers: Uint8Array[] = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 8192) { res.writeHead(413).end(); return }
      buffers.push(chunk)
    }
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(', ') : value)
    const request = new Request(new URL(req.url ?? '/', `http://127.0.0.1:${port}`), {
      method:req.method, headers, body:size ? Buffer.concat(buffers) : undefined,
    })
    let response: Response
    try { response = await fetch(request) } catch { response = json({error:'internal-error'}, 500) }
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()))
  } catch { if (!res.headersSent) res.writeHead(400); res.end() }
}).listen(port, '127.0.0.1', () => console.log(`AfterCart local API on http://127.0.0.1:${port}`))

if (process.stdin.isTTY) {
  console.log('Use mailbox <email> to read synthetic verification or reset messages in this terminal.')
  createInterface({input:process.stdin, output:process.stdout}).on('line', line => {
    if (line.startsWith('grant-admin ')) {
      console.log(auth.grantAdmin(line.slice(12).trim().toLowerCase()) ? 'Local admin role granted.' : 'Verified local account required.')
      return
    }
    if (!line.startsWith('mailbox ')) return
    const address = line.slice(8).trim().toLowerCase()
    for (const message of auth.mailbox.get(address) ?? []) console.log(message.purpose, message.code)
  })
}
