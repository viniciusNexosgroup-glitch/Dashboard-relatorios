import axios from 'axios'
import { prisma } from './prisma'
import { getMetaAccessToken } from './meta-token'

// Prévia de anúncios do Meta para o dashboard compartilhado com o cliente.
// - Miniatura: o thumbnail_url salvo no sync é um link assinado do Facebook que EXPIRA em poucos dias
//   (anúncios pausados não são re-sincronizados e a imagem quebra). Aqui buscamos um link novo, maior.
// - Prévia: o endpoint /{ad_id}/previews devolve um iframe oficial do Meta com o anúncio como ele
//   aparece (vídeo tocando). O iframe abre sem login. O token do Meta nunca sai do servidor.

const META_API_BASE = `https://graph.facebook.com/${process.env.META_API_VERSION || 'v19.0'}`
const metaApi = axios.create({ timeout: 20_000 })

const PREVIEW_TTL_MS = 20 * 60 * 1000 // os links do iframe têm validade curta
const THUMB_TTL_MS = 6 * 60 * 60 * 1000
const MAX_CACHE = 500

export const PREVIEW_FORMATS = [
  { key: 'INSTAGRAM_REELS', label: 'Reels' },
  { key: 'INSTAGRAM_STANDARD', label: 'Feed do Instagram' },
  { key: 'MOBILE_FEED_STANDARD', label: 'Feed do Facebook' },
] as const

export interface AdPreview {
  name: string
  isVideo: boolean
  permalink: string | null
  formats: { key: string; label: string; src: string; width: number; height: number }[]
}

type Cached<T> = { value: T; expires: number }
const previewCache = new Map<string, Cached<AdPreview>>()
const thumbCache = new Map<string, Cached<string | null>>()

function getCached<T>(map: Map<string, Cached<T>>, key: string): T | undefined {
  const hit = map.get(key)
  if (!hit) return undefined
  if (hit.expires < Date.now()) { map.delete(key); return undefined }
  return hit.value
}
function setCached<T>(map: Map<string, Cached<T>>, key: string, value: T, ttl: number) {
  if (map.size >= MAX_CACHE) map.delete(map.keys().next().value as string)
  map.set(key, { value, expires: Date.now() + ttl })
}

// Só devolve o anúncio se ele for do Meta e pertencer ao cliente dono do link compartilhado.
export async function findClientMetaAd(shareToken: string, adId: string) {
  const client = await prisma.client.findUnique({ where: { shareToken }, select: { id: true, active: true } })
  if (!client || !client.active) return null
  return prisma.ad.findFirst({
    where: { id: adId, adSet: { campaign: { adAccount: { clientId: client.id, platform: 'META' } } } },
    select: { id: true, externalId: true, name: true, thumbnailUrl: true },
  })
}

export async function getAdThumbnail(externalId: string, fallback: string | null): Promise<string | null> {
  const cached = getCached(thumbCache, externalId)
  if (cached !== undefined) return cached
  let url: string | null = null
  try {
    const token = await getMetaAccessToken()
    const res = await metaApi.get(`${META_API_BASE}/${externalId}`, {
      params: { access_token: token, fields: 'creative.thumbnail_width(320).thumbnail_height(320){thumbnail_url,image_url}' },
    })
    url = res.data?.creative?.thumbnail_url || res.data?.creative?.image_url || null
  } catch {
    url = null
  }
  url = url || fallback
  setCached(thumbCache, externalId, url, url ? THUMB_TTL_MS : 10 * 60 * 1000)
  return url
}

function iframeFromBody(body: string): { src: string; width: number; height: number } | null {
  const src = body.match(/src="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&')
  if (!src || !/^https:\/\/([a-z0-9-]+\.)*facebook\.com\//.test(src)) return null
  const width = Number(body.match(/width="(\d+)"/)?.[1] || 320)
  const height = Number(body.match(/height="(\d+)"/)?.[1] || 560)
  return { src, width, height }
}

export async function getAdPreview(externalId: string, name: string): Promise<AdPreview> {
  const cached = getCached(previewCache, externalId)
  if (cached) return cached
  const token = await getMetaAccessToken()
  const [creative, ...previews] = await Promise.all([
    metaApi.get(`${META_API_BASE}/${externalId}`, { params: { access_token: token, fields: 'creative{object_type,video_id,instagram_permalink_url}' } }).then((r) => r.data?.creative).catch(() => null),
    ...PREVIEW_FORMATS.map((f) =>
      metaApi.get(`${META_API_BASE}/${externalId}/previews`, { params: { access_token: token, ad_format: f.key } })
        .then((r) => { const frame = iframeFromBody(r.data?.data?.[0]?.body || ''); return frame ? { key: f.key, label: f.label, ...frame } : null })
        .catch(() => null)
    ),
  ])
  const isVideo = creative?.object_type === 'VIDEO' || !!creative?.video_id
  const formats = previews.filter((p): p is NonNullable<typeof p> => !!p)
  // Vídeo abre no Reels; imagem abre no Feed do Instagram
  if (!isVideo) formats.sort((a, b) => (a.key === 'INSTAGRAM_STANDARD' ? -1 : b.key === 'INSTAGRAM_STANDARD' ? 1 : 0))
  const preview: AdPreview = { name, isVideo, permalink: creative?.instagram_permalink_url || null, formats }
  if (formats.length) setCached(previewCache, externalId, preview, PREVIEW_TTL_MS)
  return preview
}
