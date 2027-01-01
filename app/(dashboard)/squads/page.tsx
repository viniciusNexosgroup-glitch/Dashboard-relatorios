import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { SquadsView } from '@/components/squads/SquadsView'

export const dynamic = 'force-dynamic'

export default async function SquadsPage() {
  await getServerSession(authOptions)
  return <SquadsView />
}
