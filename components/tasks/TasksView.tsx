'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, Plus, Check, RotateCcw, Trash2, CalendarClock, CheckCircle2 } from 'lucide-react'

interface Task {
  id: string
  title: string
  description: string | null
  status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED'
  dueDate: string | null
  doneAt: string | null
  assignee: { id: string; name: string } | null
  client: { id: string; name: string } | null
  createdAt: string
}
interface Person { id: string; name: string }
interface ClientOpt { id: string; name: string }

type TabKey = 'pending' | 'overdue' | 'done'

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : null)
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')
const isOverdue = (t: Task) => t.status !== 'RESOLVED' && !!t.dueDate && new Date(t.dueDate) < new Date()

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [clients, setClients] = useState<ClientOpt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<TabKey>('pending')
  const [personFilter, setPersonFilter] = useState('all')
  const [clientFilter, setClientFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [t, p, c] = await Promise.all([
        fetch('/api/tasks', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/squads/people', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
        fetch('/api/clients', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      ])
      if (t.error) throw new Error(t.error)
      setTasks(t)
      setPeople(Array.isArray(p) ? p : [])
      setClients(Array.isArray(c) ? c.map((x: any) => ({ id: x.id, name: x.name })) : [])
    } catch (e) { setError(errorMessage(e)) } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (personFilter !== 'all' && t.assignee?.id !== personFilter) return false
      if (clientFilter !== 'all' && t.client?.id !== clientFilter) return false
      return true
    })
  }, [tasks, personFilter, clientFilter])

  const buckets = useMemo(() => ({
    pending: filtered.filter((t) => t.status !== 'RESOLVED' && !isOverdue(t)),
    overdue: filtered.filter(isOverdue),
    done: filtered.filter((t) => t.status === 'RESOLVED'),
  }), [filtered])

  async function act(id: string, action: 'done' | 'reopen') {
    setBusy(true)
    try {
      await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      await load()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }
  async function del(id: string) {
    if (!window.confirm('Excluir esta tarefa?')) return
    setBusy(true)
    try {
      await fetch(`/api/tasks/${id}`, { method: 'DELETE' })
      await load()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const current = buckets[tab]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-0.5">
        <h1 className="text-2xl font-bold text-gray-900">Tarefas</h1>
        <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700">
          <Plus className="w-4 h-4" /> Nova tarefa
        </button>
      </div>
      <p className="text-gray-500 text-sm mb-5">Marque o que a equipe combinou e quando. O que passou do prazo fica em destaque.</p>

      {showForm && <TaskForm people={people} clients={clients} onDone={() => { setShowForm(false); load() }} />}

      <div className="flex flex-wrap items-center gap-3 my-4">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <TabBtn label={`Pendentes (${buckets.pending.length})`} active={tab === 'pending'} onClick={() => setTab('pending')} />
          <TabBtn label={`Atrasadas (${buckets.overdue.length})`} active={tab === 'overdue'} onClick={() => setTab('overdue')} danger />
          <TabBtn label={`Concluídas (${buckets.done.length})`} active={tab === 'done'} onClick={() => setTab('done')} />
        </div>
        <select value={personFilter} onChange={(e) => setPersonFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm">
          <option value="all">Todos os responsáveis</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm">
          <option value="all">Todos os clientes</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : current.length === 0 ? (
        <div className="max-w-3xl rounded-xl border border-gray-200 bg-white py-16 flex flex-col items-center justify-center gap-2 text-gray-400 text-sm">
          <CheckCircle2 className="w-6 h-6 text-green-500" />
          Nenhuma tarefa {tab === 'done' ? 'concluída' : tab === 'overdue' ? 'atrasada' : 'pendente'}.
        </div>
      ) : (
        <div className="space-y-2 max-w-3xl">
          {current.map((t) => (
            <div key={t.id} className="bg-white rounded-xl border border-gray-200 p-3 flex items-start gap-3">
              <button
                onClick={() => act(t.id, t.status === 'RESOLVED' ? 'reopen' : 'done')}
                disabled={busy}
                className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${t.status === 'RESOLVED' ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 hover:border-green-500'}`}
                title={t.status === 'RESOLVED' ? 'Reabrir' : 'Concluir'}
              >
                {t.status === 'RESOLVED' ? <Check className="w-3.5 h-3.5" /> : null}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${t.status === 'RESOLVED' ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{t.title}</p>
                {t.description && <p className="text-sm text-gray-500 mt-0.5 whitespace-pre-wrap">{t.description}</p>}
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-gray-500">
                  {t.client && <span>{t.client.name}</span>}
                  {t.assignee && <span>→ {t.assignee.name}</span>}
                  {t.dueDate && (
                    <span className={`inline-flex items-center gap-1 ${isOverdue(t) ? 'text-red-600 font-medium' : 'text-gray-400'}`}>
                      <CalendarClock className="w-3 h-3" /> {fmtDate(t.dueDate)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {t.status === 'RESOLVED' && (
                  <button onClick={() => act(t.id, 'reopen')} disabled={busy} title="Reabrir" className="p-1.5 rounded-md text-gray-500 hover:bg-gray-100"><RotateCcw className="w-4 h-4" /></button>
                )}
                <button onClick={() => del(t.id)} disabled={busy} title="Excluir" className="p-1.5 rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TabBtn({ label, active, onClick, danger }: { label: string; active: boolean; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${active ? 'bg-ink-950 text-white shadow' : `${danger ? 'text-red-500' : 'text-gray-500'} hover:text-gray-700`}`}>
      {label}
    </button>
  )
}

function TaskForm({ people, clients, onDone }: { people: Person[]; clients: ClientOpt[]; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [clientId, setClientId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    if (!title.trim()) { setErr('Título obrigatório'); return }
    setSaving(true); setErr(null)
    try {
      const r = await fetch('/api/tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, description,
          assigneeId: assigneeId || null, clientId: clientId || null,
          dueDate: dueDate ? new Date(dueDate + 'T12:00:00').toISOString() : null,
        }),
      })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      onDone()
    } catch (e) { setErr(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <div className="bg-white rounded-xl border border-brand-200 p-4 space-y-2 max-w-3xl">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="O que precisa ser feito?" className="w-full px-3 py-2 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
      <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalhes (opcional)" rows={2} className="w-full px-3 py-2 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
      <div className="flex flex-wrap gap-2">
        <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className="px-2 py-2 rounded-md border border-gray-200 text-sm">
          <option value="">Sem responsável</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="px-2 py-2 rounded-md border border-gray-200 text-sm">
          <option value="">Sem cliente</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-2 py-2 rounded-md border border-gray-200 text-sm" />
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex justify-end">
        <button onClick={submit} disabled={saving} className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-brand-600 text-white text-sm hover:bg-brand-700">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Criar tarefa
        </button>
      </div>
    </div>
  )
}
