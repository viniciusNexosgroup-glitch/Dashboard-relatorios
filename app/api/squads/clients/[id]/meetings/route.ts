import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

const schema = z.object({
  date: z.string().datetime().optional(),
  notes: z.string().trim().max(5000).optional(),
})

// POST /api/squads/clients/:id/meetings — registra uma reunião e atualiza lastMeetingAt
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const date = parsed.data.date ? new Date(parsed.data.date) : new Date()

  const [meeting] = await prisma.$transaction([
    prisma.meeting.create({ data: { clientId: id, date, notes: parsed.data.notes || null } }),
    prisma.client.update({ where: { id }, data: { lastMeetingAt: date } }),
  ])
  return NextResponse.json({ id: meeting.id })
}
