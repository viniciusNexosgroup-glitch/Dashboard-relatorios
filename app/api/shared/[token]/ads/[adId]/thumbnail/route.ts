import { NextResponse } from 'next/server'
import { findClientMetaAd, getAdThumbnail } from '@/lib/meta-ad-preview'

// Endpoint PÚBLICO do dashboard compartilhado: redireciona para a miniatura ATUAL do anúncio.
// O link salvo no sync expira em poucos dias; aqui sempre buscamos um válido (com cache).
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; adId: string }> }) {
  const { token, adId } = await params
  const ad = await findClientMetaAd(token, adId)
  if (!ad) return new NextResponse(null, { status: 404 })

  const url = await getAdThumbnail(ad.externalId, ad.thumbnailUrl)
  if (!url) return new NextResponse(null, { status: 404 })
  return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'private, max-age=3600' } })
}
