'use client'

import { useEffect, useState, useCallback } from 'react'
import { X, Loader2, Check, Play, Plus, FileText, Video, CalendarClock, History, Building2 } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { STATUS_ORDER, STATUS_LABELS, STATUS_COLORS, PRIORITY_LABELS, PRIORITY_COLORS, ITEM_STATUS_LABELS } from '@/lib/squads'
import type { ClientStatus, Priority, ItemStatus } from '@prisma/client'

interface Assignee { id: string; name: string }
interface Note { id: string; title: string; text: string; priority: Priority; status: ItemStatus; dueDate: string | null; assignee: Assignee | null; author: string | null; resolveComment: string | null; resolvedAt: string | null; createdAt: string }
interface DemandVideo { id: string; name: string; state: string | null; size: number | null; text: string | null }
interface Demand { id: string; title: string; text: string | null; priority: Priority; status: ItemStatus; dueDate: string | null; assignee: Assignee | null; campaign: string | null; resolveComment: string | null; resolvedAt: string | null; createdAt: string; videos: DemandVideo[] }
interface Ficha {
  id: string; name: string; company: string
  status: ClientStatus | null; statusLabel: string | null
  squad: { id: string; name: string } | null
  profile: {
    category: string | null; admin: string | null; balanceLimit: number | null; cplTarget: number | null
    budget: number | null; budgetCurrency: string | null; budgetText: string | null; endDate: string | null
    notion: string | null; folderUrl: string | null
    links: { type: 'META' | 'GOOGLE'; state: string; items: { identifier: string; name: string }[] }[]
  }
  people: { id: string; name: string; role: string | null }[]
  notes: Note[]
  demands: Demand[]
  meetings: { id: string; date: string; notes: string | null }[]
  history: { status: ClientStatus; label: string; at: string; by: string | null }[]
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')

interface Squad { id: string; name: string }

export function ClientFicha({ clientId, onClose, onChanged }: { clientId: string; onClose: () => void; onChanged: () => void }) {
  const [ficha, setFicha] = useState<Ficha | null>(null)
  const [people, setPeople] = useState<Assignee[]>([])
  const [squads, setSquads] = useState<Squad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'notes' | 'demands' | 'meetings' | 'history'>('notes')
  const [showNoteForm, setShowNoteForm] = useState(false)
  const [showDemandForm, setShowDemandForm] = useState(false)
  const [editProfile, setEditProfile] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [f, p, s] = await Promise.all([
        fetch(`/api/squads/clients/${clientId}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/squads/people', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
        fetch('/api/squads/teams', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      ])
      if (f.error) throw new Error(f.error)
      setFicha(f)
      setPeople(Array.isArray(p) ? p : [])
      setSquads(Array.isArray(s) ? s : [])
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [clientId])

  useEffect(() => { load() }, [load])

  const refresh = async () => { await load(); onChanged() }

  async function changeStatus(status: string) {
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/clients/${clientId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  async function itemAction(kind: 'notes' | 'demands', id: string, action: 'start' | 'resolve') {
    let comment: string | undefined
    let campaign: string | undefined
    if (action === 'resolve') {
      comment = window.prompt('Comentário de resolução (opcional):') || ''
      if (kind === 'demands') campaign = window.prompt('Campanha › Conjunto onde subiu (opcional):') || ''
    }
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/${kind}/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comment, campaign }),
      })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  async function registerMeeting() {
    const notes = window.prompt('Anotações da reunião (opcional):') || ''
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/clients/${clientId}/meetings`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }),
      })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const openNotes = ficha?.notes.filter((n) => n.status !== 'RESOLVED') ?? []
  const doneNotes = ficha?.notes.filter((n) => n.status === 'RESOLVED') ?? []
  const openDemands = ficha?.demands.filter((d) => d.status !== 'RESOLVED') ?? []
  const doneDemands = ficha?.demands.filter((d) => d.status === 'RESOLVED') ?? []

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-slate-50 h-full overflow-y-auto shadow-xl">
        {loading ? (
          <div className="flex items-center justify-center h-full text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
        ) : !ficha ? (
          <div className="p-6">
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            <p className="text-red-600 mt-4">{error || 'Erro ao carregar ficha.'}</p>
          </div>
        ) : (
          <>
            {/* Cabeçalho */}
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 z-10">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{ficha.name}</h2>
                  {ficha.company && ficha.company !== ficha.name && <p className="text-sm text-slate-400">{ficha.company}</p>}
                </div>
                <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex items-center gap-2 mt-3">
                <select
                  value={ficha.status ?? ''}
                  disabled={busy}
                  onChange={(e) => changeStatus(e.target.value)}
                  className={`text-xs font-semibold rounded-lg border px-2 py-1.5 ${ficha.status ? STATUS_COLORS[ficha.status] : 'text-slate-500 bg-slate-50 border-slate-200'}`}
                >
                  <option value="" disabled>Sem status</option>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                  ))}
                </select>
                {busy && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
              </div>
            </div>

            {error && <div className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

            {/* Perfil */}
            <div className="px-6 pt-5 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Perfil</h3>
              <button onClick={() => setEditProfile((v) => !v)} className="text-xs text-indigo-600 hover:text-indigo-800">
                {editProfile ? 'Cancelar' : 'Editar'}
              </button>
            </div>
            {editProfile && (
              <div className="px-6 pt-3">
                <ProfileForm
                  clientId={clientId}
                  squads={squads}
                  current={{
                    squadId: ficha.squad?.id ?? '',
                    category: ficha.profile.category ?? '',
                    adminName: ficha.profile.admin ?? '',
                    cplTarget: ficha.profile.cplTarget,
                    budget: ficha.profile.budget,
                    balanceLimit: ficha.profile.balanceLimit,
                    endDate: ficha.profile.endDate,
                    notionUrl: ficha.profile.notion ?? '',
                    driveFolderUrl: ficha.profile.folderUrl ?? '',
                  }}
                  onDone={() => { setEditProfile(false); refresh() }}
                />
              </div>
            )}
            <div className="p-6 grid grid-cols-2 gap-3">
              <Info label="Categoria" value={ficha.profile.category} />
              <Info label="Gestor" value={ficha.profile.admin} />
              <Info label="Meta de CPL" value={ficha.profile.cplTarget != null ? formatCurrency(ficha.profile.cplTarget) : null} />
              <Info label="Orçamento" value={ficha.profile.budget != null ? formatCurrency(ficha.profile.budget) : ficha.profile.budgetText} />
              <Info label="Limite de saldo" value={ficha.profile.balanceLimit != null ? formatCurrency(ficha.profile.balanceLimit) : null} />
              <Info label="Fim do contrato" value={ficha.profile.endDate ? fmtDate(ficha.profile.endDate) : null} />
              <div className="col-span-2 flex flex-wrap gap-2 mt-1">
                {ficha.profile.links.map((l) => (
                  <span key={l.type} className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border ${l.state === 'VINCULADO' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    <Building2 className="w-3 h-3" /> {l.type}: {l.state === 'VINCULADO' ? `${l.items.length} conta(s)` : 'sem conta'}
                  </span>
                ))}
                {ficha.people.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border bg-slate-50 border-slate-200 text-slate-600">
                    Equipe: {ficha.people.map((p) => p.name).join(', ')}
                  </span>
                )}
              </div>
            </div>

            {/* Abas */}
            <div className="px-6 flex gap-1 border-b border-slate-200">
              <Tab icon={FileText} label={`Anotações (${openNotes.length})`} active={tab === 'notes'} onClick={() => setTab('notes')} />
              <Tab icon={Video} label={`Demandas (${openDemands.length})`} active={tab === 'demands'} onClick={() => setTab('demands')} />
              <Tab icon={CalendarClock} label={`Reuniões (${ficha.meetings.length})`} active={tab === 'meetings'} onClick={() => setTab('meetings')} />
              <Tab icon={History} label="Histórico" active={tab === 'history'} onClick={() => setTab('history')} />
            </div>

            <div className="p-6 space-y-3">
              {tab === 'notes' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-700">Anotações abertas</h3>
                    <button onClick={() => setShowNoteForm((v) => !v)} className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800"><Plus className="w-3.5 h-3.5" /> Nova</button>
                  </div>
                  {showNoteForm && <NoteForm clientId={clientId} people={people} onDone={() => { setShowNoteForm(false); refresh() }} />}
                  {openNotes.length === 0 && <p className="text-sm text-slate-400">Nenhuma anotação aberta.</p>}
                  {openNotes.map((n) => (
                    <ItemCard
                      key={n.id} title={n.title} text={n.text} priority={n.priority} status={n.status}
                      dueDate={n.dueDate} assignee={n.assignee} extra={n.author ? `por ${n.author}` : null}
                      busy={busy}
                      onStart={n.status === 'PENDING' ? () => itemAction('notes', n.id, 'start') : undefined}
                      onResolve={() => itemAction('notes', n.id, 'resolve')}
                    />
                  ))}
                  {doneNotes.length > 0 && <Resolved items={doneNotes.map((n) => ({ id: n.id, title: n.title, comment: n.resolveComment, at: n.resolvedAt }))} />}
                </>
              )}

              {tab === 'demands' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-700">Demandas abertas</h3>
                    <button onClick={() => setShowDemandForm((v) => !v)} className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800"><Plus className="w-3.5 h-3.5" /> Nova</button>
                  </div>
                  {showDemandForm && <DemandForm clientId={clientId} people={people} onDone={() => { setShowDemandForm(false); refresh() }} />}
                  {openDemands.length === 0 && <p className="text-sm text-slate-400">Nenhuma demanda aberta.</p>}
                  {openDemands.map((d) => (
                    <ItemCard
                      key={d.id} title={d.title} text={d.text} priority={d.priority} status={d.status}
                      dueDate={d.dueDate} assignee={d.assignee}
                      extra={d.videos.length ? `${d.videos.length} arquivo(s)` : null}
                      busy={busy}
                      onStart={d.status === 'PENDING' ? () => itemAction('demands', d.id, 'start') : undefined}
                      onResolve={() => itemAction('demands', d.id, 'resolve')}
                    />
                  ))}
                  {doneDemands.length > 0 && <Resolved items={doneDemands.map((d) => ({ id: d.id, title: d.title, comment: d.campaign || d.resolveComment, at: d.resolvedAt }))} />}
                </>
              )}

              {tab === 'meetings' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-700">Reuniões / follow-ups</h3>
                    <button onClick={registerMeeting} disabled={busy} className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800"><Plus className="w-3.5 h-3.5" /> Registrar</button>
                  </div>
                  {ficha.meetings.length === 0 && <p className="text-sm text-slate-400">Nenhuma reunião registrada.</p>}
                  {ficha.meetings.map((m) => (
                    <div key={m.id} className="bg-white rounded-lg border border-slate-200 p-3">
                      <p className="text-sm font-medium text-slate-700">{fmtDateTime(m.date)}</p>
                      {m.notes && <p className="text-sm text-slate-500 mt-1 whitespace-pre-wrap">{m.notes}</p>}
                    </div>
                  ))}
                </>
              )}

              {tab === 'history' && (
                <>
                  <h3 className="text-sm font-semibold text-slate-700">Histórico de status</h3>
                  {ficha.history.length === 0 && <p className="text-sm text-slate-400">Sem histórico.</p>}
                  {ficha.history.map((h, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${STATUS_COLORS[h.status]}`}>{h.label}</span>
                      <span className="text-slate-400">{fmtDateTime(h.at)}{h.by ? ` · ${h.by}` : ''}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-700">{value || '—'}</p>
    </div>
  )
}

function Tab({ icon: Icon, label, active, onClick }: { icon: any; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px ${active ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  )
}

function ItemCard({ title, text, priority, status, dueDate, assignee, extra, busy, onStart, onResolve }: {
  title: string; text: string | null; priority: Priority; status: ItemStatus; dueDate: string | null
  assignee: Assignee | null; extra: string | null; busy: boolean; onStart?: () => void; onResolve: () => void
}) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800">{title}</p>
          {text && <p className="text-sm text-slate-500 mt-1 whitespace-pre-wrap line-clamp-4">{text}</p>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onStart && (
            <button onClick={onStart} disabled={busy} title="Iniciar" className="p-1.5 rounded-md text-amber-600 hover:bg-amber-50"><Play className="w-4 h-4" /></button>
          )}
          <button onClick={onResolve} disabled={busy} title="Resolver" className="p-1.5 rounded-md text-green-600 hover:bg-green-50"><Check className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
        <span className={`px-1.5 py-0.5 rounded border ${PRIORITY_COLORS[priority]}`}>{PRIORITY_LABELS[priority]}</span>
        {status === 'IN_PROGRESS' && <span className="px-1.5 py-0.5 rounded border bg-amber-50 border-amber-200 text-amber-700">{ITEM_STATUS_LABELS[status]}</span>}
        {assignee && <span className="text-slate-500">→ {assignee.name}</span>}
        {dueDate && <span className="text-slate-400">prazo {fmtDate(dueDate)}</span>}
        {extra && <span className="text-slate-400">{extra}</span>}
      </div>
    </div>
  )
}

function Resolved({ items }: { items: { id: string; title: string; comment: string | null; at: string | null }[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="pt-2">
      <button onClick={() => setOpen((v) => !v)} className="text-xs text-slate-400 hover:text-slate-600">
        {open ? 'Ocultar' : 'Ver'} resolvidas ({items.length})
      </button>
      {open && (
        <div className="space-y-2 mt-2">
          {items.map((it) => (
            <div key={it.id} className="bg-slate-100 rounded-lg p-2.5">
              <p className="text-sm text-slate-600 line-through">{it.title}</p>
              {it.comment && <p className="text-xs text-slate-500 mt-0.5">✓ {it.comment}</p>}
              <p className="text-[11px] text-slate-400 mt-0.5">{fmtDateTime(it.at)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function NoteForm({ clientId, people, onDone }: { clientId: string; people: Assignee[]; onDone: () => void }) {
  return <ItemForm kind="note" clientId={clientId} people={people} onDone={onDone} />
}
function DemandForm({ clientId, people, onDone }: { clientId: string; people: Assignee[]; onDone: () => void }) {
  return <ItemForm kind="demand" clientId={clientId} people={people} onDone={onDone} />
}

interface ProfileValues {
  squadId: string; category: string; adminName: string
  cplTarget: number | null; budget: number | null; balanceLimit: number | null
  endDate: string | null; notionUrl: string; driveFolderUrl: string
}

function ProfileForm({ clientId, squads, current, onDone }: { clientId: string; squads: { id: string; name: string }[]; current: ProfileValues; onDone: () => void }) {
  const [v, setV] = useState<ProfileValues>(current)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (patch: Partial<ProfileValues>) => setV((p) => ({ ...p, ...patch }))
  const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

  async function save() {
    setSaving(true); setErr(null)
    try {
      const body = {
        squadId: v.squadId || null,
        category: v.category || null,
        adminName: v.adminName || null,
        cplTarget: v.cplTarget,
        budget: v.budget,
        balanceLimit: v.balanceLimit,
        endDate: v.endDate ? new Date(v.endDate.slice(0, 10) + 'T12:00:00').toISOString() : null,
        notionUrl: v.notionUrl || null,
        driveFolderUrl: v.driveFolderUrl || null,
      }
      const r = await fetch(`/api/squads/clients/${clientId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      onDone()
    } catch (e) { setErr(errorMessage(e)) } finally { setSaving(false) }
  }

  const input = 'px-2.5 py-1.5 rounded-md border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full'
  return (
    <div className="bg-white rounded-lg border border-indigo-200 p-3 grid grid-cols-2 gap-2">
      <label className="text-xs text-slate-500">Squad
        <select value={v.squadId} onChange={(e) => set({ squadId: e.target.value })} className={input}>
          <option value="">Sem squad</option>
          {squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="text-xs text-slate-500">Categoria
        <input value={v.category} onChange={(e) => set({ category: e.target.value })} className={input} />
      </label>
      <label className="text-xs text-slate-500">Gestor
        <input value={v.adminName} onChange={(e) => set({ adminName: e.target.value })} className={input} />
      </label>
      <label className="text-xs text-slate-500">Meta de CPL (R$)
        <input value={v.cplTarget ?? ''} onChange={(e) => set({ cplTarget: numOrNull(e.target.value) })} className={input} inputMode="decimal" />
      </label>
      <label className="text-xs text-slate-500">Orçamento (R$)
        <input value={v.budget ?? ''} onChange={(e) => set({ budget: numOrNull(e.target.value) })} className={input} inputMode="decimal" />
      </label>
      <label className="text-xs text-slate-500">Limite de saldo (R$)
        <input value={v.balanceLimit ?? ''} onChange={(e) => set({ balanceLimit: numOrNull(e.target.value) })} className={input} inputMode="decimal" />
      </label>
      <label className="text-xs text-slate-500">Fim do contrato
        <input type="date" value={v.endDate ? v.endDate.slice(0, 10) : ''} onChange={(e) => set({ endDate: e.target.value || null })} className={input} />
      </label>
      <label className="text-xs text-slate-500">Link do Notion
        <input value={v.notionUrl} onChange={(e) => set({ notionUrl: e.target.value })} className={input} placeholder="https://" />
      </label>
      <label className="text-xs text-slate-500 col-span-2">Pasta do Drive
        <input value={v.driveFolderUrl} onChange={(e) => set({ driveFolderUrl: e.target.value })} className={input} placeholder="https://" />
      </label>
      {err && <p className="text-xs text-red-600 col-span-2">{err}</p>}
      <div className="col-span-2 flex justify-end">
        <button onClick={save} disabled={saving} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-indigo-600 text-white text-sm hover:bg-indigo-700">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Salvar perfil
        </button>
      </div>
    </div>
  )
}

function ItemForm({ kind, clientId, people, onDone }: { kind: 'note' | 'demand'; clientId: string; people: Assignee[]; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [priority, setPriority] = useState<Priority>('NORMAL')
  const [assigneeId, setAssigneeId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    if (!title.trim()) { setErr('Título obrigatório'); return }
    setSaving(true); setErr(null)
    try {
      const body: any = {
        title, text, priority,
        assigneeId: assigneeId || null,
        dueDate: dueDate ? new Date(dueDate + 'T12:00:00').toISOString() : null,
      }
      const url = kind === 'note' ? `/api/squads/clients/${clientId}/notes` : '/api/squads/demands'
      if (kind === 'demand') body.clientId = clientId
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      onDone()
    } catch (e) { setErr(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <div className="bg-white rounded-lg border border-indigo-200 p-3 space-y-2">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título" className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'note' ? 'Texto da anotação' : 'Observações para o gestor'} rows={3} className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      <div className="flex flex-wrap gap-2">
        <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="px-2 py-1.5 rounded-md border border-slate-200 text-sm">
          {(['LOW', 'NORMAL', 'HIGH', 'CRITICAL'] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
        </select>
        <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className="px-2 py-1.5 rounded-md border border-slate-200 text-sm">
          <option value="">Sem responsável</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-2 py-1.5 rounded-md border border-slate-200 text-sm" />
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={submit} disabled={saving} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-indigo-600 text-white text-sm hover:bg-indigo-700">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Salvar
        </button>
      </div>
    </div>
  )
}
