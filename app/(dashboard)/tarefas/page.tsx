import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { TasksView } from '@/components/tasks/TasksView'

export const dynamic = 'force-dynamic'

export default async function TarefasPage() {
  await getServerSession(authOptions)
  return <TasksView />
}
