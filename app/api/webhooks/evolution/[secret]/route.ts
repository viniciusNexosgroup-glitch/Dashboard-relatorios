import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// Segredo da URL do webhook (nunca versionado). Usa um dedicado ou cai no CRON_SECRET.
function expectedSecret() {
  return process.env.EVOLUTION_WEBHOOK_SECRET || process.env.CRON_SECRET || ''
}

// POST /api/webhooks/evolution/:secret
// Recebe eventos do Evolution (MESSAGES_UPSERT) e atualiza o estado "sem resposta"
// de cada grupo de cliente: mensagem do cliente → waitingSince; resposta da agência → limpa.
export async function POST(req: NextRequest, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params
  const expected = expectedSecret()
  if (!expected || secret !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: true }) // corpo inválido: ignora sem quebrar
  }

  try {
    const event = String(body?.event || '').toLowerCase().replace(/_/g, '.')
    if (event && event !== 'messages.upsert') return NextResponse.json({ ok: true })

    // data pode vir como objeto único ou lista
    const raw = body?.data
    const msgs: any[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.messages)
        ? raw.messages
        : raw
          ? [raw]
          : []

    const now = new Date()
    for (const m of msgs) {
      const key = m?.key
      const jid: string | undefined = key?.remoteJid
      if (!jid || !jid.endsWith('@g.us')) continue // só grupos

      const client = await prisma.client.findFirst({ where: { whatsappGroup: jid }, select: { id: true } })
      if (!client) continue

      if (key.fromMe) {
        // Agência respondeu → zera a espera
        await prisma.whatsappGroupState.upsert({
          where: { clientId: client.id },
          create: { clientId: client.id, lastAgentMessageAt: now, waitingSince: null },
          update: { lastAgentMessageAt: now, waitingSince: null },
        })
      } else {
        // Mensagem do grupo (cliente) → marca espera se ainda não houver
        const st = await prisma.whatsappGroupState.findUnique({ where: { clientId: client.id }, select: { waitingSince: true } })
        await prisma.whatsappGroupState.upsert({
          where: { clientId: client.id },
          create: { clientId: client.id, lastClientMessageAt: now, waitingSince: now },
          update: { lastClientMessageAt: now, ...(st?.waitingSince ? {} : { waitingSince: now }) },
        })
      }
    }
  } catch (err) {
    // Nunca devolver erro pro Evolution (evita reenvios em loop); só loga.
    console.warn('[evolution webhook]', (err as Error).message)
  }

  return NextResponse.json({ ok: true })
}
