// Agrega os dados operacionais para a Central de Operações (server-only).
import { prisma } from '@/lib/prisma'
import { computeClientMetrics } from '@/lib/metrics'
import { CRITICAL_STATUSES, STATUS_LABELS } from '@/lib/squads'

const SEM_REUNIAO_DIAS = 21
const SALDO_PADRAO = 20 // limite de saldo (R$) quando o cliente não define um

export interface CentralItem {
  clientId: string
  name: string
  squadId: string | null
  category: string | null
  detail?: string
  days?: number
}

export async function getCentralData() {
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const semReuniaoLimite = new Date(now.getTime() - SEM_REUNIAO_DIAS * 86400000)
  const last7Start = new Date(now.getTime() - 7 * 86400000)

  const [squads, people, clients, openNotes, openDemands, resolvedNotesToday, resolvedDemandsToday, waitingGroups] =
    await Promise.all([
      prisma.squad.findMany({ orderBy: { name: 'asc' } }),
      prisma.person.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      prisma.client.findMany({
        where: { active: true },
        select: {
          id: true, name: true, squadId: true, category: true, status: true,
          cplTarget: true, balanceLimit: true, lastMeetingAt: true,
          adAccounts: { where: { active: true }, select: { platform: true, accountName: true, balance: true, accountStatus: true, fundingDisplay: true } },
        },
      }),
      prisma.clientNote.findMany({
        where: { status: { not: 'RESOLVED' } },
        select: { id: true, clientId: true, title: true, priority: true, dueDate: true, assigneeId: true },
      }),
      prisma.demand.findMany({
        where: { status: { not: 'RESOLVED' } },
        select: { id: true, clientId: true, title: true, priority: true, dueDate: true, assigneeId: true },
      }),
      prisma.clientNote.count({ where: { status: 'RESOLVED', resolvedAt: { gte: startToday } } }),
      prisma.demand.count({ where: { status: 'RESOLVED', resolvedAt: { gte: startToday } } }),
      prisma.whatsappGroupState.findMany({
        where: { waitingSince: { not: null }, OR: [{ alertSilencedUntil: null }, { alertSilencedUntil: { lt: now } }] },
        select: { clientId: true, waitingSince: true },
      }),
    ])

  const clientMap = new Map(clients.map((c) => [c.id, c]))
  const byClient = (id: string) => clientMap.get(id)

  const openItems = [
    ...openNotes.map((n) => ({ ...n, kind: 'note' as const })),
    ...openDemands.map((d) => ({ ...d, kind: 'demand' as const })),
  ]

  // ── Contadores ──
  const criticalStatusClients = new Set(clients.filter((c) => c.status && CRITICAL_STATUSES.includes(c.status)).map((c) => c.id))
  const criticas = openItems.filter((i) => i.priority === 'CRITICAL' || i.priority === 'HIGH' || criticalStatusClients.has(i.clientId)).length
  const atraso = openItems.filter((i) => i.dueDate && new Date(i.dueDate) < now).length

  const counters = {
    pendencias: openItems.length,
    criticas,
    atraso,
    resolvidasHoje: resolvedNotesToday + resolvedDemandsToday,
  }

  const mkItem = (clientId: string, detail?: string, days?: number): CentralItem | null => {
    const c = byClient(clientId)
    if (!c) return null
    return { clientId, name: c.name, squadId: c.squadId, category: c.category, detail, days }
  }

  // ── Grupos sem resposta ──
  const gruposSemResposta = waitingGroups
    .map((g) => {
      const days = g.waitingSince ? Math.floor((now.getTime() - new Date(g.waitingSince).getTime()) / 86400000) : 0
      return mkItem(g.clientId, `há ${days}d sem resposta`, days)
    })
    .filter((x): x is CentralItem => !!x)
    .sort((a, b) => (b.days || 0) - (a.days || 0))

  // ── Vídeos/criativos para subir (demandas abertas por cliente) ──
  const demandCount = new Map<string, number>()
  for (const d of openDemands) demandCount.set(d.clientId, (demandCount.get(d.clientId) || 0) + 1)
  const videos = [...demandCount.entries()]
    .map(([id, n]) => mkItem(id, `${n} demanda(s)`, n))
    .filter((x): x is CentralItem => !!x)
    .sort((a, b) => (b.days || 0) - (a.days || 0))

  // ── Sem reunião recente ──
  const semReuniao = clients
    .filter((c) => c.status !== 'ENCERRADO' && (!c.lastMeetingAt || new Date(c.lastMeetingAt) < semReuniaoLimite))
    .map((c) => {
      const days = c.lastMeetingAt ? Math.floor((now.getTime() - new Date(c.lastMeetingAt).getTime()) / 86400000) : null
      return mkItem(c.id, days == null ? 'sem reunião registrada' : `há ${days}d`, days ?? 9999)
    })
    .filter((x): x is CentralItem => !!x)
    .sort((a, b) => (b.days || 0) - (a.days || 0))

  // ── Saldo / pagamento ──
  const saldo: CentralItem[] = []
  for (const c of clients) {
    const limite = c.balanceLimit ?? SALDO_PADRAO
    for (const a of c.adAccounts) {
      const low = a.balance != null && a.balance <= limite
      const statusIssue = a.accountStatus != null && a.accountStatus !== 1
      if (low || statusIssue) {
        const it = mkItem(c.id, `${a.platform} ${a.balance != null ? 'R$ ' + a.balance.toFixed(2) : a.fundingDisplay || 'conta com pendência'}`)
        if (it) saldo.push(it)
      }
    }
  }

  // ── CPL elevado (só clientes com meta definida) — usa a agregação oficial ──
  const comMeta = clients.filter((c) => c.cplTarget != null && c.cplTarget > 0)
  const cplResults = await Promise.all(
    comMeta.map(async (c) => {
      try {
        const m = await computeClientMetrics({ clientId: c.id, start: last7Start, end: now })
        const cpl = m.summary.avgCpl || m.summary.avgCostPerMsg || 0
        return { c, cpl }
      } catch {
        return { c, cpl: 0 }
      }
    })
  )
  const cplElevado = cplResults
    .filter(({ c, cpl }) => cpl > 0 && c.cplTarget != null && cpl > c.cplTarget)
    .map(({ c, cpl }) => mkItem(c.id, `CPL R$ ${cpl.toFixed(2)} · meta R$ ${c.cplTarget!.toFixed(2)}`, Math.round(cpl)))
    .filter((x): x is CentralItem => !!x)
    .sort((a, b) => (b.days || 0) - (a.days || 0))

  return {
    now: now.toISOString(),
    counters,
    squads,
    people,
    statusLabels: STATUS_LABELS,
    cards: {
      gruposSemResposta,
      videos,
      cplElevado,
      semReuniao,
      saldo,
    },
  }
}

export type CentralData = Awaited<ReturnType<typeof getCentralData>>
