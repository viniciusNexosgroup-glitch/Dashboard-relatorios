'use client'

import { useEffect, useState, useCallback, Fragment } from 'react'
import {
  X, Loader2, Check, Play, Plus, ChevronRight, ChevronLeft, ChevronDown,
  CalendarClock, Link2, Upload,
} from 'lucide-react'
import {
  STATUS_ORDER, STATUS_LABELS, STATUS_COLORS, STATUS_EMPTY_COLOR,
  PRIORITY_LABELS, ITEM_STATUS_LABELS, HEALTH, healthFromMeeting, daysSince,
} from '@/lib/squads'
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
interface Squad { id: string; name: string }

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')

const STEPS = ['Dados gerais', 'Vídeos', 'Anotações', 'Histórico', 'Acompanhamentos']

export function ClientFicha({ clientId, onClose, onChanged }: { clientId: string; onClose: () => void; onChanged: () => void }) {
  const [ficha, setFicha] = useState<Ficha | null>(null)
  const [people, setPeople] = useState<Assignee[]>([])
  const [squads, setSquads] = useState<Squad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [f, p, s] = await Promise.all([
        fetch(`/api/squads/clients/${clientId}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/squads/people', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
        fetch('/api/squads/teams', { cache: 'no-store' }).then((r) => r.json()).catch(() => []),
      ])
      if (f.error) throw new Error(f.error)
      setFicha(f); setPeople(Array.isArray(p) ? p : []); setSquads(Array.isArray(s) ? s : [])
    } catch (e) { setError(errorMessage(e)) } finally { setLoading(false) }
  }, [clientId])

  useEffect(() => { load() }, [load])
  const refresh = async () => { await load(); onChanged() }

  async function patch(body: Record<string, unknown>) {
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/clients/${clientId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  async function itemAction(kind: 'notes' | 'demands', id: string, action: 'start' | 'resolve') {
    let comment: string | undefined, campaign: string | undefined
    if (action === 'resolve') {
      comment = window.prompt('Comentário de resolução (opcional):') || ''
      if (kind === 'demands') campaign = window.prompt('Campanha › Conjunto onde subiu (opcional):') || ''
    }
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/${kind}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, comment, campaign }) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  async function registerMeeting() {
    const notes = window.prompt('Resumo / anotações da reunião (opcional):') || ''
    setBusy(true)
    try {
      const r = await fetch(`/api/squads/clients/${clientId}/meetings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      await refresh()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const lastMeeting = ficha?.meetings[0]?.date ?? null
  const openNotesCount = ficha?.notes.filter((n) => n.status !== 'RESOLVED').length ?? 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-4xl bg-gray-50 h-full overflow-y-auto shadow-xl flex flex-col">
        {loading ? (
          <div className="flex items-center justify-center h-full text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
        ) : !ficha ? (
          <div className="p-6">
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            <p className="text-red-600 mt-4">{error || 'Erro ao carregar ficha.'}</p>
          </div>
        ) : (
          <>
            {/* Cabeçalho */}
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 pt-4 z-10">
              <div className="flex items-start justify-between">
                <h2 className="text-xl font-bold text-gray-900">{ficha.name}</h2>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex items-center gap-3 mt-2 text-sm">
                <select
                  value={ficha.status ?? ''} disabled={busy}
                  onChange={(e) => patch({ status: e.target.value })}
                  className={`px-1.5 py-1 rounded text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500 ${ficha.status ? STATUS_COLORS[ficha.status] : STATUS_EMPTY_COLOR}`}
                >
                  <option value="" disabled>Definir status</option>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                </select>
                <HealthBadge lastMeeting={lastMeeting} />
                {ficha.squad && <span className="text-gray-400">|</span>}
                {ficha.squad && <span className="text-gray-600">{ficha.squad.name}</span>}
                {busy && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
              </div>

              {/* Passos */}
              <div className="flex items-center gap-1 mt-4 overflow-x-auto">
                {STEPS.map((label, i) => {
                  const on = step === i
                  const badge = i === 2 && openNotesCount ? ` (${openNotesCount})` : ''
                  return (
                    <Fragment key={label}>
                      <button
                        onClick={() => setStep(i)}
                        className={`inline-flex items-center gap-1.5 px-1 pb-2.5 -mb-px border-b-2 whitespace-nowrap text-sm ${on ? 'border-brand-400 text-gray-900 font-semibold' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
                      >
                        <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-xs ${on ? 'bg-brand-400 text-ink-950' : 'bg-gray-100 text-gray-500'}`}>{i + 1}</span>
                        {label}{badge}
                      </button>
                      {i < STEPS.length - 1 && <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />}
                    </Fragment>
                  )
                })}
              </div>
            </div>

            {error && <div className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

            <div className="flex-1 p-6">
              {step === 0 && <DadosGerais ficha={ficha} squads={squads} lastMeeting={lastMeeting} busy={busy} onPatch={patch} onOpenMeetings={() => setStep(4)} />}
              {step === 1 && <VideosTab ficha={ficha} people={people} busy={busy} onAction={itemAction} onDone={refresh} />}
              {step === 2 && <AnotacoesTab ficha={ficha} people={people} busy={busy} onAction={itemAction} onDone={refresh} />}
              {step === 3 && <HistoricoTab ficha={ficha} />}
              {step === 4 && <AcompanhamentosTab ficha={ficha} lastMeeting={lastMeeting} busy={busy} onRegister={registerMeeting} />}
            </div>

            {/* Rodapé de navegação */}
            <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-3 flex items-center justify-between text-sm">
              <button disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} className="inline-flex items-center gap-1 text-gray-600 disabled:text-gray-300">
                <ChevronLeft className="w-4 h-4" /> {step > 0 ? STEPS[step - 1] : ''}
              </button>
              <span className="text-gray-400">Seção {step + 1} de {STEPS.length}</span>
              <button disabled={step === STEPS.length - 1} onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} className="inline-flex items-center gap-1 text-gray-600 disabled:text-gray-300">
                {step < STEPS.length - 1 ? STEPS[step + 1] : ''} <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function HealthBadge({ lastMeeting }: { lastMeeting: string | null }) {
  const h = healthFromMeeting(lastMeeting)
  return (
    <span className="inline-flex items-center gap-1.5 text-gray-700">
      <span className={`w-2.5 h-2.5 rounded-full ${HEALTH[h].dot}`} />{HEALTH[h].label}
    </span>
  )
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="bg-white rounded-xl border border-gray-200 mb-4">
      <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-2 px-4 py-3 text-sm font-semibold text-gray-800">
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />{title}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 py-1.5 text-sm">
      <span className="w-40 shrink-0 text-gray-500">{label}</span>
      <div className="flex-1 text-gray-800">{children}</div>
    </div>
  )
}

const inputCls = 'px-2.5 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500'

function DadosGerais({ ficha, squads, lastMeeting, busy, onPatch, onOpenMeetings }: {
  ficha: Ficha; squads: Squad[]; lastMeeting: string | null; busy: boolean
  onPatch: (b: Record<string, unknown>) => void; onOpenMeetings: () => void
}) {
  const p = ficha.profile
  const [v, setV] = useState({
    squadId: ficha.squad?.id ?? '', category: p.category ?? '', adminName: p.admin ?? '',
    budget: p.budget, cplTarget: p.cplTarget, balanceLimit: p.balanceLimit,
    endDate: p.endDate, notionUrl: p.notion ?? '', driveFolderUrl: p.folderUrl ?? '',
  })
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }))
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))
  const dias = daysSince(lastMeeting)

  function save() {
    onPatch({
      squadId: v.squadId || null, category: v.category || null, adminName: v.adminName || null,
      budget: v.budget, cplTarget: v.cplTarget, balanceLimit: v.balanceLimit,
      endDate: v.endDate ? new Date(v.endDate.slice(0, 10) + 'T12:00:00').toISOString() : null,
      notionUrl: v.notionUrl || null, driveFolderUrl: v.driveFolderUrl || null,
    })
  }

  return (
    <div>
      <h3 className="text-lg font-bold text-gray-900 mb-3">Dados gerais</h3>

      <Section title="Situação e equipe">
        <Row label="Saúde do cliente"><HealthBadge lastMeeting={lastMeeting} /></Row>
        <Row label="Squad">
          <select value={v.squadId} onChange={(e) => { set({ squadId: e.target.value }); onPatch({ squadId: e.target.value || null }) }} className={inputCls}>
            <option value="">Sem squad</option>
            {squads.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Row>
        <Row label="Última reunião">
          <span className="inline-flex items-center gap-2">
            {fmtDate(lastMeeting)}{dias != null && <span className="text-gray-400">há {dias} dias</span>}
            <button onClick={onOpenMeetings} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border border-gray-200 text-gray-600 hover:bg-gray-100"><CalendarClock className="w-3.5 h-3.5" /> Abrir</button>
          </span>
        </Row>
      </Section>

      <Section title="Identificação">
        <Row label="Categoria"><input value={v.category} onChange={(e) => set({ category: e.target.value })} className={`${inputCls} w-full`} placeholder="—" /></Row>
        <Row label="Responsável (gestor)"><input value={v.adminName} onChange={(e) => set({ adminName: e.target.value })} className={`${inputCls} w-full`} placeholder="—" /></Row>
      </Section>

      <Section title="Investimento">
        <Row label="Verba mensal do cliente"><span className="inline-flex items-center gap-1.5"><span className="text-gray-400">R$</span><input value={v.budget ?? ''} onChange={(e) => set({ budget: num(e.target.value) })} inputMode="decimal" placeholder="0,00" className={`${inputCls} w-40`} /></span></Row>
        <Row label="Meta de custo por lead">
          <div>
            <span className="inline-flex items-center gap-1.5"><span className="text-gray-400">R$</span><input value={v.cplTarget ?? ''} onChange={(e) => set({ cplTarget: num(e.target.value) })} inputMode="decimal" placeholder="0,00" className={`${inputCls} w-40`} /></span>
            <p className="text-xs text-gray-400 mt-1">Usada na Central de Operações. Vazio = limite geral.</p>
          </div>
        </Row>
        <Row label="Alerta de saldo mínimo">
          <div>
            <span className="inline-flex items-center gap-1.5"><span className="text-gray-400">R$</span><input value={v.balanceLimit ?? ''} onChange={(e) => set({ balanceLimit: num(e.target.value) })} inputMode="decimal" placeholder="0,00" className={`${inputCls} w-40`} /></span>
            <p className="text-xs text-gray-400 mt-1">Avisa uma vez quando o saldo fica abaixo deste valor.</p>
          </div>
        </Row>
        <Row label="Fim do contrato"><input type="date" value={v.endDate ? v.endDate.slice(0, 10) : ''} onChange={(e) => set({ endDate: e.target.value || null })} className={inputCls} /></Row>
      </Section>

      <Section title="Contas e grupos vinculados">
        <div className="flex flex-wrap gap-2">
          {ficha.profile.links.map((l) => (
            <span key={l.type} className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md border ${l.state === 'VINCULADO' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-gray-50 border-gray-200 text-gray-400'}`}>
              <Link2 className="w-3 h-3" /> {l.type}: {l.state === 'VINCULADO' ? `${l.items.length} conta(s)` : 'sem conta'}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <label className="text-xs text-gray-500">Link do Notion<input value={v.notionUrl} onChange={(e) => set({ notionUrl: e.target.value })} placeholder="https://" className={`${inputCls} w-full mt-1`} /></label>
          <label className="text-xs text-gray-500">Pasta do Drive<input value={v.driveFolderUrl} onChange={(e) => set({ driveFolderUrl: e.target.value })} placeholder="https://" className={`${inputCls} w-full mt-1`} /></label>
        </div>
      </Section>

      <div className="flex justify-end">
        <button onClick={save} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-400 text-ink-950 text-sm font-medium hover:bg-brand-300">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Salvar alterações
        </button>
      </div>
    </div>
  )
}

function Cards({ items }: { items: { label: string; value: number; tone: 'amber' | 'blue' | 'green' }[] }) {
  const tones: Record<string, string> = {
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
    blue: 'border-blue-200 bg-blue-50 text-blue-700',
    green: 'border-green-200 bg-green-50 text-green-700',
  }
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
      {items.map((c) => (
        <div key={c.label} className={`rounded-xl border p-4 ${tones[c.tone]}`}>
          <p className="text-sm font-medium">{c.label}</p>
          <p className="text-3xl font-bold mt-1">{c.value}</p>
        </div>
      ))}
    </div>
  )
}

function VideosTab({ ficha, people, busy, onAction, onDone }: {
  ficha: Ficha; people: Assignee[]; busy: boolean
  onAction: (k: 'demands', id: string, a: 'start' | 'resolve') => void; onDone: () => void
}) {
  const [sub, setSub] = useState<ItemStatus>('PENDING')
  const byStatus = (s: ItemStatus) => ficha.demands.filter((d) => d.status === s)
  const list = byStatus(sub)
  return (
    <div>
      <h3 className="text-lg font-bold text-gray-900 mb-3">Vídeos e imagens</h3>
      <Cards items={[
        { label: 'Pendentes', value: byStatus('PENDING').length, tone: 'amber' },
        { label: 'Em andamento', value: byStatus('IN_PROGRESS').length, tone: 'blue' },
        { label: 'Resolvidos', value: byStatus('RESOLVED').length, tone: 'green' },
      ]} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SubTabs value={sub} onChange={setSub} counts={{ PENDING: byStatus('PENDING').length, IN_PROGRESS: byStatus('IN_PROGRESS').length, RESOLVED: byStatus('RESOLVED').length }} />
          <div className="space-y-3 mt-3">
            {list.length === 0 && <p className="text-sm text-gray-400 text-center py-8">Nenhum vídeo ou imagem {sub === 'PENDING' ? 'pendente' : sub === 'IN_PROGRESS' ? 'em andamento' : 'resolvido'}.</p>}
            {list.map((d) => (
              <ItemCard key={d.id} title={d.title} text={d.text} priority={d.priority} status={d.status} dueDate={d.dueDate} assignee={d.assignee} author={null}
                extra={d.campaign || (d.videos.length ? `${d.videos.length} arquivo(s)` : null)} busy={busy}
                onStart={d.status === 'PENDING' ? () => onAction('demands', d.id, 'start') : undefined}
                onResolve={d.status !== 'RESOLVED' ? () => onAction('demands', d.id, 'resolve') : undefined} />
            ))}
          </div>
        </div>
        <ItemForm kind="demand" clientId={ficha.id} people={people} onDone={onDone} title="Nova demanda de vídeo ou imagem" withUpload />
      </div>
    </div>
  )
}

function AnotacoesTab({ ficha, people, busy, onAction, onDone }: {
  ficha: Ficha; people: Assignee[]; busy: boolean
  onAction: (k: 'notes', id: string, a: 'start' | 'resolve') => void; onDone: () => void
}) {
  const [sub, setSub] = useState<ItemStatus>('PENDING')
  const byStatus = (s: ItemStatus) => ficha.notes.filter((n) => n.status === s)
  const list = byStatus(sub)
  return (
    <div>
      <h3 className="text-lg font-bold text-gray-900 mb-3">Anotações</h3>
      <Cards items={[
        { label: 'Pendentes', value: byStatus('PENDING').length, tone: 'amber' },
        { label: 'Em andamento', value: byStatus('IN_PROGRESS').length, tone: 'blue' },
      ]} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SubTabs value={sub} onChange={setSub} counts={{ PENDING: byStatus('PENDING').length, IN_PROGRESS: byStatus('IN_PROGRESS').length, RESOLVED: byStatus('RESOLVED').length }} hideResolved />
          <div className="space-y-3 mt-3">
            {list.length === 0 && <p className="text-sm text-gray-400 text-center py-8">Nenhuma anotação {sub === 'PENDING' ? 'pendente' : 'em andamento'}.</p>}
            {list.map((n) => (
              <ItemCard key={n.id} title={n.title} text={n.text} priority={n.priority} status={n.status} dueDate={n.dueDate} assignee={n.assignee} author={n.author}
                extra={null} busy={busy}
                onStart={n.status === 'PENDING' ? () => onAction('notes', n.id, 'start') : undefined}
                onResolve={n.status !== 'RESOLVED' ? () => onAction('notes', n.id, 'resolve') : undefined} />
            ))}
          </div>
        </div>
        <ItemForm kind="note" clientId={ficha.id} people={people} onDone={onDone} title="Nova anotação" />
      </div>
    </div>
  )
}

function HistoricoTab({ ficha }: { ficha: Ficha }) {
  const doneNotes = ficha.notes.filter((n) => n.status === 'RESOLVED')
  const doneDemands = ficha.demands.filter((d) => d.status === 'RESOLVED')
  return (
    <div>
      <h3 className="text-lg font-bold text-gray-900 mb-3">Histórico</h3>
      <Section title={`Anotações resolvidas (${doneNotes.length})`} defaultOpen={doneNotes.length > 0}>
        {doneNotes.length === 0 ? <p className="text-sm text-gray-400">Nenhuma.</p> : doneNotes.map((n) => (
          <div key={n.id} className="py-2 border-b border-gray-100 last:border-b-0">
            <p className="text-sm text-gray-700 line-through">{n.title}</p>
            {n.resolveComment && <p className="text-xs text-gray-500 mt-0.5">✓ {n.resolveComment}</p>}
            <p className="text-[11px] text-gray-400 mt-0.5">{fmtDateTime(n.resolvedAt)}</p>
          </div>
        ))}
      </Section>
      <Section title={`Vídeos e imagens resolvidos (${doneDemands.length})`} defaultOpen={doneDemands.length > 0}>
        {doneDemands.length === 0 ? <p className="text-sm text-gray-400">Nenhum.</p> : doneDemands.map((d) => (
          <div key={d.id} className="py-2 border-b border-gray-100 last:border-b-0">
            <p className="text-sm text-gray-700 line-through">{d.title}</p>
            {(d.campaign || d.resolveComment) && <p className="text-xs text-gray-500 mt-0.5">✓ {d.campaign || d.resolveComment}</p>}
            <p className="text-[11px] text-gray-400 mt-0.5">{fmtDateTime(d.resolvedAt)}</p>
          </div>
        ))}
      </Section>
      <Section title="Histórico de status">
        {ficha.history.length === 0 ? <p className="text-sm text-gray-400">Sem histórico.</p> : (
          <div className="space-y-2">
            {ficha.history.map((h, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded ${STATUS_COLORS[h.status]}`}>{h.label}</span>
                <span className="text-gray-400">{fmtDateTime(h.at)}{h.by ? ` · ${h.by}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

function AcompanhamentosTab({ ficha, lastMeeting, busy, onRegister }: { ficha: Ficha; lastMeeting: string | null; busy: boolean; onRegister: () => void }) {
  const dias = daysSince(lastMeeting)
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-bold text-gray-900">Acompanhamentos</h3>
        <button onClick={onRegister} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-400 text-ink-950 text-sm font-medium hover:bg-brand-300">
          <Plus className="w-4 h-4" /> Registrar reunião
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-sm font-semibold text-gray-700 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-gray-400" /> Última reunião</p>
          <p className="text-sm text-gray-800 mt-2">{fmtDate(lastMeeting)} {dias != null && <span className="text-gray-400">· há {dias} dias</span>}</p>
          <div className="mt-1"><HealthBadge lastMeeting={lastMeeting} /></div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
          <p className="text-sm font-semibold text-blue-700 flex items-center gap-2"><CalendarClock className="w-4 h-4" /> Próxima data</p>
          <p className="text-sm text-blue-800/70 mt-2">Nada marcado.</p>
        </div>
      </div>
      <h4 className="text-sm font-semibold text-gray-700 mb-2">Reuniões ({ficha.meetings.length})</h4>
      {ficha.meetings.length === 0 ? <p className="text-sm text-gray-400 text-center py-6">Nenhuma reunião registrada.</p> : (
        <div className="space-y-2">
          {ficha.meetings.map((m) => (
            <div key={m.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <p className="text-sm font-medium text-gray-700">{fmtDateTime(m.date)}</p>
              {m.notes && <p className="text-sm text-gray-500 mt-1 whitespace-pre-wrap">{m.notes}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SubTabs({ value, onChange, counts, hideResolved }: {
  value: ItemStatus; onChange: (s: ItemStatus) => void; counts: Record<ItemStatus, number>; hideResolved?: boolean
}) {
  const tabs: ItemStatus[] = hideResolved ? ['PENDING', 'IN_PROGRESS'] : ['PENDING', 'IN_PROGRESS', 'RESOLVED']
  return (
    <div className="flex gap-2 border-b border-gray-200">
      {tabs.map((t) => (
        <button key={t} onClick={() => onChange(t)} className={`px-3 py-2 text-sm border-b-2 -mb-px ${value === t ? 'border-brand-400 text-gray-900 font-semibold' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
          {ITEM_STATUS_LABELS[t]} ({counts[t]})
        </button>
      ))}
    </div>
  )
}

function ItemCard({ title, text, priority, status, dueDate, assignee, author, extra, busy, onStart, onResolve }: {
  title: string; text: string | null; priority: Priority; status: ItemStatus; dueDate: string | null
  assignee: Assignee | null; author: string | null; extra: string | null; busy: boolean
  onStart?: () => void; onResolve?: () => void
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-gray-800">{title}</p>
        <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full ${status === 'PENDING' ? 'bg-amber-100 text-amber-700' : status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>{ITEM_STATUS_LABELS[status]}</span>
      </div>
      <p className="text-xs text-gray-400 mt-1">
        {author && `Por ${author}`}{assignee && ` · Para ${assignee.name}`}{dueDate && ` · Prazo ${fmtDate(dueDate)}`}
      </p>
      {text && <p className="text-sm text-gray-600 mt-2 whitespace-pre-wrap break-words">{text}</p>}
      {extra && <p className="text-xs text-gray-400 mt-1">{extra}</p>}
      {(onStart || onResolve) && (
        <div className="flex items-center gap-2 mt-3">
          {onResolve && <button onClick={onResolve} disabled={busy} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-green-200 text-green-700 hover:bg-green-50"><Check className="w-3.5 h-3.5" /> Marcar resolvida</button>}
          {onStart && <button onClick={onStart} disabled={busy} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50"><Play className="w-3.5 h-3.5" /> Iniciar</button>}
          <span className="text-xs text-gray-400">{PRIORITY_LABELS[priority]}</span>
        </div>
      )}
    </div>
  )
}

function ItemForm({ kind, clientId, people, onDone, title, withUpload }: {
  kind: 'note' | 'demand'; clientId: string; people: Assignee[]; onDone: () => void; title: string; withUpload?: boolean
}) {
  const [t, setT] = useState('')
  const [text, setText] = useState('')
  const [priority, setPriority] = useState<Priority>('NORMAL')
  const [assigneeId, setAssigneeId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    if (!t.trim()) { setErr('Título obrigatório'); return }
    setSaving(true); setErr(null)
    try {
      const body: Record<string, unknown> = { title: t, text, priority, assigneeId: assigneeId || null, dueDate: dueDate ? new Date(dueDate + 'T12:00:00').toISOString() : null }
      const url = kind === 'note' ? `/api/squads/clients/${clientId}/notes` : '/api/squads/demands'
      if (kind === 'demand') body.clientId = clientId
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json()).error || 'Erro')
      setT(''); setText(''); setPriority('NORMAL'); setAssigneeId(''); setDueDate('')
      onDone()
    } catch (e) { setErr(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 h-fit">
      <h4 className="text-sm font-semibold text-gray-800 mb-3">{title}</h4>
      {withUpload && (
        <div className="border-2 border-dashed border-gray-200 rounded-lg p-4 text-center mb-3">
          <Upload className="w-5 h-5 text-gray-400 mx-auto" />
          <p className="text-xs text-gray-500 mt-1">Anexe o link do Drive ou do Instagram nas observações</p>
        </div>
      )}
      <label className="text-xs text-gray-500">{kind === 'note' ? 'Título' : 'Título da demanda'}
        <input value={t} onChange={(e) => setT(e.target.value)} className={`${inputCls} w-full mt-1`} placeholder={kind === 'note' ? '' : 'Ex.: Oferta de fevereiro'} />
      </label>
      <label className="text-xs text-gray-500 block mt-2">{kind === 'note' ? 'Descrição' : 'Observações para o gestor'}
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={`${inputCls} w-full mt-1`} placeholder={kind === 'note' ? 'O que precisa ser feito' : 'Direcionamento de uso, campanha, ajustes, etc.'} />
      </label>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <label className="text-xs text-gray-500">Responsável
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={`${inputCls} w-full mt-1`}>
            <option value="">Ninguém</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-500">Prioridade
          <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={`${inputCls} w-full mt-1`}>
            {(['LOW', 'NORMAL', 'HIGH', 'CRITICAL'] as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </select>
        </label>
      </div>
      <label className="text-xs text-gray-500 block mt-2">Prazo
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={`${inputCls} w-full mt-1`} />
      </label>
      {err && <p className="text-xs text-red-600 mt-2">{err}</p>}
      <button onClick={submit} disabled={saving} className="w-full mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-brand-400 text-ink-950 text-sm font-medium hover:bg-brand-300">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {kind === 'note' ? 'Salvar anotação' : 'Enviar demanda'}
      </button>
      <p className="text-[11px] text-gray-400 mt-2">Depois de {kind === 'note' ? 'salva' : 'enviada'}, não pode ser apagada.</p>
    </div>
  )
}
