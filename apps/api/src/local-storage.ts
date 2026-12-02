import { DatabaseSync } from 'node:sqlite'
import { closeSync, constants, fstatSync, openSync } from 'node:fs'
import type { InboxState, InboxStorage } from '../../../packages/email-parser/src/inbox.ts'
import type { Identity } from './index.ts'

export type LocalAccount = { identity: Identity; salt: string; hash: Buffer }
export interface LocalAccountStorage {
  load(): Iterable<readonly [string,LocalAccount]>
  save(email: string, account: LocalAccount): void
}

export function localStorage(path: string) {
  const descriptor = openSync(path,constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK,0o600)
  try {
    const file = fstatSync(descriptor)
    if (!file.isFile() || (file.mode & 0o077)) throw new Error('Local database must be a private regular file')
  } finally { closeSync(descriptor) }
  const db = new DatabaseSync(path)
  try {
    db.exec(`PRAGMA locking_mode = EXCLUSIVE;
    BEGIN EXCLUSIVE;

    CREATE TABLE IF NOT EXISTS local_accounts (
      email TEXT PRIMARY KEY, identity_json TEXT NOT NULL, salt TEXT NOT NULL, password_hash BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS local_inboxes (
      workspace_id TEXT PRIMARY KEY, state_json TEXT NOT NULL CHECK(json_valid(state_json))
    ) STRICT;
    COMMIT;
    `)
  } catch (error) { db.close(); throw error }
  const accountWrite = db.prepare(`INSERT INTO local_accounts VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET identity_json=excluded.identity_json,salt=excluded.salt,password_hash=excluded.password_hash`)
  const inboxWrite = db.prepare(`INSERT INTO local_inboxes VALUES (?, ?)
    ON CONFLICT(workspace_id) DO UPDATE SET state_json=excluded.state_json`)
  const accounts: LocalAccountStorage = {
    load:()=>db.prepare('SELECT * FROM local_accounts').all().map(row=>[
      String(row.email),{identity:JSON.parse(String(row.identity_json)),salt:String(row.salt),hash:Buffer.from(row.password_hash as Uint8Array)},
    ]),
    save:(email,account)=>{accountWrite.run(email,JSON.stringify(account.identity),account.salt,account.hash)},
  }
  const inbox: InboxStorage = {
    load:()=>db.prepare('SELECT * FROM local_inboxes').all().map(row=>[String(row.workspace_id),JSON.parse(String(row.state_json)) as InboxState]),
    save:(workspaceId,state)=>{inboxWrite.run(workspaceId,JSON.stringify(state))},
  }
  return {accounts,inbox,close:()=>db.close()}
}
