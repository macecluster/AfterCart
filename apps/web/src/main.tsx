import { Forwarding } from './forwarding.tsx'
import { StrictMode, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Bell, CalendarDays, ChartNoAxesCombined, CircleHelp, ClipboardList, CreditCard, Ellipsis, FileText, Headphones, House, Lamp, Link2, Menu, Moon, Package, RotateCcw, Settings, ShieldCheck, Shirt, ShoppingBag, Sun, Truck, Wallet, Watch } from 'lucide-react'
import { Brand, Panel } from '../../../packages/ui/src/index.tsx'
import { translator, type Language, type Translate } from '../../../packages/i18n/src/index.ts'
import { reconcile, shiftDate, totals, type Dataset, type Money, type Order, type Milestone } from '../../../packages/domain/src/index.ts'
import { type DemoState } from '../../../fixtures/demo.ts'
import '../../../packages/ui/src/style.css'

const pages = [
  ['overview','Overview','Übersicht',House], ['orders','Orders','Bestellungen',ShoppingBag], ['deliveries','Deliveries','Lieferungen',Truck],
  ['returns','Returns','Retouren',RotateCcw], ['refunds','Refunds','Erstattungen',Wallet], ['warranties','Warranties','Garantien',ShieldCheck],
  ['invoices','Invoices','Rechnungen',FileText], ['return-policies','Return policies','Rückgaberegeln',ClipboardList],
  ['analytics','Analytics','Auswertungen',ChartNoAxesCombined], ['connections','Connections','Verbindungen',Link2],
  ['notifications','Notifications','Mitteilungen',Bell], ['support','Support','Hilfe',CircleHelp], ['settings','Settings','Einstellungen',Settings],
] as const
const marketing = [
  ['features','Features','Funktionen'], ['how-it-works','How it works','So funktioniert’s'], ['supported-stores','Supported stores','Händler'],
  ['pricing','Pricing','Preise'], ['faq','FAQ','FAQ'], ['contact','Contact','Kontakt'], ['privacy','Privacy','Datenschutz'],
  ['terms','Terms','AGB'], ['impressum','Impressum','Impressum'],
] as const
const iconByCategory = {audio:Headphones, shoes:ShoppingBag, clothing:Shirt, home:Lamp, electronics:Watch}
const currency = (amount: Money, lang: Language) => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-IE', {style:'currency',currency:amount.currency}).format(amount.minor / 100)
const amounts = (values: Money[], lang: Language) => totals(values).map(value => currency(value, lang)).join(' · ') || currency({currency:'EUR',minor:0}, lang)
const dateLabel = (value: string, lang: Language) => new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {dateStyle:'medium',timeZone:'UTC'}).format(new Date(value))
const link = (screen: string, demo: boolean) => `/app/${screen}${demo ? '?demo=1' : ''}`
const finalEvent = (events: Milestone[]) => events.at(-1)?.status

function App() {
  const [lang, setLang] = useState<Language>(() => localStorage.getItem('ac-language') === 'de' ? 'de' : 'en')
  const [dark, setDark] = useState(() => localStorage.getItem('ac-theme') === 'dark')
  const t = translator(lang)
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('ac-theme', dark ? 'dark' : 'light') }, [dark])
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem('ac-language', lang) }, [lang])
  const controls = <div className="controls"><button className="icon-btn" onClick={() => setLang(lang === 'en' ? 'de' : 'en')} aria-label={t('Switch to German','Auf Englisch wechseln')}>{lang.toUpperCase()}</button><button className="icon-btn" onClick={() => setDark(!dark)} aria-label={dark ? t('Use light theme','Helles Design') : t('Use dark theme','Dunkles Design')}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button></div>
  const [area, screen = 'overview', id] = location.pathname.split('/').filter(Boolean)
  const demoMode = new URLSearchParams(location.search).get('demo') === '1'
  if (area === 'app') return <Workspace screen={screen} id={id} demoMode={demoMode} t={t} lang={lang} controls={controls}/>
  if (area === 'onboarding') return <Onboarding t={t} controls={controls} lang={lang} setLang={setLang} demoMode={demoMode}/>
  if (['sign-in','sign-up','verify','request-reset','reset'].includes(area)) return <AuthPage screen={area} t={t} controls={controls}/>
  return <PublicPage screen={area} t={t} controls={controls}/>
}

