import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  clientId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  text: z.string().trim().max(5000).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).default('NORMAL'),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  videos: z
    .array(z.object({ name: z.string().max(300), url: z.string().max(1000).optional(), text: z.string().max(1000).optional() }))
    .optional(),
})

// POST /api/squads/demands — cria uma demanda de vídeo/criativo
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const d = parsed.data

  const demand = await prisma.demand.create({
    data: {
      clientId: d.clientId,
      title: d.title,
      text: d.text || null,
      priority: d.priority,
      assigneeId: d.assigneeId || null,
      dueDate: d.dueDate ? new Date(d.dueDate) : null,
      videos: d.videos && d.videos.length
        ? { create: d.videos.map((v) => ({ name: v.name, url: v.url || null, text: v.text || null, state: 'pending' })) }
        : undefined,
    },
  })
  return NextResponse.json({ id: demand.id })
}
