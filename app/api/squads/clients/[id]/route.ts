import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'
import { STATUS_LABELS, STATUS_ORDER } from '@/lib/squads'
import type { ClientStatus } from '@prisma/client'

// GET /api/squads/clients/:id — ficha operacional completa
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const c = await prisma.client.findUnique({
    where: { id },
    include: {
      squad: true,
      adAccounts: { select: { platform: true, accountId: true, accountName: true, active: true } },
      team: { include: { person: true } },
      clientNotes: { include: { assignee: true }, orderBy: { createdAt: 'desc' } },
      demands: { include: { assignee: true, videos: true }, orderBy: { createdAt: 'desc' } },
      meetings: { orderBy: { date: 'desc' } },
      statusHistory: { orderBy: { changedAt: 'desc' }, take: 30 },
      documents: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!c) return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })

  const links = (['META', 'GOOGLE'] as const).map((type) => {
    const items = c.adAccounts.filter((a) => a.platform === type && a.active)
    return {
      type,
      state: items.length ? 'VINCULADO' : 'SEM',
      items: items.map((a) => ({ identifier: a.accountId, name: a.accountName })),
    }
  })

  return NextResponse.json({
    id: c.id,
    name: c.name,
    company: c.company,
    status: c.status,
    statusLabel: c.status ? STATUS_LABELS[c.status] : null,
    statusAt: c.statusAt,
    squad: c.squad,
    profile: {
      category: c.category,
      admin: c.adminName,
      balanceLimit: c.balanceLimit,
      cplTarget: c.cplTarget,
      budget: c.budget,
      budgetCurrency: c.budgetCurrency,
      budgetText: c.budgetText,
      endDate: c.endDate,
      notion: c.notionUrl,
      folderUrl: c.driveFolderUrl,
      links,
    },
    people: c.team.map((t) => ({ id: t.person.id, name: t.person.name, role: t.role })),
    notes: c.clientNotes.map((n) => ({
      id: n.id, title: n.title, text: n.text, priority: n.priority, status: n.status,
      dueDate: n.dueDate, assignee: n.assignee ? { id: n.assignee.id, name: n.assignee.name } : null,
      author: n.author, resolveComment: n.resolveComment, resolvedAt: n.resolvedAt, createdAt: n.createdAt,
    })),
    demands: c.demands.map((d) => ({
      id: d.id, title: d.title, text: d.text, priority: d.priority, status: d.status,
      dueDate: d.dueDate, assignee: d.assignee ? { id: d.assignee.id, name: d.assignee.name } : null,
      campaign: d.campaign, resolveComment: d.resolveComment, resolvedAt: d.resolvedAt, createdAt: d.createdAt,
      videos: d.videos.map((v) => ({ id: v.id, name: v.name, state: v.state, size: v.sizeBytes, text: v.text })),
    })),
    meetings: c.meetings.map((m) => ({ id: m.id, date: m.date, notes: m.notes })),
    history: c.statusHistory.map((h) => ({ status: h.status, label: STATUS_LABELS[h.status], at: h.changedAt, by: h.changedBy })),
    documents: c.documents.map((doc) => ({ id: doc.id, name: doc.name, url: doc.url })),
    folderUrl: c.driveFolderUrl,
  })
}

const patchSchema = z.object({
  status: z.enum(STATUS_ORDER as [string, ...string[]]).optional(),
  squadId: z.string().nullable().optional(),
  category: z.string().trim().max(120).nullable().optional(),
  adminName: z.string().trim().max(120).nullable().optional(),
  balanceLimit: z.number().nonnegative().nullable().optional(),
  cplTarget: z.number().nonnegative().nullable().optional(),
  budget: z.number().nonnegative().nullable().optional(),
  budgetText: z.string().trim().max(200).nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  notionUrl: z.string().trim().max(500).nullable().optional(),
  driveFolderUrl: z.string().trim().max(500).nullable().optional(),
})

// PATCH /api/squads/clients/:id — muda status (com histórico) e/ou campos do perfil
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const parsed = await parseJson(req, patchSchema)
  if ('error' in parsed) return parsed.error
  const d = parsed.data
  const who = session.user?.name || session.user?.email || null

  const current = await prisma.client.findUnique({ where: { id }, select: { status: true } })
  if (!current) return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })

  const data: Record<string, unknown> = {}
  if (d.status && d.status !== current.status) {
    data.status = d.status
    data.statusAt = new Date()
  }
  for (const k of ['squadId', 'category', 'adminName', 'budgetText', 'notionUrl', 'driveFolderUrl'] as const) {
    if (k in d) data[k] = d[k] || null
  }
  for (const k of ['balanceLimit', 'cplTarget', 'budget'] as const) {
    if (k in d) data[k] = d[k]
  }
  if ('endDate' in d) data.endDate = d.endDate ? new Date(d.endDate) : null

  const [client] = await prisma.$transaction([
    prisma.client.update({ where: { id }, data }),
    ...(data.status
      ? [prisma.clientStatusHistory.create({ data: { clientId: id, status: d.status as ClientStatus, changedBy: who } })]
      : []),
  ])

  return NextResponse.json({ id: client.id, name: client.name, status: client.status, statusLabel: client.status ? STATUS_LABELS[client.status] : null })
}
