import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

// GET /api/squads/teams — lista de squads (times)
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const squads = await prisma.squad.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { clients: true, people: true } } },
  })
  return NextResponse.json(squads)
}

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z.string().trim().max(20).optional(),
})

// POST /api/squads/teams — cria um squad (time)
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error

  const squad = await prisma.squad.create({ data: { name: parsed.data.name, color: parsed.data.color || null } })
  return NextResponse.json(squad)
}
