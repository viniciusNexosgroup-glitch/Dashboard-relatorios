'use client'

import { useEffect, useState } from 'react'
import { Image as ImageIcon, Play, X, ExternalLink, RefreshCw } from 'lucide-react'

// Miniatura do anúncio no dashboard compartilhado. A imagem vem da rota que sempre busca
// um link válido no Meta (o salvo no sync expira). Clicar abre a prévia do anúncio.
export function AdThumb({ token, adId, name, size, onOpen }: { token: string; adId: string; name: string; size: 'sm' | 'lg'; onOpen: () => void }) {
  const [failed, setFailed] = useState(false)
  const box = size === 'sm' ? 'w-9 h-9 rounded' : 'w-20 h-20 rounded-lg'
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onOpen() }}
      className={`group relative ${box} shrink-0 overflow-hidden bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400`}
      aria-label={`Ver prévia do anúncio ${name}`}
      title="Ver prévia do anúncio"
    >
      {failed ? (
        <span className="absolute inset-0 inline-flex items-center justify-center"><ImageIcon className="w-4 h-4 text-slate-600" /></span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/shared/${token}/ads/${adId}/thumbnail`} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover" />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-80 group-hover:opacity-100 group-hover:bg-black/45 transition">
        <Play className={`${size === 'sm' ? 'w-3.5 h-3.5' : 'w-6 h-6'} text-white fill-white drop-shadow`} />
      </span>
    </button>
  )
}

interface PreviewData {
  name: string
  isVideo: boolean
  permalink: string | null
  formats: { key: string; label: string; src: string; width: number; height: number }[]
}

// Janela com a prévia oficial do Meta (o anúncio como aparece no Instagram/Facebook, com o vídeo).
export function AdPreviewModal({ token, ad, onClose }: { token: string; ad: { id: string; name: string }; onClose: () => void }) {
  const [data, setData] = useState<PreviewData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    // o componente é remontado a cada anúncio (key={ad.id} no pai), então o estado já começa limpo
    let alive = true
    fetch(`/api/shared/${token}/ads/${ad.id}/preview`)
      .then(async (r) => {
        const json = await r.json().catch(() => ({}))
        if (!alive) return
        if (r.ok) setData(json)
        else setError(json.error || 'Não foi possível carregar a prévia agora.')
      })
      .catch(() => alive && setError('Não foi possível carregar a prévia agora. Verifique a conexão e tente de novo.'))
    return () => { alive = false }
  }, [token, ad.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const fmt = data?.formats[active]
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Prévia do anúncio ${ad.name}`}>
      <div className="relative w-full max-w-md max-h-[92vh] flex flex-col bg-[#111f38] border border-slate-700 rounded-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 px-4 py-3 border-b border-slate-700/60">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{ad.name}</p>
            <p className="text-[11px] text-slate-400">{data ? (data.isVideo ? 'Vídeo' : 'Imagem') + ' · prévia oficial do Meta' : 'Carregando prévia…'}</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700" aria-label="Fechar prévia">
            <X className="w-4 h-4" />
          </button>
        </div>

        {data && data.formats.length > 1 && (
          <div className="flex gap-1 px-3 pt-3" role="tablist">
            {data.formats.map((f, i) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={i === active}
                onClick={() => setActive(i)}
                className={`text-xs px-3 py-1.5 rounded-full border transition ${i === active ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-600 text-slate-300 hover:bg-slate-700'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-auto flex justify-center p-3">
          {!data && !error && (
            <div className="h-80 flex items-center justify-center text-slate-400 text-sm gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Buscando o anúncio no Meta…</div>
          )}
          {error && <div className="h-60 flex items-center justify-center text-center text-slate-300 text-sm px-6">{error}</div>}
          {fmt && (
            <iframe
              key={fmt.src}
              src={fmt.src}
              title={`${ad.name} — ${fmt.label}`}
              style={{ width: Math.max(fmt.width, 320), height: Math.max(fmt.height, 560), maxWidth: '100%' }}
              className="rounded-lg bg-white border-0"
              scrolling="no"
              allow="autoplay; encrypted-media; picture-in-picture"
            />
          )}
        </div>

        {data?.permalink && (
          <div className="px-4 py-3 border-t border-slate-700/60">
            <a href={data.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300">
              <ExternalLink className="w-3.5 h-3.5" /> Abrir o post no Instagram
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
