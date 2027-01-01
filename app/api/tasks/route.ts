import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

// GET /api/tasks — lista de tarefas com responsável e cliente
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const tasks = await prisma.task.findMany({
    orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      assignee: { select: { id: true, name: true } },
      client: { select: { id: true, name: true } },
    },
  })
  return NextResponse.json(tasks)
}

const schema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  clientId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
})

// POST /api/tasks — cria tarefa
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const d = parsed.data

  const task = await prisma.task.create({
    data: {
      title: d.title,
      description: d.description || null,
      clientId: d.clientId || null,
      assigneeId: d.assigneeId || null,
      dueDate: d.dueDate ? new Date(d.dueDate) : null,
    },
  })
  return NextResponse.json({ id: task.id })
}
