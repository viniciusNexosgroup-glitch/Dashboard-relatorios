import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  title: z.string().trim().min(1).max(200),
  text: z.string().trim().max(5000).default(''),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).default('NORMAL'),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
})

// POST /api/squads/clients/:id/notes — cria uma anotação (não pode ser apagada; só resolvida)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const d = parsed.data

  const note = await prisma.clientNote.create({
    data: {
      clientId: id,
      title: d.title,
      text: d.text,
      priority: d.priority,
      assigneeId: d.assigneeId || null,
      dueDate: d.dueDate ? new Date(d.dueDate) : null,
      author: session.user?.name || session.user?.email || null,
    },
  })
  return NextResponse.json({ id: note.id })
}
