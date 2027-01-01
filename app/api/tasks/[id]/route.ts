import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  action: z.enum(['done', 'reopen']),
})

// PATCH /api/tasks/:id — conclui ou reabre a tarefa
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error

  try {
    const task = await prisma.task.update({
      where: { id },
      data: parsed.data.action === 'done'
        ? { status: 'RESOLVED', doneAt: new Date() }
        : { status: 'PENDING', doneAt: null },
    })
    return NextResponse.json({ id: task.id, status: task.status })
  } catch (err: any) {
    if (err.code === 'P2025') return NextResponse.json({ error: 'Tarefa não encontrada' }, { status: 404 })
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// DELETE /api/tasks/:id
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  try {
    await prisma.task.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    if (err.code === 'P2025') return NextResponse.json({ error: 'Tarefa não encontrada' }, { status: 404 })
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
