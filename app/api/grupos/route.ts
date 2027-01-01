import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getInstanceStatus } from '@/lib/evolution-api'

// GET /api/grupos — monitor dos grupos de WhatsApp dos clientes
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const now = new Date()
  const [clients, states, connection] = await Promise.all([
    prisma.client.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, whatsappGroup: true, whatsappGroupName: true, squadId: true },
    }),
    prisma.whatsappGroupState.findMany(),
    getInstanceStatus().catch(() => ({ connected: false, state: 'error' })),
  ])

  const stateMap = new Map(states.map((s) => [s.clientId, s]))

  const withGroup = clients.filter((c) => c.whatsappGroup)
  const groups = withGroup.map((c) => {
    const st = stateMap.get(c.id)
    const waitingSince = st?.waitingSince ? new Date(st.waitingSince) : null
    const silenced = !!(st?.alertSilencedUntil && new Date(st.alertSilencedUntil) > now)
    const days = waitingSince ? Math.floor((now.getTime() - waitingSince.getTime()) / 86400000) : null
    const hours = waitingSince ? Math.floor((now.getTime() - waitingSince.getTime()) / 3600000) : null
    return {
      clientId: c.id,
      name: c.name,
      groupName: c.whatsappGroupName || c.whatsappGroup,
      squadId: c.squadId,
      waitingSince: waitingSince?.toISOString() ?? null,
      days, hours,
      silenced,
      alert: !!waitingSince && !silenced,
    }
  })

  const semResposta = groups.filter((g) => g.alert).length
  const silenciados = groups.filter((g) => g.silenced).length

  return NextResponse.json({
    connection,
    now: now.toISOString(),
    counters: {
      total: withGroup.length,
      semResposta,
      silenciados,
      semGrupo: clients.length - withGroup.length,
    },
    groups,
  })
}
