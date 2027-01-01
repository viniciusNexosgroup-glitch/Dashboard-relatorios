'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Users,
  FileText,
  Settings,
  TrendingUp,
  MessageSquare,
  Wallet,
  Send,
  Share2,
  ClipboardList,
  LayoutGrid,
  ListChecks,
  Briefcase,
  ChevronDown,
} from 'lucide-react'

const nav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/central', label: 'Central de Operações', icon: TrendingUp },
  { href: '/clientes', label: 'Clientes', icon: Users },
  { href: '/squads', label: 'Clientes squads', icon: LayoutGrid },
  { href: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { href: '/dashboards', label: 'Dashboards Clientes', icon: Share2 },
  { href: '/momento', label: 'Momento do Cliente', icon: ClipboardList },
  { href: '/saldos', label: 'Saldos', icon: Wallet },
  { href: '/grupos', label: 'Grupos WhatsApp', icon: MessageSquare },
  { href: '/historico', label: 'Histórico WhatsApp', icon: Send },
  { href: '/relatorios', label: 'Relatórios', icon: FileText },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="hidden lg:flex w-60 bg-ink-950 flex-col shrink-0">
      <div className="p-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-400 flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-ink-950" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-none">Tráfego Pro</p>
            <p className="text-brand-300 text-xs mt-1">Agência</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 pb-4 space-y-1 overflow-y-auto">
        <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-white">
          <Briefcase className="w-4 h-4 shrink-0" />
          <span>Operacional</span>
          <ChevronDown className="w-4 h-4 ml-auto text-brand-300" />
        </div>
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-400 text-ink-950'
                  : 'text-brand-200 hover:bg-ink-800 hover:text-white'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-ink-800">
        <div className="flex items-center gap-2 text-brand-200 text-xs">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>WhatsApp conectado</span>
          <span className="ml-auto w-2 h-2 rounded-full bg-green-400" />
        </div>
      </div>
    </aside>
  )
}
