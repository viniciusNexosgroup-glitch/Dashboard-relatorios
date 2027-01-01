import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  action: z.enum(['silence', 'reopen', 'mark_waiting']),
  hours: z.number().int().positive().max(720).optional(), // janela do silêncio (padrão 24h)
})

// PATCH /api/grupos/:clientId — "retirar o alerta" (silenciar), reabrir, ou marcar sem resposta
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ clientId: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { clientId } = await params
  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const { action, hours } = parsed.data

  const now = new Date()
  let data: Record<string, unknown>
  if (action === 'silence') data = { alertSilencedUntil: new Date(now.getTime() + (hours ?? 24) * 3600000) }
  else if (action === 'reopen') data = { alertSilencedUntil: null }
  else data = { waitingSince: now, alertSilencedUntil: null } // mark_waiting

  const state = await prisma.whatsappGroupState.upsert({
    where: { clientId },
    create: { clientId, ...data },
    update: data,
  })
  return NextResponse.json({ clientId: state.clientId, ok: true })
}