function Workspace({ screen, id, demoMode, t, lang, controls }: {screen:string; id?:string; demoMode:boolean; t:Translate; lang:Language; controls:ReactNode}) {
  const [state, setState] = useState<DemoState>(() => {
    const saved = localStorage.getItem('ac-data')
    return saved === 'sparse' || saved === 'empty' ? saved : 'full'
  })
  const [data, setData] = useState<Dataset>()
  const [error, setError] = useState<number>()
  const [range, setRange] = useState('30')
  const [reload, retry] = useState(0)
  const [more, setMore] = useState(false)
  const current = pages.find(page => page[0] === screen)
  const title = current ? t(current[1],current[2]) : t('Page unavailable','Seite nicht verfügbar')
  useEffect(() => {
    const abort = new AbortController()
    fetch(demoMode ? `/v1/demo?state=${state}` : '/v1/overview', {signal:abort.signal})
      .then(async response => {
        if (!response.ok) { setError(response.status); return }
        setData(await response.json())
      }).catch(() => { if (!abort.signal.aborted) setError(503) })
    return () => abort.abort()
  }, [demoMode,state,reload])
  const nav = (list: readonly (typeof pages)[number][]) => list.map(([key,en,de,Icon]) => <a key={key} href={link(key,demoMode)} aria-current={key === screen ? 'page' : undefined}><Icon size={18}/><span>{t(en,de)}</span></a>)
  const pick = (value: DemoState) => { if (value === state) return; setData(undefined); setError(undefined); setState(value); localStorage.setItem('ac-data',value) }
  const signOut = async () => {
    const response = await fetch('/v1/auth/sign-out', {method:'POST',headers:{'Content-Type':'application/json'}}).catch(() => null)
    if (response?.ok) location.assign('/')
    else setError(503)
  }
  return <div className="workspace">
    <a className="skip" href="#main">{t('Skip to content','Zum Inhalt')}</a>
    <aside className="sidebar"><Brand href={link('overview',demoMode)}/><nav aria-label={t('Workspace','Arbeitsbereich')}>{nav(pages)}</nav><div className="sidebar-foot"><span className="avatar">AC</span><div><strong>{demoMode ? t('Demo workspace','Demo-Bereich') : t('Local workspace','Lokaler Bereich')}</strong><small>{t('Personal workspace','Persönlicher Bereich')}</small></div></div></aside>
    <div className="workbody"><header className="topbar"><div className="mobile-brand"><Brand href={link('overview',demoMode)}/></div><div className="breadcrumb">{t('Workspace','Arbeitsbereich')} <span>/</span> <b>{title}</b></div><div className="top-actions">{demoMode && <span className="demo-badge">{t('Demo data','Demodaten')}</span>}{controls}</div></header>
    <main id="main" className="content">
      <div className="page-intro"><div>{id ? <a className="text-link back" href={link('orders',demoMode)}><ArrowLeft size={16}/> {t('Orders','Bestellungen')}</a> : <div className="eyebrow"><span/> {t('PURCHASE MANAGEMENT','EINKAUFSVERWALTUNG')}</div>}
      <h1>{screen === 'overview' ? t('Shopping overview','Einkaufsübersicht') : id ? t('Order details','Bestelldetails') : title}</h1>
      <p>{screen === 'overview' ? t('Keep track of purchases, returns, and refunds in one place.','Behalte Einkäufe, Retouren und Erstattungen an einem Ort im Blick.') : id || t('Your post-purchase records.','Deine Informationen nach dem Einkauf.')}</p></div>
      {(screen === 'overview' || screen === 'analytics') && <label className="filter"><CalendarDays size={16}/><select aria-label={t('Order date range','Bestellzeitraum')} value={range} onChange={event => setRange(event.target.value)}><option value="30">{t('Last 30 days','Letzte 30 Tage')}</option><option value="90">{t('Last 90 days','Letzte 90 Tage')}</option><option value="all">{t('All time','Gesamter Zeitraum')}</option></select></label>}</div>
      {demoMode && <div className="demo-toolbar"><span>{t('Explore with synthetic purchase records.','Entdecke AfterCart mit Beispieldaten.')}</span><select aria-label={t('Demo dataset','Demo-Datensatz')} value={state} onChange={event => pick(event.target.value as DemoState)}><option value="full">{t('Full demo','Vollständige Demo')}</option><option value="sparse">{t('Sparse demo','Wenige Daten')}</option><option value="empty">{t('Empty account','Leeres Konto')}</option></select></div>}
      {error ? <div className="empty" role="status">{error === 401 ? <a href="/sign-in">{t('Sign in to open your workspace','Melde dich für deinen Arbeitsbereich an')}</a> : <>{t('The local API is unavailable.','Die lokale API ist nicht verfügbar.')} <button onClick={() => {setError(undefined);retry(reload + 1)}}>{t('Retry','Erneut versuchen')}</button></>}</div> : data ? <Screens {...{screen,id,data,demoMode,t,lang,range,signOut}}/> : <p role="status">{t('Loading workspace…','Arbeitsbereich wird geladen…')}</p>}
    </main></div>
    <nav className="bottom" aria-label={t('Mobile workspace','Mobiler Arbeitsbereich')}>{nav([pages[0],pages[1],pages[3],pages[4]])}<button onClick={() => setMore(true)}><Ellipsis size={20}/>{t('More','Mehr')}</button></nav>
    {more && <Sheet onClose={() => setMore(false)} title={t('More','Mehr')}>{nav(pages.filter((_,index) => ![0,1,3,4].includes(index)))}</Sheet>}
  </div>
}
function Sheet({onClose,title,children}: {onClose:()=>void;title:string;children:ReactNode}) {
  return <dialog className="sheet" ref={element => { if (element && !element.open) element.showModal() }} onClose={onClose} aria-label={title}><div className="panel-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></div><nav>{children}</nav></dialog>
}

