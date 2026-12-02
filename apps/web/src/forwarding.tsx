import { useEffect, useState } from 'react'
import { Panel } from '../../../packages/ui/src/index.tsx'
import type { Translate } from '../../../packages/i18n/src/index.ts'
import type { InboxSnapshot, ReviewReason } from '../../../packages/email-parser/src/inbox.ts'

export function Forwarding({ t }: {t: Translate}) {
  const [snapshot,setSnapshot] = useState<InboxSnapshot>()
  const [status,setStatus] = useState<'unavailable'|'accepted'|'duplicate'|null>(null)
  const [busy,setBusy] = useState(false)
  const [sample,setSample] = useState('order')
  useEffect(()=>{
    const abort = new AbortController()
    fetch('/v1/forwarding',{signal:abort.signal}).then(response=>{
      if (!response.ok) throw new Error('Inbox unavailable')
      return response.json()
    }).then(setSnapshot).catch(()=>{if (!abort.signal.aborted) setStatus('unavailable')})
    return ()=>abort.abort()
  },[])
  const run = async (action: string, id?: string) => {
    setBusy(true)
    setStatus(null)
    try {
      const response = await fetch('/v1/forwarding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,sample})})
      if (!response.ok) throw new Error('Inbox unavailable')
      const updated: InboxSnapshot & {result?: 'accepted'|'duplicate'} = await response.json()
      setSnapshot(updated)
      setStatus(updated.result ?? null)
    } catch {setStatus('unavailable')}
    finally {setBusy(false)}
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
      <p role="status">{status === 'unavailable' ? t('Could not update the local inbox.','Der lokale Posteingang konnte nicht aktualisiert werden.') : status === 'duplicate' ? t('Duplicate ignored.','Duplikat ignoriert.') : status === 'accepted' ? t('Sample processed.','Beispiel verarbeitet.') : snapshot ? `${snapshot.accepted} ${t('matched emails','zugeordnete E-Mails')}` : t('Loading inbox…','Posteingang wird geladen…')}</p>
    </Panel>
    <Panel title={t('Email review','E-Mail-Prüfung')}>
      {snapshot && !snapshot.reviews.length && <p>{t('No emails need review.','Keine E-Mails müssen geprüft werden.')}</p>}
      {snapshot?.reviews.map(row=><div className="line" key={row.id}><div><strong>{t(...reasons[row.reason])}</strong><p>{row.id}</p>{row.candidate && <p>{t('Unverified suggestion','Unbestätigter Vorschlag')} · {row.candidate.orderReference}</p>}</div><button type="button" className="button secondary" disabled={busy} onClick={()=>void run('dismiss',row.id)}>{t('Dismiss','Verwerfen')}</button></div>)}
    </Panel>
  </div>
}
