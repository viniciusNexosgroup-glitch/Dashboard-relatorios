'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MessageSquare, Video, Target, Calendar, Wallet, RefreshCw, Search, Maximize2, Minimize2, CheckCircle2, ChevronRight } from 'lucide-react'
import type { CentralData, CentralItem } from '@/lib/central'

export function CentralView({ data }: { data: CentralData }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [squadFilter, setSquadFilter] = useState('all')
  const [catFilter, setCatFilter] = useState('all')
  const [telao, setTelao] = useState(false)

  const categories = useMemo(() => {
    const set = new Set<string>()
    Object.values(data.cards).forEach((list) => list.forEach((i) => i.category && set.add(i.category)))
    return [...set].sort()
  }, [data])

  const filt = useMemo(() => {
    const q = search.trim().toLowerCase()
    const f = (items: CentralItem[]) =>
      items.filter((i) => {
        if (squadFilter !== 'all' && i.squadId !== squadFilter) return false
        if (catFilter !== 'all' && i.category !== catFilter) return false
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
  }, [data, search, squadFilter, catFilter])

  function toggleTelao() {
    const el = document.documentElement
    if (!telao) { el.requestFullscreen?.().catch(() => {}); setTelao(true) }
    else { document.exitFullscreen?.().catch(() => {}); setTelao(false) }
  }

  const c = data.counters
  const lastUpdate = new Date(data.now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  if (telao) {
    return (
      <div className="p-8 bg-ink-950 min-h-screen text-white">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-4xl font-bold">Central de Operações</h1>
          <button onClick={toggleTelao} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink-800 text-white text-sm"><Minimize2 className="w-4 h-4" /> Sair do telão</button>
        </div>
        <div className="grid grid-cols-4 gap-4 mb-8">
          <BigCounter value={c.pendencias} label="Pendências abertas" color="text-white" />
          <BigCounter value={c.criticas} label="Críticas" color="text-red-400" />
          <BigCounter value={c.atraso} label="Em atraso" color="text-amber-400" />
          <BigCounter value={c.resolvidasHoje} label="Resolvidas hoje" color="text-green-400" />
        </div>
        <div className="grid grid-cols-5 gap-4">
          <TelaoCard icon={MessageSquare} label="Grupos sem resposta" n={filt.gruposSemResposta.length} />
          <TelaoCard icon={Video} label="Vídeos para subir" n={filt.videos.length} />
          <TelaoCard icon={Target} label="CPL elevado" n={filt.cplElevado.length} />
          <TelaoCard icon={Calendar} label="Sem reunião recente" n={filt.semReuniao.length} />
          <TelaoCard icon={Wallet} label="Saldo ou pagamento" n={filt.saldo.length} />
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="flex items-start justify-between mb-0.5">
        <h1 className="text-2xl font-bold text-gray-900">Central de Operações</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => router.refresh()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
          <button onClick={toggleTelao} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-ink-950 text-white text-sm font-medium hover:bg-ink-900">
            <Maximize2 className="w-4 h-4" /> Ativar modo telão
          </button>
        </div>
      </div>
      <p className="text-gray-500 text-sm">Tudo o que precisa de ação agora. Resolveu na origem, sai daqui sozinho.</p>
      <p className="text-gray-400 text-xs mb-5">Última atualização: {lastUpdate}</p>

      {/* Contadores */}
      <div className="grid grid-cols-2 md:grid-cols-4 rounded-xl border border-gray-200 bg-white overflow-hidden mb-5">
        <Counter value={c.pendencias} label="Pendências abertas" color="text-gray-900" />
        <Counter value={c.criticas} label="Críticas" color="text-red-600" border />
        <Counter value={c.atraso} label="Em atraso" color="text-amber-600" border />
        <Counter value={c.resolvidasHoje} label="Resolvidas hoje" color="text-green-600" border />
      </div>

      {/* Cards-resumo */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <SummaryCard icon={MessageSquare} label="Grupos sem resposta" items={filt.gruposSemResposta} />
        <SummaryCard icon={Video} label="Vídeos para subir" items={filt.videos} />
        <SummaryCard icon={Target} label="CPL elevado" items={filt.cplElevado} />
        <SummaryCard icon={Calendar} label="Sem reunião recente" items={filt.semReuniao} />
        <SummaryCard icon={Wallet} label="Saldo ou pagamento" items={filt.saldo} />
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente" className="pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm">
          <option value="all">Todas as categorias</option>
          {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
        </select>
        <select value={squadFilter} onChange={(e) => setSquadFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm">
          <option value="all">Todos os squads</option>
          {data.squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {/* Seções */}
      <Section title="Grupos de WhatsApp sem resposta" items={filt.gruposSemResposta} squads={data.squads} empty="Nenhum cliente esperando resposta." />
      <Section title="Vídeos e imagens pendentes de publicação" items={filt.videos} squads={data.squads} empty="Nenhum vídeo ou imagem parado: tudo o que chegou já foi usado." />
      <Section title="Clientes com custo por lead elevado" items={filt.cplElevado} squads={data.squads} empty="Todos os clientes com meta estão dentro do custo por lead." />
      <Section title="Clientes sem reunião recente" items={filt.semReuniao} squads={data.squads} empty="Reuniões em dia." />
      <Section title="Saldo ou pagamento" items={filt.saldo} squads={data.squads} empty="Sem alertas de saldo." />
    </div>
  )
}

function Counter({ value, label, color, border }: { value: number; label: string; color: string; border?: boolean }) {
  return (
    <div className={`px-5 py-4 ${border ? 'border-l border-gray-200' : ''}`}>
      <p className={`text-4xl font-bold ${color}`}>{value}</p>
      <p className="text-gray-500 text-sm mt-0.5">{label}</p>
    </div>
  )
}

function BigCounter({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900 p-6">
      <p className={`text-5xl font-bold ${color}`}>{value}</p>
      <p className="text-ink-300 text-base mt-1">{label}</p>
    </div>
  )
}

function TelaoCard({ icon: Icon, label, n }: { icon: any; label: string; n: number }) {
  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900 p-5">
      <p className="text-ink-300 text-sm flex items-center gap-2"><Icon className="w-4 h-4" /> {label}</p>
      <p className={`text-4xl font-bold mt-2 ${n ? 'text-amber-400' : 'text-green-400'}`}>{n}</p>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, items }: { icon: any; label: string; items: CentralItem[] }) {
  const n = items.length
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-gray-500 text-sm flex items-center gap-1.5"><Icon className="w-4 h-4 text-gray-400" /> {label}</p>
      <p className={`text-3xl font-bold mt-1 ${n ? 'text-gray-900' : 'text-gray-900'}`}>{n}</p>
      <p className={`text-xs mt-0.5 ${n ? 'text-amber-600' : 'text-green-600'}`}>{n ? `${n} ${n === 1 ? 'item' : 'itens'} em atenção` : 'Tudo em dia'}</p>
    </div>
  )
}

function Section({ title, items, squads, empty }: { title: string; items: CentralItem[]; squads: { id: string; name: string }[]; empty: string }) {
  const squadName = (id: string | null) => squads.find((s) => s.id === id)?.name ?? '—'
  return (
    <div className="bg-white rounded-xl border border-gray-200 mb-4 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
        <h3 className="font-semibold text-sm text-gray-800">{title}</h3>
        <span className="text-gray-400 text-sm">({items.length})</span>
      </div>
      {items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-gray-400 text-sm">
          <CheckCircle2 className="w-4 h-4 text-green-500" /> {empty}
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {items.map((it, i) => (
            <div key={it.clientId + i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="font-medium text-gray-800 flex-1 truncate">{it.name}</span>
              {it.detail && <span className="text-gray-500 shrink-0">{it.detail}</span>}
              <span className="text-gray-400 shrink-0 w-24 text-right truncate hidden md:block">{squadName(it.squadId)}</span>
              <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
