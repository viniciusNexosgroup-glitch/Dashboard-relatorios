'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, RefreshCw, Search, MessageSquare, BellOff, Bell, Wifi, WifiOff } from 'lucide-react'

type Direction = 'client-waiting' | 'team-waiting' | 'normal'

interface Group {
  clientId: string
  name: string
  groupName: string
  squadId: string | null
  direction: Direction
  waitingSince: string | null
  lastInteraction: string | null
  days: number | null
  hours: number | null
  silenced: boolean
  alert: boolean
}
interface Data {
  connection: { connected: boolean; state: string }
  now: string
  counters: { total: number; normais: number; semResposta: number; semResponder: number; alertaTotal: number; silenciados: number; semGrupo: number }
  groups: Group[]
}
interface Squad { id: string; name: string }

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')
const waitLabel = (g: Group) => {
  if (g.days == null || g.hours == null) return ''
  if (g.days >= 1) return `há ${g.days}d ${g.hours - g.days * 24}h`
  return `há ${g.hours}h`
}
const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

type Filter = 'all' | 'client-waiting' | 'team-waiting' | 'silenced'

export function GruposView() {
  const [data, setData] = useState<Data | null>(null)
  const [squads, setSquads] = useState<Squad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [wh, setWh] = useState<{ hasSecret: boolean; hasBaseUrl: boolean; enabled: boolean; registered: boolean; conflict?: boolean; currentUrl?: string | null } | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/grupos', { cache: 'no-store' })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Erro ao carregar')
      setData(d)
    } catch (e) { setError(errorMessage(e)) } finally { setLoading(false) }
  }, [])

  const loadWh = useCallback(async () => {
    try { setWh(await fetch('/api/grupos/webhook', { cache: 'no-store' }).then((r) => r.json())) } catch { /* ignore */ }
  }, [])

  const loadSquads = useCallback(async () => {
    try {
      const s = await fetch('/api/squads/teams', { cache: 'no-store' }).then((r) => r.json())
      setSquads(Array.isArray(s) ? s : [])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => { load(); loadWh(); loadSquads() }, [load, loadWh, loadSquads])

  async function activateWebhook(force = false) {
    if (force && !window.confirm('Isto vai SUBSTITUIR o webhook que já está ativo nesta instância do Evolution (pode ser do seu SDR/n8n). Continuar?')) return
    setBusy(true); setError(null)
    try {
      const r = await fetch(`/api/grupos/webhook${force ? '?force=1' : ''}`, { method: 'POST' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Erro')
      await loadWh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  async function act(clientId: string, action: 'silence' | 'reopen') {
    setBusy(true)
    try {
      await fetch(`/api/grupos/${clientId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      await load()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const squadName = (id: string | null) => squads.find((s) => s.id === id)?.name ?? ''

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = (data?.groups ?? []).filter((g) => {
      if (q && !`${g.name} ${g.groupName}`.toLowerCase().includes(q)) return false
      if (filter === 'silenced') return g.silenced
      if (filter === 'client-waiting') return g.alert && g.direction === 'client-waiting'
      if (filter === 'team-waiting') return g.alert && g.direction === 'team-waiting'
      return true
    })
    // alertas primeiro, maior espera no topo
    const rank = (g: Group) => (g.alert ? (g.direction === 'client-waiting' ? 2 : 1) : 0)
    return [...list].sort((a, b) => rank(b) - rank(a) || (b.hours || 0) - (a.hours || 0))
  }, [data, search, filter])

  const c = data?.counters

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-0.5">
        <h1 className="text-2xl font-bold text-gray-900">Grupos de WhatsApp</h1>
        <div className="flex items-center gap-2">
          {data && (
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${data.connection.connected ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {data.connection.connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {data.connection.connected ? 'WhatsApp conectado' : 'WhatsApp offline'}
            </span>
          )}
          <button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-ink-950 text-white text-sm font-medium hover:bg-ink-900">
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
        </div>
      </div>
      <p className="text-gray-500 text-sm mb-3">
        Alertas do cliente: 30 min e 1 h de seg a sex; 1 h e 3 h nos fins de semana. Contagem entre 9h e 19h.
      </p>

      {wh && (
        wh.registered ? (
          <div className="mb-4 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-700">
            <Wifi className="w-3.5 h-3.5" /> Detecção automática ativa (webhook do Evolution)
          </div>
        ) : !wh.hasSecret || !wh.hasBaseUrl ? (
          <div className="mb-4 text-xs px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-700">
            Para a detecção automática, defina {!wh.hasSecret && <b>EVOLUTION_WEBHOOK_SECRET (ou CRON_SECRET)</b>}
            {!wh.hasSecret && !wh.hasBaseUrl && ' e '}
            {!wh.hasBaseUrl && <b>NEXT_PUBLIC_APP_URL</b>} no ambiente e recarregue.
          </div>
        ) : wh.conflict ? (
          <div className="mb-4 text-xs px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
            <p className="font-semibold">Já existe um webhook ativo nesta instância do Evolution.</p>
            <p className="mt-0.5">O Evolution só aceita um webhook por instância. Substituir vai desligar o atual{wh.currentUrl ? <> (<code className="bg-amber-100 px-1 rounded">{wh.currentUrl}</code>)</> : ''} — se for do seu SDR, faça o n8n repassar uma cópia para este app em vez de substituir.</p>
            <button onClick={() => activateWebhook(true)} disabled={busy} className="mt-2 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />} Substituir mesmo assim
            </button>
          </div>
        ) : (
          <button onClick={() => activateWebhook(false)} disabled={busy} className="mb-4 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />} Ativar detecção automática
          </button>
        )
      )}

      {c && (
        <div className="grid grid-cols-2 md:grid-cols-5 rounded-xl border border-gray-200 bg-white overflow-hidden mb-5">
          <Counter value={c.total} label="Grupos monitorados" color="text-gray-900" />
          <Counter value={c.normais} label="Normais" color="text-green-600" border />
          <Counter value={c.semResposta} label="Sem resposta" color="text-amber-600" border />
          <Counter value={c.semResponder} label="Cliente sem responder" color="text-orange-600" border />
          <Counter value={c.alertaTotal} label="Alerta total" color="text-red-600" border />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <FilterBtn label="Todos" active={filter === 'all'} onClick={() => setFilter('all')} />
          <FilterBtn label={`Sem resposta (${c?.semResposta ?? 0})`} active={filter === 'client-waiting'} onClick={() => setFilter('client-waiting')} />
          <FilterBtn label={`Cliente sem responder (${c?.semResponder ?? 0})`} active={filter === 'team-waiting'} onClick={() => setFilter('team-waiting')} />
          <FilterBtn label={`Alerta retirado (${c?.silenciados ?? 0})`} active={filter === 'silenced'} onClick={() => setFilter('silenced')} />
        </div>
        <div className="relative w-56">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente" className="pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm w-full focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white py-16 text-center text-gray-400 text-sm">
          {filter === 'all' ? 'Nenhum grupo configurado.' : 'Nada aqui.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {groups.map((g) => <GroupCard key={g.clientId} g={g} squad={squadName(g.squadId)} busy={busy} onAct={act} />)}
        </div>
      )}
    </div>
  )
}

function GroupCard({ g, squad, busy, onAct }: { g: Group; squad: string; busy: boolean; onAct: (id: string, a: 'silence' | 'reopen') => void }) {
  const tone =
    g.silenced ? { box: 'bg-gray-50 border-gray-200', badge: 'text-gray-500', icon: 'text-gray-400', label: 'ALERTA RETIRADO' }
    : g.direction === 'client-waiting' ? { box: 'bg-amber-50 border-amber-300', badge: 'text-amber-700', icon: 'text-amber-600', label: 'SEM RESPOSTA' }
    : g.direction === 'team-waiting' ? { box: 'bg-orange-50 border-orange-300', badge: 'text-orange-700', icon: 'text-orange-600', label: 'CLIENTE SEM RESPONDER' }
    : { box: 'bg-white border-gray-200', badge: 'text-gray-400', icon: 'text-gray-400', label: 'NORMAL' }

  return (
    <div className={`rounded-xl border p-4 ${tone.box}`}>
      <div className="flex items-center justify-between mb-1.5">
        <span className={`text-[11px] font-bold tracking-wide ${tone.badge}`}>{tone.label}</span>
        {g.alert && <span className={`text-sm font-semibold ${tone.badge}`}>{waitLabel(g)}</span>}
      </div>
      <div className="flex items-start gap-2">
        <MessageSquare className={`w-4 h-4 mt-0.5 shrink-0 ${tone.icon}`} />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-gray-800 text-sm leading-snug">{g.name}</p>
          <p className="text-xs text-gray-400 truncate">{g.groupName}</p>
          {squad && <p className="text-[11px] text-gray-400 mt-0.5">{squad}</p>}
        </div>
      </div>
      <p className="text-[11px] text-gray-400 mt-2">Última interação: {fmtDateTime(g.lastInteraction)}</p>
      <div className="mt-2">
        {g.alert ? (
          <button onClick={() => onAct(g.clientId, 'silence')} disabled={busy} className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border ${tone.badge} ${g.direction === 'client-waiting' ? 'border-amber-300 hover:bg-amber-100' : 'border-orange-300 hover:bg-orange-100'}`}>
            <BellOff className="w-3.5 h-3.5" /> Retirar o alerta
          </button>
        ) : g.silenced ? (
          <button onClick={() => onAct(g.clientId, 'reopen')} disabled={busy} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-gray-200 text-gray-500 hover:bg-gray-100">
            <Bell className="w-3.5 h-3.5" /> Reativar alerta
          </button>
        ) : (
          <span className="text-xs text-gray-400">Tudo em dia.</span>
        )}
      </div>
    </div>
  )
}

function Counter({ value, label, color, border }: { value: number; label: string; color: string; border?: boolean }) {
  return (
    <div className={`px-4 py-3.5 ${border ? 'border-l border-gray-200' : ''}`}>
      <p className={`text-3xl font-bold ${color}`}>{value}</p>
      <p className="text-gray-500 text-xs mt-0.5">{label}</p>
    </div>
  )
}

function FilterBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${active ? 'bg-ink-950 text-white shadow' : 'text-gray-500 hover:text-gray-700'}`}>
      {label}
    </button>
  )
}