type ScreenProps = {screen:string;id?:string;data:Dataset;demoMode:boolean;t:Translate;lang:Language;range:string;signOut:()=>void}
function Screens(props: ScreenProps) {
  const {screen,id,data,demoMode,t,lang,range,signOut} = props
  const [search, setSearch] = useState('')
  const [refundFilter, setRefundFilter] = useState('all')
  const orderName = (orderId: string) => data.orders.find(order => order.id === orderId)?.items[0].name ?? orderId
  const view = (page: string, label: string) => <a className="text-link" href={link(page,demoMode)}>{label} <ArrowRight size={14}/></a>
  const orders = [...data.orders].sort((a,b) => b.date.localeCompare(a.date)).filter(order => range === 'all' || order.date >= shiftDate(data.today, 1 - Number(range)))
  const orderIds = new Set(orders.map(order => order.id))
  const ledgers = reconcile(data.refunds,data.credits,data.allocations)
  const filtered = ledgers.filter(refund => orderIds.has(refund.orderId))
  const upcoming = data.deadlines.filter(item => {
    const quantity = orders.find(order => order.id === item.orderId)?.items.find(row => row.id === item.itemId)?.quantity ?? 0
    const returning = data.returns.filter(row => row.itemId === item.itemId).reduce((sum,row) => sum + row.quantity,0)
    return item.due >= data.today && quantity > returning
  }).sort((a,b) => a.due.localeCompare(b.due))
  const openReturns = data.returns.filter(record => orderIds.has(record.orderId) && !filtered.some(refund => refund.returnId === record.id && refund.outstanding === 0))
  const deliveries = orders.flatMap(order => order.shipments.filter(shipment => finalEvent(shipment.events) !== 'delivered').map(shipment => ({order,shipment})))
  const activeOrders = new Set(deliveries.map(({order}) => order.id)).size
  const expiring = data.warranties.filter(item => orderIds.has(item.orderId) && item.expires >= data.today && item.expires <= shiftDate(data.today,30))
  const money = (key:'verified'|'issued'|'outstanding', list = filtered) => amounts(list.map(refund => ({...refund.amount,minor:refund[key]})),lang)
  const empty = (message: string) => <div className="empty"><Package size={23}/><p>{message}</p></div>
  const product = (order: Order) => <Product key={order.id} {...{order,t,lang,demoMode}}/>
  if (screen === 'overview') {
    const cards = [
      [ShoppingBag,'lavender',t('Total spending','Gesamtausgaben'),amounts(orders.map(order => order.amount),lang),`${orders.length} ${t('purchases','Einkäufe')}`],
      [RotateCcw,'purple',t('Outstanding refunds','Offene Erstattungen'),money('outstanding'),`${filtered.filter(row => row.outstanding > 0).length} ${t('open refunds','offene Erstattungen')}`],
      [ArrowDownLeft,'green',t('Verified refunds','Bestätigte Erstattungen'),money('verified'),t('Includes store credit','Inkl. Shop-Guthaben')],
      [CalendarDays,'peach',t('Return deadlines','Rückgabefristen'),upcoming.length.toString(),`${upcoming.filter(item => item.due <= shiftDate(data.today,3)).length} ${t('within 3 days','in 3 Tagen')}`],
    ] as const
    return <><div className="metrics">{cards.map(([Icon,tone,label,value,note]) => <section key={tone} className={`metric ${tone}`}><span className="metric-icon"><Icon size={20}/></span><h2>{label}</h2><strong>{value}</strong><small>{note}</small></section>)}</div>
    <div className="dashboard-grid">
      <Panel title={t('Spending trend','Ausgaben im Zeitverlauf')} action={view('analytics',t('Analytics','Auswertungen'))}><Trend orders={orders} {...{lang,t}}/></Panel>
      <Panel title={t('Refund status','Erstattungsstatus')} action={view('refunds',t('Ledger','Übersicht'))}><RefundChart ledger={filtered} {...{lang,t}}/></Panel>
      <Panel title={t('Recent purchases','Letzte Einkäufe')} action={view('orders',t('View orders','Bestellungen'))}>{orders.length ? orders.slice(0,4).map(product) : empty(t('No purchases in this period.','Keine Einkäufe in diesem Zeitraum.'))}</Panel>
      <Panel title={t('Needs your attention','Deine Aufmerksamkeit ist gefragt')}>
        {upcoming.slice(0,2).map(item => <a className="attention" key={item.itemId} href={link('orders/' + item.orderId,demoMode)}><span className="metric-icon"><CalendarDays size={18}/></span><span><b>{orderName(item.orderId)}</b><small>{t('Return by','Rückgabe bis')} {dateLabel(item.due,lang)}</small></span><ArrowUpRight size={16}/></a>)}
        {filtered.filter(item => item.outstanding > 0).slice(0,2).map(item => <a className="attention" key={item.id} href={link('refunds',demoMode)}><span className="metric-icon"><Wallet size={18}/></span><span><b>{orderName(item.orderId)}</b><small>{item.issued ? t('Issued refund has an unmatched balance','Ausgestellte Erstattung noch nicht vollständig zugeordnet') : t('Expected refund remains outstanding','Erwartete Erstattung steht aus')}</small></span><ArrowUpRight size={16}/></a>)}
        {expiring.map(item => <a className="attention" key={item.orderId} href={link('warranties',demoMode)}><span className="metric-icon"><ShieldCheck size={18}/></span><span><b>{orderName(item.orderId)}</b><small>{t('Warranty ends','Garantie endet')} {dateLabel(item.expires,lang)}</small></span><ArrowUpRight size={16}/></a>)}
        {!upcoming.length && !filtered.some(item => item.outstanding > 0) && !expiring.length && empty(t('Nothing needs attention for these orders.','Für diese Bestellungen gibt es keine offenen Hinweise.'))}
      </Panel>
      <Panel title={t('Incoming deliveries','Anstehende Lieferungen')} action={view('deliveries',t('Tracking','Sendungen'))}>{deliveries.length ? deliveries.map(({order,shipment}) => <a className="line" key={shipment.id} href={link('orders/' + order.id,demoMode)}><Truck size={18}/><b>{order.items[0].name}</b><small>{shipment.carrier}</small></a>) : empty(t('No incoming deliveries.','Keine anstehenden Lieferungen.'))}</Panel>
      <Panel title={t('Marketplace spending','Ausgaben nach Händler')}><Breakdown orders={orders} {...{lang,t}}/></Panel>
      <Panel title={t('Activity totals','Aktivitäten im Überblick')}><dl className="facts">{[[t('Active orders','Aktive Bestellungen'),activeOrders],[t('Incoming shipments','Anstehende Sendungen'),deliveries.length],[t('Active returns','Aktive Retouren'),openReturns.length],[t('Expected refunds','Erwartete Erstattungen'),amounts(filtered.map(row => row.amount),lang)],[t('Retailer-issued refunds','Vom Händler veranlasst'),money('issued')],[t('Expiring warranties','Auslaufende Garantien'),expiring.length]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></Panel>
    </div></>
  }
  if (screen === 'orders' && !id) {
    const results = [...data.orders].sort((a,b) => b.date.localeCompare(a.date)).filter(order => [order.id,order.retailer,...order.items.map(item => item.name)].some(value => value.toLowerCase().includes(search.trim().toLowerCase())))
    return <Panel title={t('All orders','Alle Bestellungen')} action={<input type="search" aria-label={t('Search orders','Bestellungen suchen')} placeholder={t('Search orders','Bestellungen suchen')} value={search} onChange={event => setSearch(event.target.value)}/>}>{results.length ? results.map(product) : empty(t('No orders found.','Keine Bestellungen gefunden.'))}</Panel>
  }
  if (screen === 'orders') {
    const order = data.orders.find(row => row.id === id)
    if (!order) return empty(t('Order unavailable.','Bestellung nicht verfügbar.'))
    return <div className="dashboard-grid"><Panel title={order.retailer}>{product(order)}<dl className="facts"><div><dt>{t('Order date','Bestelldatum')}</dt><dd>{dateLabel(order.date,lang)}</dd></div><div><dt>{t('Evidence','Quelle')}</dt><dd>{order.evidence.source}</dd></div></dl>{order.items.map(item => {const due = data.deadlines.find(row => row.itemId === item.id); return <div className="attention" key={item.id}><CalendarDays size={18}/><span><b>{item.quantity} × {item.name}</b><small>{due ? dateLabel(due.due,lang) + ' · ' + due.policyId : t('Return deadline unknown','Rückgabefrist unbekannt')}</small></span></div>})}</Panel><Panel title={t('Shipment history','Sendungsverlauf')}>{order.shipments.map(shipment => <Timeline key={shipment.id} title={shipment.carrier + ' · ' + shipment.id} events={shipment.events} {...{t,lang}}/>)}</Panel><Panel title={t('Item returns','Artikelretouren')}>{data.returns.filter(row => row.orderId === order.id).map(record => <Timeline key={record.id} title={record.id} events={record.events} {...{t,lang}}/>)}{view('returns',t('Open returns','Retouren öffnen'))}</Panel></div>
  }
  if (screen === 'returns' || screen === 'deliveries') {
    const returns = data.returns.map(record => ({id:record.id, events:record.events, orderId:record.orderId, extra:`${record.quantity} × ${orderName(record.orderId)}`}))
    const shipments = data.orders.flatMap(order => order.shipments.map(record => ({...record,orderId:order.id,extra:`${record.carrier} · ${orderName(order.id)}`})))
    const rows = screen === 'returns' ? returns : shipments
    return rows.length ? <div className="dashboard-grid">{rows.map(row => <Panel key={row.id} title={row.extra} action={view('orders/' + row.orderId,t('Order','Bestellung'))}><Timeline title={row.id} events={row.events} {...{t,lang}}/></Panel>)}</div> : empty(t('No records yet.','Noch keine Einträge.'))
  }
  if (screen === 'refunds') {
    const list = ledgers.filter(row => refundFilter === 'all' || (refundFilter === 'verified' ? row.verified > 0 : row.outstanding > 0))
    return <div className="dashboard-grid"><Panel title={t('Refund breakdown','Erstattungsübersicht')}><RefundChart ledger={list} {...{lang,t}}/></Panel><Panel title={t('Refund ledger','Erstattungsverlauf')} action={<select aria-label={t('Refund status filter','Erstattungsfilter')} value={refundFilter} onChange={event => setRefundFilter(event.target.value)}><option value="all">{t('All','Alle')}</option><option value="verified">{t('Verified','Bestätigt')}</option><option value="open">{t('Outstanding','Offen')}</option></select>}>{list.length ? list.map(row => <details className="ledger" key={row.id}><summary><strong>{orderName(row.orderId)}</strong><small>{row.id} · {row.method === 'card' ? t('Card','Karte') : row.method === 'store-credit' ? t('Store credit','Shop-Guthaben') : t('Method unknown','Zahlungsart unbekannt')}</small></summary><dl className="facts">{[[t('Expected','Erwartet'),row.amount.minor],[t('Issued','Veranlasst'),row.issued],[t('Verified','Bestätigt'),row.verified],[t('Outstanding','Offen'),row.outstanding]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{currency({...row.amount,minor:Number(value)},lang)}</dd></div>)}</dl><p>{t('Retailer evidence','Händlerbeleg')} · {row.evidence.source}</p>{data.allocations.filter(item => item.refundId === row.id).map(item => {const credit = data.credits.find(record => record.id === item.creditId);return credit && <p key={credit.id}>{credit.source} · {dateLabel(credit.date,lang)}</p>})}</details>) : empty(t('No refunds in this view.','Keine Erstattungen in dieser Ansicht.'))}</Panel></div>
  }
  if (screen === 'analytics') return <div className="dashboard-grid"><Panel title={t('Spending trend','Ausgaben im Zeitverlauf')}><Trend orders={orders} {...{t,lang}}/></Panel><Panel title={t('Marketplace spending','Ausgaben nach Händler')}><Breakdown orders={orders} {...{t,lang}}/></Panel></div>
  if (screen === 'warranties') return <Panel title={t('Warranty records','Garantien')}>{data.warranties.length ? data.warranties.map(row => <div className="line" key={row.orderId}><ShieldCheck size={18}/><b>{orderName(row.orderId)}</b><small>{dateLabel(row.expires,lang)} · {row.source}</small></div>) : empty(t('No warranty evidence on file.','Keine Garantienachweise vorhanden.'))}</Panel>
  if (screen === 'return-policies' && demoMode) return <Panel title={t('Synthetic policy evidence','Fiktive Rückgaberegeln')}><p>{t('These examples illustrate how AfterCart links deadlines to a policy version. Current retailer policy coverage is planned.','Diese Beispiele zeigen die Zuordnung von Fristen zu Regelversionen. Aktuelle Händlerrichtlinien sind geplant.')}</p>{data.deadlines.map(row => <div className="line" key={row.policyId}><CalendarDays size={18}/><b>{orderName(row.orderId)}</b><small>{dateLabel(row.due,lang)} · {row.policyId}</small></div>)}</Panel>
  if (screen === 'connections' && !demoMode) return <Forwarding t={t}/>
  if (screen === 'connections') return <Panel title={t('Email connections','E-Mail-Verbindungen')}>{['Microsoft Graph','Gmail',t('Email forwarding','E-Mail-Weiterleitung')].map(name => <div className="line" key={name}><Link2 size={18}/><b>{name}</b><small>{t('Planned','Geplant')}</small></div>)}</Panel>
  if (screen === 'settings') return <Panel title={t('Workspace settings','Arbeitsbereich-Einstellungen')}>{demoMode ? <a className="button" href="/onboarding?demo=1">{t('Restart demo onboarding','Demo-Einrichtung neu starten')}</a> : <button className="button" onClick={signOut}>{t('Sign out','Abmelden')}</button>}</Panel>
  return <Panel title={t('Feature availability','Verfügbarkeit')}>{empty(t('This feature is planned for a later phase.','Diese Funktion ist für eine spätere Phase vorgesehen.'))}</Panel>
}

function Product({order,t,lang,demoMode}: {order:Order;t:Translate;lang:Language;demoMode:boolean}) {
  const item = order.items[0]
  const Icon = iconByCategory[item.category as keyof typeof iconByCategory] ?? Package
  const delivered = order.shipments.length > 0 && order.shipments.every(row => finalEvent(row.events) === 'delivered')
  return <a className="product" href={link('orders/' + order.id,demoMode)}><span className="product-icon"><Icon size={23}/></span><span><b>{item.name}</b><small>{order.retailer} · {dateLabel(order.date,lang)}</small></span><span className="product-value"><b>{currency(order.amount,lang)}</b><small className={delivered ? 'good' : ''}>{delivered ? t('Delivered','Zugestellt') : t('In progress','In Bearbeitung')}</small></span></a>
}
function Timeline({title,events,t,lang}: {title:string;events:Milestone[];t:Translate;lang:Language}) {
  return <div className="timeline"><h3>{title}</h3><ol>{events.map((event,index) => <li key={index}><b>{({accepted:t('Accepted by carrier','An Paketdienst übergeben'),transit:t('In transit','Unterwegs'),delivered:t('Delivered','Zugestellt')})[event.status]}</b><small>{dateLabel(event.date,lang)} · {event.source}</small></li>)}</ol></div>
}
function Trend({orders,lang,t}: {orders:Order[];lang:Language;t:Translate}) {
  const currencies = totals(orders.map(order => order.amount))
  if (!currencies.length) return <p className="empty">{t('No spending in this period.','Keine Ausgaben in diesem Zeitraum.')}</p>
  return currencies.map(entry => {
    const days = new Map<string,number>()
    for (const order of [...orders].sort((a,b) => a.date.localeCompare(b.date))) {
      if (order.amount.currency === entry.currency) days.set(order.date,(days.get(order.date) ?? 0) + order.amount.minor)
    }
    const values = [...days.values()]
    const max = Math.max(...values,1)
    const dates = [...days.keys()]
    const start = Date.parse(dates[0])
    const duration = Date.parse(dates.at(-1)!) - start
    const points = values.map((value,index) => [duration ? 16 + (Date.parse(dates[index]) - start) * 468 / duration : 250, 139 - value / max * 106])
    const line = points.map(point => point.join(',')).join(' ')
    return <div className="trend" key={entry.currency}><div className="trend-total">{currency(entry,lang)} <small>{t('in this period','in diesem Zeitraum')}</small></div><svg viewBox="0 0 500 152" role="img" aria-label={values.map((value,index)=>dateLabel(dates[index],lang) + ' ' + currency({...entry,minor:value},lang)).join(', ')}><defs><linearGradient id={`fill-${entry.currency}`} x2="0" y2="1"><stop stopColor="#a473ee" stopOpacity=".33"/><stop offset="1" stopColor="#a473ee" stopOpacity=".03"/></linearGradient></defs>{[35,69,104,139].map(y => <line key={y} x1="0" x2="500" y1={y} y2={y} className="gridline"/>)}{points.length > 1 && <polygon points={`16,139 ${line} 484,139`} fill={`url(#fill-${entry.currency})`}/>}<polyline points={line} fill="none" className="trendline"/>{points.map(([x,y]) => <circle key={x} cx={x} cy={y} r="4" className="trend-dot"/>)}</svg><div className="trend-dates"><span>{dateLabel(dates[0],lang)}</span>{dates.length > 1 && <span>{dateLabel(dates.at(-1)!,lang)}</span>}</div></div>
  })
}
type Ledger = ReturnType<typeof reconcile>
function RefundChart({ledger,lang,t}: {ledger:Ledger;lang:Language;t:Translate}) {
  const all = totals(ledger.map(row => row.amount))
  if (!all.length) return <p className="empty">{t('No refunds in this period.','Keine Erstattungen in diesem Zeitraum.')}</p>
  return all.map(amount => {
    const group = ledger.filter(row => row.amount.currency === amount.currency)
    const verified = group.reduce((sum,row) => sum + row.verified,0)
    const issuedOpen = group.reduce((sum,row) => sum + Math.max(0,Math.min(row.outstanding,row.issued - row.verified)),0)
    const segments = [[t('Verified received','Bestätigt erhalten'),verified,'received'],[t('Issued, unverified','Veranlasst, unbestätigt'),issuedOpen,'issued'],[t('Other outstanding','Sonstige offene Beträge'),amount.minor - verified - issuedOpen,'pending']] as const
    let offset = 0
    return <div className="refund-chart" key={amount.currency}><div className="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" className="donut-base"/>{segments.map(([label,value,tone]) => {const portion = amount.minor ? value / amount.minor * 100 : 0; const start = offset; offset += portion;return portion > 0 && <circle key={label} cx="60" cy="60" r="48" pathLength="100" className={tone} strokeDasharray={`${portion} ${100 - portion}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>})}</svg><div><strong>{currency(amount,lang)}</strong><small>{t('Expected','Erwartet')}</small></div></div><dl className="legend">{segments.map(([label,value,tone]) => <div key={tone}><dt><i className={tone}/>{label}</dt><dd>{currency({...amount,minor:value},lang)}</dd></div>)}</dl></div>
  })
}
function Breakdown({orders,lang,t}: {orders:Order[];lang:Language;t:Translate}) {
  const stores = [...new Set(orders.map(order => order.retailer))]
  return stores.length ? <dl className="facts">{stores.map(store => <div key={store}><dt>{store}</dt><dd>{amounts(orders.filter(order => order.retailer === store).map(order => order.amount),lang)}</dd></div>)}</dl> : <p className="empty">{t('No marketplace spending yet.','Noch keine Ausgaben bei Händlern.')}</p>
}

function PublicPage({screen,t,controls}: {screen?:string;t:Translate;controls:ReactNode}) {
  const [menu,setMenu] = useState(false)
  const page = marketing.find(item => item[0] === screen)
  const descriptions: Record<string,[string,string]> = {
    features: ['Organize orders, follow shipments and see which refunds are still outstanding. The demo also includes item-level return deadlines and warranty records.','Organisiere Bestellungen, verfolge Sendungen und sieh offene Erstattungen. Die Demo enthält Rückgabefristen pro Artikel und Garantienachweise.'],
    'how-it-works': ['Try the synthetic workspace to see how AfterCart groups purchase records. Read-only email connections and forwarding are planned. Confirmed dates and payment evidence are shown with their sources.','Teste den Demo-Bereich. Schreibgeschützte E-Mail-Verbindungen und Weiterleitung sind geplant. Bestätigte Termine und Zahlungsnachweise werden mit Quellen angezeigt.'],
    'supported-stores': ['The demo includes synthetic records for Amazon, Zalando, OTTO, IKEA, Etsy and MediaMarkt. Automatic imports from these stores are planned.','Die Demo enthält Beispieldaten für Amazon, Zalando, OTTO, IKEA, Etsy und MediaMarkt. Automatische Importe sind geplant.'],
    contact: ['Contact channels will be listed here before public launch.','Die Kontaktmöglichkeiten werden vor dem öffentlichen Start hier veröffentlicht.'],
    privacy: ['The demo uses synthetic purchases. Language, theme and demo preferences stay in your browser. Local sign-in data stays in the development process or the optional local SQLite file. The production privacy notice awaits legal review.','Die Demo nutzt Beispieldaten. Sprache, Design und Demo-Einstellungen bleiben im Browser. Lokale Anmeldedaten bleiben im Entwicklungsprozess oder in der optionalen lokalen SQLite-Datei. Die Datenschutzerklärung für den öffentlichen Betrieb wird rechtlich geprüft.'],
    terms: ['Public service terms are pending legal review. The local demo uses synthetic records and has no billing.','Die öffentlichen Nutzungsbedingungen stehen zur rechtlichen Prüfung aus. Die lokale Demo nutzt Beispieldaten und enthält keine Abrechnung.'],
    impressum: ['The operator details and legally required disclosures are pending owner and legal review before public launch.','Betreiberangaben und gesetzliche Pflichtangaben werden vor dem öffentlichen Start geprüft.'],
  }
  return <div className="public"><header className="public-header"><Brand/><nav className={menu ? 'public-nav open' : 'public-nav'} aria-label={t('Product','Produkt')}>{marketing.slice(0,5).map(([key,en,de]) => <a key={key} href={'/' + key}>{t(en,de)}</a>)}</nav><div className="top-actions">{controls}<a className="button secondary public-sign" href="/sign-in">{t('Sign in','Anmelden')}</a><button className="icon-btn menu-toggle" onClick={()=>setMenu(!menu)} aria-label={t('Toggle navigation','Navigation umschalten')} aria-expanded={menu}><Menu size={19}/></button></div></header>
  <main className="public-main">{!screen ? <><section className="hero"><div><h1>{t('Everything after you buy.','Alles nach dem Einkauf.')} <em>{t('In one place.','An einem Ort.')}</em></h1><p>{t('Track deliveries, catch return deadlines and see which refunds have actually arrived.','Verfolge Lieferungen, behalte Rückgabefristen im Blick und sieh, welche Erstattungen angekommen sind.')}</p><div className="hero-actions"><a className="button" href="/onboarding?demo=1">{t('Try the demo','Demo testen')} <ArrowRight size={17}/></a><a className="button secondary" href="/sign-up">{t('Create local account','Lokales Konto erstellen')}</a></div></div><div className="preview"><div className="preview-toolbar"><Brand/><span className="demo-badge">{t('Demo data','Demodaten')}</span></div><h2>{t('Shopping overview','Einkaufsübersicht')}</h2><div className="preview-grid"><div className="metric lavender"><ShoppingBag size={21}/><small>{t('Total spending','Gesamtausgaben')}</small><strong>€617.46</strong></div><div className="metric green"><Wallet size={21}/><small>{t('Verified refunds','Bestätigte Erstattungen')}</small><strong>€52.50</strong></div></div><div className="preview-item"><span className="product-icon"><Headphones size={24}/></span><div><b>Sony WH-1000XM5</b><small>Amazon</small></div><span className="demo-badge">{t('Return in 3 days','Rückgabe in 3 Tagen')}</span></div><a className="text-link" href="/app/overview?demo=1">{t('Open dashboard','Übersicht öffnen')} <ArrowRight size={15}/></a></div></section><div className="public-sections">{[
    [MailIcon,t('Connect shopping email','Einkaufs-E-Mails verbinden'), t('Planned read-only connections and forwarding put purchase updates in one workspace.','Geplante schreibgeschützte Verbindungen und Weiterleitung bündeln Einkaufsinformationen.')],
    [CalendarDays,t('Know when to return','Rückgabefristen kennen'),t('Check item-level deadlines when the purchase and return policy support them.','Sieh Fristen pro Artikel, wenn Kaufdaten und Rückgaberegeln vorliegen.')],
    [CreditCard,t('Follow your refund','Erstattungen verfolgen'),t('See retailer-issued refunds and separately track the amounts supported by payment evidence.','Sieh veranlasste Erstattungen und separat die durch Zahlungsnachweise bestätigten Beträge.')],
  ].map(([Icon,title,description]) => { const FeatureIcon = Icon as typeof MailIcon; return <section className="panel" key={String(title)}><FeatureIcon size={24}/><h2>{String(title)}</h2><p>{String(description)}</p></section> })}</div><section className="panel stores"><h2>{t('Stores in the demo','Händler in der Demo')}</h2><p>Amazon · Zalando · OTTO · IKEA · Etsy · MediaMarkt</p><a className="text-link" href="/supported-stores">{t('See integration status','Integrationsstatus ansehen')} <ArrowRight size={15}/></a></section></> :
  <section className="panel public-copy"><h1>{page ? t(page[1],page[2]) : t('Page unavailable','Seite nicht verfügbar')}</h1>
    {descriptions[screen] && <p>{t(...descriptions[screen])}</p>}
    {screen === 'pricing' && <><p>{t('Proposed monthly plans. Billing is unavailable.','Vorgeschlagene Monatstarife. Die Abrechnung ist nicht verfügbar.')}</p><dl className="facts">{[['Free','€0'],['Plus','€3.99'],['Premium','€6.99'],['Family','€9.99']].map(([name,price]) => <div key={name}><dt>{name}</dt><dd>{price}</dd></div>)}</dl></>}
    {screen === 'faq' && <><details><summary>{t('Can I connect my email now?','Kann ich meine E-Mails jetzt verbinden?')}</summary><p>{t('Email connections are planned. The demo uses synthetic records.','E-Mail-Verbindungen sind geplant. Die Demo nutzt Beispieldaten.')}</p></details><details><summary>{t('What counts as a verified refund?','Wann gilt eine Erstattung als bestätigt?')}</summary><p>{t('The ledger requires matched payment or store-credit evidence.','Der Verlauf benötigt einen zugeordneten Zahlungs- oder Guthabennachweis.')}</p></details></>}
    <a className="text-link" href="/">{t('Back to home','Zur Startseite')} <ArrowRight size={15}/></a>
  </section>}</main>
  <footer className="public-footer"><Brand/><nav aria-label={t('Information','Informationen')}>{marketing.slice(5).map(([key,en,de])=><a key={key} href={'/' + key}>{t(en,de)}</a>)}<a href="/sign-in">{t('Sign in','Anmelden')}</a></nav></footer></div>
}
const MailIcon = Link2

function AuthPage({screen,t,controls}: {screen:string;t:Translate;controls:ReactNode}) {
  const [status,setStatus] = useState('')
  const [busy,setBusy] = useState(false)
  const titles: Record<string,[string,string]> = {'sign-in':['Sign in','Anmelden'],'sign-up':['Create an account','Konto erstellen'],verify:['Verify email','E-Mail bestätigen'],'request-reset':['Request reset code','Code zum Zurücksetzen anfordern'],reset:['Set a new password','Neues Passwort festlegen']}
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const result = await fetch('/v1/auth/' + screen,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)})
      if (!result.ok) {setStatus(t('The request could not be completed. Check your details and try again.','Die Anfrage konnte nicht abgeschlossen werden. Prüfe deine Angaben.'));return}
      if (screen === 'sign-in') location.assign(localStorage.getItem('ac-onboarded') ? '/app/overview' : '/onboarding')
      else setStatus(screen === 'verify' || screen === 'reset' ? t('Done. You can sign in.','Fertig. Du kannst dich anmelden.') : t('Check the local development mailbox for your code.','Deinen Code findest du im lokalen Entwicklungs-Postfach.'))
    } catch {setStatus(t('The local API is unavailable.','Die lokale API ist nicht verfügbar.'))}
    finally {setBusy(false)}
  }
  return <div className="public"><header className="public-header"><Brand/>{controls}</header><main className="public-main narrow panel"><h1>{t(...titles[screen])}</h1><p>{t('Local development account. Use a synthetic email address.','Lokales Entwicklungskonto. Nutze eine fiktive E-Mail-Adresse.')}</p><form onSubmit={submit}>
    {screen !== 'verify' && screen !== 'reset' && <label>{t('Email','E-Mail')}<input type="email" name="email" autoComplete="email" required maxLength={254}/></label>}
    {(screen === 'verify' || screen === 'reset') && <label>{t('Code','Code')}<input name="code" autoComplete="one-time-code" required maxLength={128}/></label>}
    {['sign-in','sign-up','reset'].includes(screen) && <label>{t('Password','Passwort')}<input name="password" type="password" autoComplete={screen === 'sign-in' ? 'current-password' : 'new-password'} minLength={12} maxLength={128} required/></label>}
    <button className="button" disabled={busy}>{t(...titles[screen])}</button></form><p role="status">{status}</p><nav className="auth-links" aria-label={t('Account actions','Kontoaktionen')}>{Object.entries(titles).filter(([key])=>key!==screen).map(([key,title])=><a href={'/'+key} key={key}>{t(...title)}</a>)}</nav></main></div>
}

function Onboarding({t,controls,lang,setLang,demoMode}: {t:Translate;controls:ReactNode;lang:Language;setLang:(lang:Language)=>void;demoMode:boolean}) {
  const [step,setStep] = useState(0)
  const [period,setPeriod] = useState('30')
  const [start,setStart] = useState('')
  const [end,setEnd] = useState('')
  const [result,setResult] = useState<Dataset>()
  const [error,setError] = useState(false)
  const steps = [t('Welcome to AfterCart','Willkommen bei AfterCart'),t('Language and country','Sprache und Land'),t('Privacy and permissions','Datenschutz und Berechtigungen'),t('Connect your email','E-Mail verbinden'),t('Import history','Importzeitraum'),t('Import progress','Importfortschritt'),t('Review discovered orders','Gefundene Bestellungen prüfen')]
  useEffect(() => {
    if(step !== 5) return
    const abort = new AbortController()
    fetch(demoMode ? '/v1/demo?state=full' : '/v1/overview',{signal:abort.signal}).then(response => {
      if (!response.ok) throw new Error('Import unavailable')
      return response.json()
    }).then(setResult).catch(()=> {if (!abort.signal.aborted) setError(true)})
    return ()=>abort.abort()
  },[step,demoMode])
  const today = result?.today ?? ''
  const from = period === 'custom' ? start : today && shiftDate(today,1-Number(period))
  const found = result?.orders.filter(order => order.date >= from && (period !== 'custom' || order.date <= end)) ?? []
  return <div className="public"><header className="public-header"><Brand/>{controls}</header><main className="public-main narrow panel onboarding"><progress value={step + 1} max={steps.length} aria-label={t('Setup progress','Einrichtungsfortschritt')}/><h1>{steps[step]}</h1>
    {step === 0 && <p>{demoMode ? t('Explore AfterCart with synthetic records.','Entdecke AfterCart mit Beispieldaten.') : t('Set up your local workspace.','Richte deinen lokalen Bereich ein.')}</p>}
    {step === 1 && <div className="form-grid"><label>{t('Language','Sprache')}<select value={lang} onChange={event=>setLang(event.target.value as Language)}><option value="en">English</option><option value="de">Deutsch</option></select></label><label>{t('Country','Land')}<select defaultValue="DE"><option value="DE">{t('Germany','Deutschland')}</option></select></label></div>}
    {step === 2 && <p>{t('Future connections will request read-only email permissions. Local onboarding sends no data to an email provider.','Künftige Verbindungen fordern nur lesenden E-Mail-Zugriff an. Die lokale Einrichtung übermittelt keine Daten an E-Mail-Anbieter.')}</p>}
    {step === 3 && <ul><li>Gmail · {t('Planned','Geplant')}</li><li>Microsoft Graph · {t('Planned','Geplant')}</li><li>{demoMode ? t('Email forwarding · Planned','E-Mail-Weiterleitung · Geplant') : t('Local forwarding simulation is available under Connections.','Die lokale Weiterleitungssimulation findest du unter Verbindungen.')}</li></ul>}
    {step === 4 && <div className="form-grid"><label>{t('Period','Zeitraum')}<select value={period} onChange={event=>setPeriod(event.target.value)}>{[['30','Last 30 days','Letzte 30 Tage'],['90','Last 90 days','Letzte 90 Tage'],['183','Last 6 months','Letzte 6 Monate'],['365','Last 12 months','Letzte 12 Monate'],['custom','Custom','Benutzerdefiniert']].map(([value,en,de])=><option key={value} value={value}>{t(en,de)}</option>)}</select></label>{period==='custom' && <><label>{t('Start','Start')}<input type="date" value={start} onChange={event=>setStart(event.target.value)}/></label><label>{t('End','Ende')}<input type="date" value={end} onChange={event=>setEnd(event.target.value)}/></label></>}</div>}
    {step === 5 && <p role="status">{error ? t('Import unavailable. Check the API or sign in.','Import nicht verfügbar. Prüfe die API oder melde dich an.') : result ? t('Local import preview is ready.','Lokale Importvorschau ist bereit.') : t('Loading import preview…','Importvorschau wird geladen…')}</p>}
    {step === 6 && <><p>{found.length} {t('orders found in your import preview','Bestellungen in deiner Importvorschau')}</p><ul>{found.map(order=><li key={order.id}>{order.items[0].name} · {order.retailer}</li>)}</ul></>}
    <div className="hero-actions">{step>0 && <button className="button secondary" onClick={()=>{setStep(step-1);setError(false);setResult(undefined)}}>{t('Back','Zurück')}</button>}{step<6 ? <button className="button" disabled={(step===4 && period==='custom' && (!start || !end || start>end)) || (step===5 && !result)} onClick={()=>setStep(step+1)}>{t('Continue','Weiter')}</button> : <a className="button" href={link('overview',demoMode)} onClick={()=>{if(!demoMode)localStorage.setItem('ac-onboarded','1')}}>{t('Open dashboard','Übersicht öffnen')}</a>}</div>
  </main></div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
