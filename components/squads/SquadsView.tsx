'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  Loader2, RefreshCw, Search, Plus, Type, SlidersHorizontal,
  Activity, Calendar, Sigma, Video, MessageSquare,
} from 'lucide-react'
import {
  STATUS_ORDER, STATUS_LABELS, STATUS_COLORS, STATUS_EMPTY_COLOR,
  HEALTH, healthFromMeeting, daysSince, type Health,
} from '@/lib/squads'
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
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR') : '—')

const ENCERRADOS = '__encerrados__'
const NO_SQUAD = '__none__'

export function SquadsView() {
  const [clients, setClients] = useState<SquadClient[]>([])
  const [squads, setSquads] = useState<Squad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<string | null>(null)
  const [healthFilter, setHealthFilter] = useState<Health | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/squads', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setClients(data.clients)
      setSquads(data.squads)
    } catch (e) { setError(errorMessage(e)) } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  async function addPerson() {
    const name = window.prompt('Nome do novo membro da equipe:')
    if (!name?.trim()) return
    await fetch('/api/squads/people', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) })
    load()
  }
  async function addSquad() {
    const name = window.prompt('Nome do novo squad (time):')
    if (!name?.trim()) return
    await fetch('/api/squads/teams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) })
    load()
  }
  async function changeStatus(id: string, value: string) {
    if (!value) return
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, status: value as ClientStatus } : c)))
    await fetch(`/api/squads/clients/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: value }) })
    load()
  }

  const active = useMemo(() => clients.filter((c) => c.status !== 'ENCERRADO'), [clients])
  const encerrados = useMemo(() => clients.filter((c) => c.status === 'ENCERRADO'), [clients])

  const tabs = useMemo(() => {
    const ids = new Set(active.map((c) => c.squad).filter(Boolean) as string[])
    const list = squads.filter((s) => ids.has(s.id)).map((s) => ({ key: s.id, label: s.name, sub: null as string | null }))
    const hasNull = active.some((c) => !c.squad)
    if (hasNull || list.length === 0) list.push({ key: NO_SQUAD, label: list.length ? 'Sem squad' : 'Clientes', sub: null })
    list.push({ key: ENCERRADOS, label: 'Encerrados', sub: `${encerrados.length} clientes` })
    return list
  }, [active, encerrados, squads])

  const currentTab = tab && tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key

  const tabClients = useMemo(() => {
    if (currentTab === ENCERRADOS) return encerrados
    if (currentTab === NO_SQUAD) return active.filter((c) => !c.squad)
    return active.filter((c) => c.squad === currentTab)
  }, [active, encerrados, currentTab])

  const healthCounts = useMemo(() => {
    const c = { RISCO: 0, ATENCAO: 0, SAUDAVEL: 0 } as Record<Health, number>
    for (const cl of tabClients) c[healthFromMeeting(cl.lastMeeting)]++
    return c
  }, [tabClients])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tabClients
      .filter((c) => {
        if (healthFilter && healthFromMeeting(c.lastMeeting) !== healthFilter) return false
        if (q && !`${c.name} ${c.company}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        const order: Health[] = ['RISCO', 'ATENCAO', 'SAUDAVEL']
        const d = order.indexOf(healthFromMeeting(a.lastMeeting)) - order.indexOf(healthFromMeeting(b.lastMeeting))
        return d !== 0 ? d : a.name.localeCompare(b.name)
      })
  }, [tabClients, search, healthFilter])

  return (
    <div className="p-6">
      <div className="flex items-start justify-between mb-0.5">
        <h1 className="text-2xl font-bold text-gray-900">Clientes squads</h1>
        <div className="flex items-center gap-2">
          <button onClick={addSquad} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
            <Plus className="w-3.5 h-3.5" /> Squad
          </button>
          <button onClick={addPerson} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
            <Plus className="w-3.5 h-3.5" /> Pessoa
          </button>
          <a href="/clientes" className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-400 text-ink-950 text-sm font-medium rounded-lg hover:bg-brand-300">
            <Plus className="w-4 h-4" /> Novo cliente
          </a>
        </div>
      </div>
      <p className="text-gray-500 text-sm mb-4">
        Saúde do cliente: mais de 14 dias sem reunião vira Atenção; mais de 20 dias, Risco. Vídeos saem do Drive 7 dias depois do Resolvido.
      </p>

      {/* Abas por squad */}
      <div className="flex items-center gap-6 border-b border-gray-200 mb-4">
        {tabs.map((t) => {
          const on = t.key === currentTab
          return (
            <button
              key={t.key}
              onClick={() => { setTab(t.key); setHealthFilter(null) }}
              className={`pb-2 -mb-px text-sm border-b-2 transition-colors ${on ? 'border-brand-400 text-gray-900 font-semibold' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
            >
              <span>{t.label}</span>
              {t.sub && <span className="block text-xs text-gray-400 font-normal">{t.sub}</span>}
            </button>
          )
        })}
      </div>

      {/* Filtros de saúde + busca */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['RISCO', 'ATENCAO', 'SAUDAVEL'] as Health[]).map((h) => {
            const on = healthFilter === h
            return (
              <button
                key={h}
                aria-pressed={on}
                onClick={() => setHealthFilter(on ? null : h)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${HEALTH[h].dot}`} />
                {HEALTH[h].label}
                <span className="font-semibold tabular-nums">{healthCounts[h]}</span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente"
              className="pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm w-60 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
        </div>
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-gray-800">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <Th icon={<Type className="w-3.5 h-3.5" />}>Nome</Th>
                  <Th icon={<SlidersHorizontal className="w-3.5 h-3.5" />}>Status</Th>
                  <Th icon={<Activity className="w-3.5 h-3.5" />}>Saúde do cliente</Th>
                  <Th icon={<Calendar className="w-3.5 h-3.5" />}>Última reunião</Th>
                  <Th icon={<Sigma className="w-3.5 h-3.5" />}>Dias sem reunião</Th>
                  <Th icon={<Video className="w-3.5 h-3.5" />}>Arquivos</Th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-16 text-gray-400">Nenhum cliente neste squad.</td></tr>
                ) : rows.map((c) => {
                  const h = healthFromMeeting(c.lastMeeting)
                  const dias = daysSince(c.lastMeeting)
                  return (
                    <tr key={c.id} className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
                      <td className="px-3 py-1.5 border-r border-gray-100 min-w-72">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button onClick={() => setSelected(c.id)} className="text-left font-medium text-gray-800 hover:text-brand-700 hover:underline">
                            {c.name}
                          </button>
                          {c.notes > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-xs text-gray-400"><MessageSquare className="w-3.5 h-3.5" />{c.notes}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 border-r border-gray-100">
                        <select
                          value={c.status ?? ''}
                          onChange={(e) => changeStatus(c.id, e.target.value)}
                          className={`px-1.5 py-1 rounded text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500 ${c.status ? STATUS_COLORS[c.status] : STATUS_EMPTY_COLOR}`}
                        >
                          <option value="" disabled>Definir status</option>
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-1.5 border-r border-gray-100 whitespace-nowrap text-gray-800">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${HEALTH[h].dot}`} />
                          {HEALTH[h].label}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 border-r border-gray-100 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="text-gray-700">{fmtDate(c.lastMeeting)}</span>
                          <button onClick={() => setSelected(c.id)} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border border-gray-200 text-gray-600 hover:bg-gray-100">
                            Abrir
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-1.5 border-r border-gray-100 tabular-nums text-gray-700">{dias ?? '–'}</td>
                      <td className="px-3 py-1.5 tabular-nums text-gray-700">{c.videos || '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected && (
        <ClientFicha clientId={selected} onClose={() => setSelected(null)} onChanged={load} />
      )}
    </div>
  )
}

function Th({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <th className="text-left px-3 py-2.5 font-normal whitespace-nowrap border-r border-gray-100 last:border-r-0">
      <span className="inline-flex items-center gap-1.5">{icon}{children}</span>
    </th>
  )
}
