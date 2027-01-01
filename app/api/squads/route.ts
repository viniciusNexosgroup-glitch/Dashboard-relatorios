import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { STATUS_LABELS } from '@/lib/squads'

// GET /api/squads — lista de squads (times) + clientes com contadores operacionais
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [squads, clients, openNotes, openDemands, meetings] = await Promise.all([
    prisma.squad.findMany({ orderBy: { name: 'asc' } }),
    prisma.client.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, company: true, squadId: true,
        status: true, statusAt: true, lastMeetingAt: true, category: true,
      },
    }),
    prisma.clientNote.groupBy({ by: ['clientId'], where: { status: { not: 'RESOLVED' } }, _count: true }),
    prisma.demand.groupBy({ by: ['clientId'], where: { status: { not: 'RESOLVED' } }, _count: true }),
    prisma.meeting.groupBy({ by: ['clientId'], _count: true }),
  ])

  const notesMap = new Map(openNotes.map((n) => [n.clientId, n._count]))
  const demandsMap = new Map(openDemands.map((d) => [d.clientId, d._count]))
  const meetingsMap = new Map(meetings.map((m) => [m.clientId, m._count]))

  const out = clients.map((c) => {
    const notes = notesMap.get(c.id) || 0
    const videos = demandsMap.get(c.id) || 0
    return {
      id: c.id,
      name: c.name,
      company: c.company,
      squad: c.squadId,
      category: c.category,
      status: c.status,
      statusLabel: c.status ? STATUS_LABELS[c.status] : null,
      statusAt: c.statusAt,
      lastMeeting: c.lastMeetingAt,
      notes,
      videos,
      meetings: meetingsMap.get(c.id) || 0,
      pending: notes + videos,
    }
  })

  return NextResponse.json({
    squads,
    clients: out,
    canEdit: true,
    now: new Date().toISOString(),
  })
}
