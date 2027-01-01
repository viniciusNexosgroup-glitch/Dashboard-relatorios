import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getWebhook, setWebhook } from '@/lib/evolution-api'

function secret() {
  return process.env.EVOLUTION_WEBHOOK_SECRET || process.env.CRON_SECRET || ''
}
function appBase() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || '').replace(/\/$/, '')
}
function expectedUrl() {
  const base = appBase()
  const s = secret()
  return base && s ? `${base}/api/webhooks/evolution/${s}` : null
}

// GET /api/grupos/webhook — estado da detecção automática
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const url = expectedUrl()
  const current = await getWebhook()
  const registered = !!current?.enabled && current?.url === url
  // Conflito: já existe OUTRO webhook ativo (ex.: n8n SDR) que seria substituído
  const conflict = !!current?.enabled && !!current?.url && current.url !== url
  return NextResponse.json({
    hasSecret: !!secret(),
    hasBaseUrl: !!appBase(),
    enabled: current?.enabled ?? false,
    registered,
    conflict,
    currentUrl: conflict ? current!.url : null,
  })
}

// POST /api/grupos/webhook — registra o webhook no Evolution.
// Recusa substituir um webhook existente diferente, a não ser com ?force=1.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!secret()) return NextResponse.json({ error: 'Defina EVOLUTION_WEBHOOK_SECRET (ou CRON_SECRET) no ambiente.' }, { status: 400 })
  const url = expectedUrl()
  if (!url) return NextResponse.json({ error: 'Defina NEXT_PUBLIC_APP_URL (URL pública do app) no ambiente.' }, { status: 400 })

  const force = new URL(req.url).searchParams.get('force') === '1'
  const current = await getWebhook()
  if (current?.enabled && current.url && current.url !== url && !force) {
    return NextResponse.json(
      {
        error: 'Já existe um webhook ativo nesta instância do Evolution. Registrar vai substituí-lo. ' +
          'O Evolution só aceita um webhook por instância — se este for do seu SDR, NÃO substitua: faça o n8n repassar uma cópia para este endpoint. ' +
          'Para substituir mesmo assim, confirme com force=1.',
        current: current.url,
        conflict: true,
      },
      { status: 409 }
    )
  }

  try {
    await setWebhook(url)
    return NextResponse.json({ ok: true, registered: true, replaced: !!(current?.url && current.url !== url) })
  } catch (err: any) {
    const msg = err.response?.data?.message || err.message
    return NextResponse.json({ error: `Evolution recusou: ${Array.isArray(msg) ? msg.join('; ') : msg}` }, { status: 400 })
  }
}
