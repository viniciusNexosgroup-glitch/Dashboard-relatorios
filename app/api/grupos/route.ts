import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getInstanceStatus } from '@/lib/evolution-api'

// Depois de quanto tempo sem o cliente responder a equipe vira alerta "CLIENTE SEM RESPONDER".
// (A equipe manda relatório/recado toda hora; só acende quando o cliente some de verdade.)
const TEAM_WAIT_ALERT_MS = 2 * 86400000 // 2 dias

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
    const lastClient = st?.lastClientMessageAt ? new Date(st.lastClientMessageAt) : null
    const lastAgent = st?.lastAgentMessageAt ? new Date(st.lastAgentMessageAt) : null
    const silenced = !!(st?.alertSilencedUntil && new Date(st.alertSilencedUntil) > now)

    // Direção: quem está esperando quem.
    // client-waiting = cliente mandou e a equipe não respondeu (SEM RESPOSTA).
    // team-waiting   = equipe falou por último e o cliente sumiu (CLIENTE SEM RESPONDER).
    let direction: 'client-waiting' | 'team-waiting' | 'normal' = 'normal'
    let since: Date | null = null
    if (waitingSince) {
      direction = 'client-waiting'
      since = waitingSince
    } else if (lastAgent && (!lastClient || lastAgent >= lastClient) && now.getTime() - lastAgent.getTime() >= TEAM_WAIT_ALERT_MS) {
      direction = 'team-waiting'
      since = lastAgent
    }

    const alert = direction !== 'normal' && !silenced
    const ms = since ? now.getTime() - since.getTime() : null
    const days = ms != null ? Math.floor(ms / 86400000) : null
    const hours = ms != null ? Math.floor(ms / 3600000) : null

    return {
      clientId: c.id,
      name: c.name,
      groupName: c.whatsappGroupName || c.whatsappGroup,
      squadId: c.squadId,
      direction,
      waitingSince: since?.toISOString() ?? null,
      lastInteraction: (lastAgent || lastClient)?.toISOString() ?? null,
      days, hours,
      silenced,
      alert,
    }
  })

  const semResposta = groups.filter((g) => g.alert && g.direction === 'client-waiting').length
  const semResponder = groups.filter((g) => g.alert && g.direction === 'team-waiting').length
  const silenciados = groups.filter((g) => g.silenced).length
  const normais = withGroup.length - semResposta - semResponder - silenciados

  return NextResponse.json({
    connection,
    now: now.toISOString(),
    counters: {
      total: withGroup.length,
      normais,
      semResposta,
      semResponder,
      alertaTotal: semResposta + semResponder,
      silenciados,
      semGrupo: clients.length - withGroup.length,
    },
    groups,
  })
}
