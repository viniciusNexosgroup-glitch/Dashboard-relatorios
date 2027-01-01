import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  action: z.enum(['start', 'resolve']),
  comment: z.string().trim().max(5000).optional(),
  campaign: z.string().trim().max(200).optional(),
})

// PATCH /api/squads/demands/:id — inicia ou resolve uma demanda (ao resolver, grava a campanha)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const { action, comment, campaign } = parsed.data

  try {
    const demand = await prisma.demand.update({
      where: { id },
      data:
        action === 'start'
          ? { status: 'IN_PROGRESS', startedAt: new Date() }
          : { status: 'RESOLVED', resolvedAt: new Date(), resolveComment: comment || null, campaign: campaign || null },
    })
    return NextResponse.json({ id: demand.id, status: demand.status })
  } catch (err: any) {
    if (err.code === 'P2025') return NextResponse.json({ error: 'Demanda não encontrada' }, { status: 404 })
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
