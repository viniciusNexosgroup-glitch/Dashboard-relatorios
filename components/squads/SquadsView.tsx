'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, RefreshCw, Search, FileText, Video, Users, Plus } from 'lucide-react'
import { STATUS_ORDER, STATUS_LABELS, STATUS_COLORS } from '@/lib/squads'
import type { ClientStatus } from '@prisma/client'
import { ClientFicha } from './ClientFicha'

export interface SquadClient {
  id: string
  name: string
  company: string
  squad: string | null
  category: string | null
  status: ClientStatus | null
  statusLabel: string | null
  statusAt: string | null
  lastMeeting: string | null
  notes: number
  videos: number
  meetings: number
  pending: number
}
interface Squad { id: string; name: string; color: string | null }

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')

export function SquadsView() {
  const [clients, setClients] = useState<SquadClient[]>([])
  const [squads, setSquads] = useState<Squad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [squadFilter, setSquadFilter] = useState<string>('all')
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/squads', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setClients(data.clients)
      setSquads(data.squads)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function addPerson() {
    const name = window.prompt('Nome do novo membro da equipe:')
    if (!name || !name.trim()) return
    await fetch('/api/squads/people', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) })
    load()
  }
  async function addSquad() {
    const name = window.prompt('Nome do novo squad (time):')
    if (!name || !name.trim()) return
    await fetch('/api/squads/teams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) })
    load()
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return clients.filter((c) => {
      if (squadFilter !== 'all' && c.squad !== squadFilter) return false
      if (q && !(`${c.name} ${c.company}`.toLowerCase().includes(q))) return false
      return true
    })
  }, [clients, search, squadFilter])

  // Agrupa por status; clientes sem status entram numa coluna própria
  const columns = useMemo(() => {
    const byStatus = new Map<string, SquadClient[]>()
    for (const s of STATUS_ORDER) byStatus.set(s, [])
    const semStatus: SquadClient[] = []
    for (const c of filtered) {
      if (c.status && byStatus.has(c.status)) byStatus.get(c.status)!.push(c)
      else semStatus.push(c)
    }
    const cols = STATUS_ORDER.filter((s) => byStatus.get(s)!.length > 0).map((s) => ({
      key: s as string,
      label: STATUS_LABELS[s],
      color: STATUS_COLORS[s],
      items: byStatus.get(s)!,
    }))
    if (semStatus.length) cols.push({ key: 'SEM', label: 'SEM STATUS', color: 'text-slate-500 bg-slate-50 border-slate-200', items: semStatus })
    return cols
  }, [filtered])

  const totalPend = filtered.reduce((a, c) => a + c.pending, 0)

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-slate-900">Clientes Squads</h1>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          <RefreshCw className="w-4 h-4" /> Atualizar
        </button>
      </div>
      <p className="text-slate-500 text-sm mb-5">
        {filtered.length} clientes · {totalPend} pendências abertas
      </p>

      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente"
            className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={squadFilter}
          onChange={(e) => setSquadFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Todas as squads</option>
          {squads.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button onClick={addSquad} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50">
          <Plus className="w-4 h-4" /> Squad
        </button>
        <button onClick={addPerson} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50">
          <Plus className="w-4 h-4" /> Pessoa
        </button>
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : columns.length === 0 ? (
        <div className="text-center py-20 text-slate-400">Nenhum cliente encontrado.</div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((col) => (
            <div key={col.key} className="w-72 shrink-0">
              <div className={`px-3 py-2 rounded-lg border text-xs font-semibold mb-3 ${col.color}`}>
                {col.label} · {col.items.length}
              </div>
              <div className="space-y-2">
                {col.items.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelected(c.id)}
                    className="w-full text-left bg-white rounded-lg border border-slate-200 p-3 hover:border-indigo-300 hover:shadow-sm transition"
                  >
                    <p className="font-medium text-slate-800 text-sm leading-snug">{c.name}</p>
                    {c.company && c.company !== c.name && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{c.company}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                      {c.notes > 0 && <span className="inline-flex items-center gap-1"><FileText className="w-3 h-3" />{c.notes}</span>}
                      {c.videos > 0 && <span className="inline-flex items-center gap-1"><Video className="w-3 h-3" />{c.videos}</span>}
                      {c.meetings > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{c.meetings}</span>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <ClientFicha
          clientId={selected}
          onClose={() => setSelected(null)}
          onChanged={load}
        />
      )}
    </div>
  )
}
