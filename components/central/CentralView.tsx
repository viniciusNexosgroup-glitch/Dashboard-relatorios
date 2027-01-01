'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, MessageSquareWarning, Video, TrendingUp, CalendarX, Wallet, RefreshCw, Search, Maximize2, Minimize2 } from 'lucide-react'
import type { CentralData, CentralItem } from '@/lib/central'

export function CentralView({ data }: { data: CentralData }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [squadFilter, setSquadFilter] = useState('all')
  const [telao, setTelao] = useState(false)

  const filt = useMemo(() => {
    const q = search.trim().toLowerCase()
    const f = (items: CentralItem[]) =>
      items.filter((i) => {
        if (squadFilter !== 'all' && i.squadId !== squadFilter) return false
        if (q && !i.name.toLowerCase().includes(q)) return false
        return true
      })
    return {
      gruposSemResposta: f(data.cards.gruposSemResposta),
      videos: f(data.cards.videos),
      cplElevado: f(data.cards.cplElevado),
      semReuniao: f(data.cards.semReuniao),
      saldo: f(data.cards.saldo),
    }
  }, [data, search, squadFilter])

  function toggleTelao() {
    const el = document.documentElement
    if (!telao) { el.requestFullscreen?.().catch(() => {}); setTelao(true) }
    else { document.exitFullscreen?.().catch(() => {}); setTelao(false) }
  }

  const c = data.counters
  const lastUpdate = new Date(data.now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className={telao ? 'p-8 bg-slate-950 min-h-screen text-white' : 'p-6'}>
      <div className="flex items-center justify-between mb-1">
        <h1 className={`font-bold ${telao ? 'text-4xl' : 'text-2xl text-slate-900'}`}>Central de Operações</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => router.refresh()} className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium ${telao ? 'bg-slate-800 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
          <button onClick={toggleTelao} className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium ${telao ? 'bg-indigo-600 text-white' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}>
            {telao ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />} {telao ? 'Sair do telão' : 'Modo telão'}
          </button>
        </div>
      </div>
      <p className={`text-sm mb-5 ${telao ? 'text-slate-400' : 'text-slate-500'}`}>Tudo o que precisa de ação agora. Atualizado às {lastUpdate}.</p>

      {/* Contadores */}
      <div className={`grid gap-3 mb-6 ${telao ? 'grid-cols-4' : 'grid-cols-2 md:grid-cols-4'}`}>
        <Counter big={telao} value={c.pendencias} label="Pendências abertas" tone="slate" />
        <Counter big={telao} value={c.criticas} label="Críticas" tone="red" />
        <Counter big={telao} value={c.atraso} label="Em atraso" tone="amber" />
        <Counter big={telao} value={c.resolvidasHoje} label="Resolvidas hoje" tone="green" />
      </div>

      {!telao && (
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente" className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <select value={squadFilter} onChange={(e) => setSquadFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
            <option value="all">Todas as squads</option>
            {data.squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}

      <div className={`grid gap-4 ${telao ? 'grid-cols-3' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
        <Card icon={MessageSquareWarning} title="Grupos sem resposta" items={filt.gruposSemResposta} telao={telao} tone="amber" empty="Nenhum cliente esperando resposta." />
        <Card icon={Video} title="Vídeos e criativos para subir" items={filt.videos} telao={telao} tone="blue" empty="Nada pendente de publicação." />
        <Card icon={TrendingUp} title="CPL elevado" items={filt.cplElevado} telao={telao} tone="red" empty="Todos dentro da meta de CPL." />
        <Card icon={CalendarX} title="Sem reunião recente" items={filt.semReuniao} telao={telao} tone="purple" empty="Reuniões em dia." />
        <Card icon={Wallet} title="Saldo ou pagamento" items={filt.saldo} telao={telao} tone="orange" empty="Sem alertas de saldo." />
      </div>
    </div>
  )
}

const toneMap: Record<string, string> = {
  slate: 'text-slate-700', red: 'text-red-600', amber: 'text-amber-600', green: 'text-green-600',
  blue: 'text-blue-600', purple: 'text-purple-600', orange: 'text-orange-600',
}

function Counter({ value, label, tone, big }: { value: number; label: string; tone: string; big: boolean }) {
  return (
    <div className={`rounded-xl border ${big ? 'bg-slate-900 border-slate-800 p-6' : 'bg-white border-slate-200 p-4'}`}>
      <p className={`font-bold ${big ? 'text-5xl' : 'text-3xl'} ${big ? toneMap[tone].replace('600', '400').replace('700', '300') : toneMap[tone]}`}>{value}</p>
      <p className={`${big ? 'text-slate-400 text-base mt-1' : 'text-slate-500 text-xs mt-0.5'}`}>{label}</p>
    </div>
  )
}

function Card({ icon: Icon, title, items, telao, tone, empty }: { icon: any; title: string; items: CentralItem[]; telao: boolean; tone: string; empty: string }) {
  return (
    <div className={`rounded-xl border ${telao ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
      <div className={`flex items-center gap-2 px-4 py-3 border-b ${telao ? 'border-slate-800' : 'border-slate-100'}`}>
        <Icon className={`w-4 h-4 ${toneMap[tone]}`} />
        <h3 className={`font-semibold text-sm ${telao ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
        <span className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded-full ${items.length ? 'bg-red-100 text-red-700' : (telao ? 'bg-slate-800 text-slate-500' : 'bg-slate-100 text-slate-400')}`}>{items.length}</span>
      </div>
      <div className="p-2 max-h-80 overflow-y-auto">
        {items.length === 0 ? (
          <p className={`text-sm px-2 py-3 ${telao ? 'text-slate-500' : 'text-slate-400'}`}>{empty}</p>
        ) : (
          items.map((it, i) => (
            <div key={it.clientId + i} className={`flex items-center justify-between gap-2 px-2 py-2 rounded-lg ${telao ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
              <span className={`text-sm truncate ${telao ? 'text-slate-200' : 'text-slate-700'}`}>{it.name}</span>
              {it.detail && <span className={`text-xs shrink-0 ${telao ? 'text-slate-400' : 'text-slate-400'}`}>{it.detail}</span>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
