import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Brand, Panel } from '../../../packages/ui/src/index.tsx'
import '../../../packages/ui/src/style.css'

const modules = ['Platform overview','Users','Workspaces','Subscriptions','Provider health','Synchronization','Retailer parsers','Parser failures','Extraction confidence','Return policies','Policy approvals','Carrier integrations','Refund diagnostics','Background jobs','Queues and retries','API usage','AI usage and costs','Feature flags','Audit logs','Security events','System settings']
function Admin() {
  const [access,setAccess] = useState('loading')
  const current = modules[Number(new URLSearchParams(location.search).get('section'))] ?? modules[0]
  useEffect(() => {
    fetch('/v1/admin').then(response => setAccess(response.ok ? 'allowed' : 'denied')).catch(()=>setAccess('unavailable'))
  },[])
  return <div className="public"><header className="public-header"><Brand href="/"/><span className="demo-badge">Administration</span></header><main className="public-main"><h1>AfterCart administration</h1>{access === 'allowed' ? <div className="dashboard-grid"><Panel title="Management"><nav className="admin-links" aria-label="Administration">{modules.map((name,index)=><a key={name} href={'?section='+index} aria-current={current===name?'page':undefined}>{name}</a>)}</nav></Panel><Panel title={current}><p>{current===modules[0]?'No provider connections configured.':'This module is planned.'}</p></Panel></div> : <Panel title="Restricted access"><p role="status">{access === 'loading' ? 'Checking authorization…' : access === 'unavailable' ? 'The local API is unavailable.' : 'An authorized administrator session is required.'}</p></Panel>}</main></div>
}
createRoot(document.getElementById('root')!).render(<Admin/>)
