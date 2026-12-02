import { ShoppingBag } from 'lucide-react'
import type { PropsWithChildren } from 'react'

export function Brand({ href = '/' }: {href?: string}) {
  return <a className="brand" href={href}><span><ShoppingBag size={21}/></span>AfterCart</a>
}
export function Panel({ title, action, children }: PropsWithChildren<{title: string; action?: React.ReactNode}>) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>
}
