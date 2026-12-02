import { useEffect, useState, type FormEvent } from 'react'
import { Panel } from '../../../packages/ui/src/index.tsx'
import type { Translate } from '../../../packages/i18n/src/index.ts'
import type { InboxSnapshot, ReviewReason } from '../../../packages/email-parser/src/inbox.ts'

type Result = 'accepted'|'duplicate'|'corrected'
type Status = Result|'unavailable'|'invalid'|'conflict'
export function Forwarding({ t }: {t: Translate}) {
  const [snapshot,setSnapshot] = useState<InboxSnapshot>()
  const [status,setStatus] = useState<Status|null>(null)
  const [busy,setBusy] = useState(false)
  const [sample,setSample] = useState('order')
  const [editing,setEditing] = useState<string>()
  useEffect(()=>{
    const abort = new AbortController()
    fetch('/v1/forwarding',{signal:abort.signal}).then(response=>{
      if (!response.ok) throw new Error('Inbox unavailable')
      return response.json()
    }).then(setSnapshot).catch(()=>{if (!abort.signal.aborted) setStatus('unavailable')})
    return ()=>abort.abort()
  },[])
  const run = async (action: string, id?: string, correction?: object) => {
    setBusy(true)
    setStatus(null)
    try {
      const response = await fetch('/v1/forwarding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,sample,correction})})
      if (action === 'correct' && (response.status === 400 || response.status === 409)) {
        setStatus(response.status === 400 ? 'invalid' : 'conflict')
        return
      }
      if (!response.ok) throw new Error('Inbox unavailable')
      const updated: InboxSnapshot & {result?: Result} = await response.json()
      setSnapshot(updated)
      setStatus(updated.result ?? null)
      if (action === 'correct' || action === 'dismiss') setEditing(undefined)
    } catch {setStatus('unavailable')}
    finally {setBusy(false)}
  }
  const messages: Record<Status,[string,string]> = {
    accepted:['Sample processed.','Beispiel verarbeitet.'],
    duplicate:['Duplicate ignored.','Duplikat ignoriert.'],
    corrected:['Purchase saved from your correction.','Deine korrigierte Bestellung wurde gespeichert.'],
    unavailable:['Could not update the local inbox.','Der lokale Posteingang konnte nicht aktualisiert werden.'],
    invalid:['Check the order reference, date and amount.','Prüfe Bestellnummer, Datum und Betrag.'],
    conflict:['That order already exists.','Diese Bestellung ist bereits vorhanden.'],
  }
  const correct = (event: FormEvent<HTMLFormElement>,id: string) => {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    void run('correct',id,{...fields,minor:Number(fields.minor)})
  }
  const reasons: Record<ReviewReason,[string,string]> = {
    'sender-unverified':['Sender could not be verified','Absender konnte nicht bestätigt werden'],
    'unsupported-content':['Unsupported message content','Nicht unterstützter Nachrichteninhalt'],
    'unknown-template':['Unknown email template','Unbekannte E-Mail-Vorlage'],
    'missing-evidence':['Required purchase fields are missing','Erforderliche Kaufdaten fehlen'],
    'unmatched-event':['Waiting for the matching order','Wartet auf eine passende Bestellung'],
    'conflicting-event':['Conflicts with an existing order or update','Widerspruch zu einer Bestellung oder Aktualisierung'],
  }
  const samples = [['order','Order confirmation','Bestellbestätigung'],['shipment','Shipping confirmation','Versandbestätigung'],['refund','Refund confirmation','Erstattungsbestätigung'],['unknown','Unknown template','Unbekannte Vorlage'],['unverified','Unverified sender','Unbestätigter Absender']]
  return <div className="dashboard-grid">
    <Panel title={t('Local forwarding','Lokale Weiterleitung')}>
      <p>{t('Use synthetic messages to test the inbox. This address cannot receive internet email.','Teste den Posteingang mit Beispieldaten. Diese Adresse empfängt keine Internet-E-Mails.')}</p>
      {snapshot?.address && <p className="forward-address">{snapshot.address}</p>}
      {snapshot && <div className="hero-actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>void run(snapshot.address?'revoke':'create')}>{snapshot.address ? t('Revoke address','Adresse widerrufen') : t('Create test address','Testadresse erstellen')}</button></div>}
      {snapshot?.address && <div className="form-grid"><label htmlFor="forwarding-sample">{t('Sample email','Beispiel-E-Mail')}</label><select id="forwarding-sample" value={sample} onChange={event=>setSample(event.target.value)}>{samples.map(([value,en,de])=><option key={value} value={value}>{t(en,de)}</option>)}</select><button type="button" className="button" disabled={busy} onClick={()=>void run('simulate')}>{t('Simulate forwarding','Weiterleitung simulieren')}</button></div>}
      <p role="status">{status && !editing ? t(...messages[status]) : snapshot ? `${snapshot.accepted} ${t('matched emails','zugeordnete E-Mails')}` : t('Loading inbox…','Posteingang wird geladen…')}</p>
    </Panel>
    <Panel title={t('Email review','E-Mail-Prüfung')}>
      {snapshot && !snapshot.reviews.length && <p>{t('No emails need review.','Keine E-Mails müssen geprüft werden.')}</p>}
      {snapshot?.reviews.map(row=><div key={row.id}>
        <div className="line"><div><strong>{t(...reasons[row.reason])}</strong><p>{row.id}</p>{row.candidate && <p>{t('Unverified suggestion','Unbestätigter Vorschlag')} · {row.candidate.orderReference}</p>}</div>
          <div className="controls">{row.correctable && editing!==row.id && <button type="button" className="button secondary" disabled={busy} onClick={()=>{setStatus(null);setEditing(row.id)}}>{t('Correct','Korrigieren')}</button>}
          <button type="button" className="button secondary" disabled={busy} onClick={()=>void run('dismiss',row.id)}>{t('Dismiss','Verwerfen')}</button></div>
        </div>
        {editing===row.id && <form className="form-grid forward-correction" onSubmit={event=>correct(event,row.id)}>
          <label>{t('Order reference','Bestellnummer')}<input name="orderReference" required pattern="[A-Z0-9\-]{3,48}" defaultValue={row.candidate?.orderReference}/></label>
          <label>{t('Product name','Produktname')}<input name="item" required maxLength={100}/></label>
          <label>{t('Order date','Bestelldatum')}<input name="date" type="date" required defaultValue={row.candidate?.date}/></label>
          <label>{t('Amount in cents or pence','Betrag in Cent oder Pence')}<input name="minor" type="number" min={0} max={999999999999} step={1} required defaultValue={row.candidate?.minor}/></label>
          <label>{t('Currency','Währung')}<select name="currency" defaultValue={row.candidate?.currency ?? 'EUR'}><option>EUR</option><option>USD</option><option>GBP</option></select></label>
          {status && <p role="status">{t(...messages[status])}</p>}
          <div className="controls"><button type="submit" className="button" disabled={busy}>{t('Save correction','Korrektur speichern')}</button><button type="button" className="button secondary" disabled={busy} onClick={()=>{setStatus(null);setEditing(undefined)}}>{t('Cancel','Abbrechen')}</button></div>
        </form>}
      </div>)}
    </Panel>
  </div>
}
