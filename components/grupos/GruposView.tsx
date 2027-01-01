'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, RefreshCw, Search, MessageSquare, BellOff, Bell, Wifi, WifiOff } from 'lucide-react'

interface Group {
  clientId: string
  name: string
  groupName: string
  squadId: string | null
  waitingSince: string | null
  days: number | null
  hours: number | null
  silenced: boolean
  alert: boolean
}
interface Data {
  connection: { connected: boolean; state: string }
  now: string
  counters: { total: number; semResposta: number; silenciados: number; semGrupo: number }
  groups: Group[]
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')
const waitLabel = (g: Group) => {
  if (g.days == null) return ''
  if (g.days >= 1) return `há ${g.days}d${g.hours != null ? ' ' + (g.hours - g.days * 24) + 'h' : ''}`
  return `há ${g.hours}h`
}

export function GruposView() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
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

  useEffect(() => { load(); loadWh() }, [load, loadWh])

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

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.groups ?? []
    const f = q ? list.filter((g) => `${g.name} ${g.groupName}`.toLowerCase().includes(q)) : list
    // alertas primeiro
    return [...f].sort((a, b) => Number(b.alert) - Number(a.alert) || (b.days || 0) - (a.days || 0))
  }, [data, search])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-slate-900">Grupos WhatsApp</h1>
        <div className="flex items-center gap-2">
          {data && (
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${data.connection.connected ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {data.connection.connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {data.connection.connected ? 'WhatsApp conectado' : 'WhatsApp offline'}
            </span>
          )}
          <button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800">
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
        </div>
      </div>
      <p className="text-slate-500 text-sm mb-3">Quem está esperando resposta e há quanto tempo.</p>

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
          <button onClick={() => activateWebhook(false)} disabled={busy} className="mb-4 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />} Ativar detecção automática
          </button>
        )
      )}

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <Tile value={data.counters.total} label="Grupos monitorados" tone="slate" />
          <Tile value={data.counters.semResposta} label="Sem resposta" tone="red" />
          <Tile value={data.counters.silenciados} label="Alerta retirado" tone="amber" />
          <Tile value={data.counters.semGrupo} label="Clientes sem grupo" tone="slate" />
        </div>
      )}

      <div className="relative mb-5 w-64">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente" className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm w-full focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-slate-400">Nenhum grupo configurado.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {groups.map((g) => (
            <div key={g.clientId} className={`rounded-xl border p-4 ${g.alert ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'}`}>
              {g.alert && <p className="text-[11px] font-bold text-amber-700 mb-1">CLIENTE SEM RESPONDER</p>}
              <div className="flex items-start gap-2">
                <MessageSquare className={`w-4 h-4 mt-0.5 shrink-0 ${g.alert ? 'text-amber-600' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 text-sm leading-snug">{g.name}</p>
                  <p className="text-xs text-slate-400 truncate">{g.groupName}</p>
                </div>
              </div>
              {g.alert ? (
                <div className="flex items-center justify-between mt-3">
                  <span className="text-sm font-semibold text-amber-700">{waitLabel(g)}</span>
                  <button onClick={() => act(g.clientId, 'silence')} disabled={busy} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-amber-300 text-amber-700 hover:bg-amber-100">
                    <BellOff className="w-3.5 h-3.5" /> Retirar o alerta
                  </button>
                </div>
              ) : g.silenced ? (
                <div className="flex items-center justify-between mt-3">
                  <span className="text-xs text-slate-400">Alerta retirado</span>
                  <button onClick={() => act(g.clientId, 'reopen')} disabled={busy} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50">
                    <Bell className="w-3.5 h-3.5" /> Reativar
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400 mt-3">Nenhum cliente esperando resposta.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const toneMap: Record<string, string> = { slate: 'text-slate-700', red: 'text-red-600', amber: 'text-amber-600' }

function Tile({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-xl border bg-white border-slate-200 p-4">
      <p className={`text-3xl font-bold ${toneMap[tone]}`}>{value}</p>
      <p className="text-slate-500 text-xs mt-0.5">{label}</p>
    </div>
  )
}
