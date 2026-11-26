import { NextResponse } from 'next/server'
import { findClientMetaAd, getAdPreview } from '@/lib/meta-ad-preview'

// Endpoint PÚBLICO (sem auth) do dashboard compartilhado: prévia oficial do anúncio (iframe do Meta).
// Só responde para anúncios do Meta que pertencem ao cliente dono do token.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; adId: string }> }) {
  const { token, adId } = await params
  const ad = await findClientMetaAd(token, adId)
  if (!ad) return NextResponse.json({ error: 'Anúncio não encontrado' }, { status: 404 })

  const preview = await getAdPreview(ad.externalId, ad.name)
  if (!preview.formats.length) {
    return NextResponse.json({ error: 'O Meta não liberou a prévia deste anúncio agora. Tente de novo em alguns minutos.' }, { status: 502 })
  }
  return NextResponse.json(preview, { headers: { 'Cache-Control': 'private, max-age=600' } })
}
