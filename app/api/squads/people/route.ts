import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseJson } from '@/lib/validators'

// GET /api/squads/people — membros da equipe (para atribuir responsáveis)
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const people = await prisma.person.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    include: { squad: { select: { id: true, name: true } } },
  })
  return NextResponse.json(people.map((p) => ({ id: p.id, name: p.name, email: p.email, squad: p.squad })))
}

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().optional().or(z.literal('')),
  squadId: z.string().nullable().optional(),
})

// POST /api/squads/people — cadastra um membro da equipe
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = await parseJson(req, schema)
  if ('error' in parsed) return parsed.error
  const d = parsed.data

  const person = await prisma.person.create({
    data: { name: d.name, email: d.email || null, squadId: d.squadId || null },
  })
  return NextResponse.json({ id: person.id, name: person.name })
}
