import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getCentralData } from '@/lib/central'
import { CentralView } from '@/components/central/CentralView'

export const dynamic = 'force-dynamic'

export default async function CentralPage() {
  await getServerSession(authOptions)
  const data = await getCentralData()
  return <CentralView data={data} />
}
