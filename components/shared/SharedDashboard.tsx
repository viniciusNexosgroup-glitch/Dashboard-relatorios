'use client'

import { useState } from 'react'
import { formatCurrency, formatNumber, formatPercent, formatPeriodDate } from '@/lib/utils'
import {
  DollarSign, MessageSquare, Eye, Users, MousePointerClick, BarChart3,
  Wallet, Calendar, Infinity as InfinityIcon, RefreshCw, Image as ImageIcon,
  ChevronRight, ChevronLeft, Target, ShoppingCart, Play,
} from 'lucide-react'
import { AdPreviewModal, AdThumb } from '@/components/shared/AdPreview'
import { GoogleIcon } from '@/components/icons/GoogleIcon'
import { GOOGLE_CHANNEL_LABEL, GOOGLE_CHANNEL_CLASS_DARK } from '@/lib/google-channel'

// Períodos rápidos: os com `key` usam o cálculo padrão do servidor; os com `days`
// viram um intervalo personalizado calculado no cliente (mesmo caminho do calendário)
const QUICK_PERIODS: ({ key: string; label: string } | { days: number; label: string })[] = [
  { key: 'today', label: 'Hoje' },
  { key: 'yesterday', label: 'Ontem' },
  { key: 'last7days', label: 'Últimos 7 dias' },
  { key: 'last15days', label: 'Últimos 15 dias' },
  { days: 14, label: 'Últimos 14 dias' },
  { key: 'last30days', label: 'Últimos 30 dias' },
  { days: 90, label: 'Últimos 90 dias' },
  { key: 'thisMonth', label: 'Este mês' },
  { key: 'lastMonth', label: 'Mês anterior' },
]

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const fmtYMD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Células do mês: padding vazio até o 1º dia da semana + 'YYYY-MM-DD' de cada dia
function monthCells(year: number, month: number): (string | null)[] {
  const firstWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (string | null)[] = Array(firstWeekday).fill(null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  return cells
}

const monthTitle = (year: number, month: number) =>
  new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

// Meta cobra ~12,15% de impostos sobre a recarga — saldo liquido = bruto * (1 - 0.1215)
const META_TAX = 0.1215

// Rotulo generico do meio de pagamento — NAO expoe dados sensiveis (ex: final do cartao)
// num link publico/encaminhavel.
function fundingLabel(fundingType: string | null): string {
  switch (fundingType) {
    case 'credit_card': return 'Cartão de crédito'
    case 'extended_credit': return 'Crédito estendido (faturamento)'
    case 'monthly_invoicing': return 'Faturamento mensal'
    case 'google_limited': return 'Saldo não exposto pela API do Google para esta forma de pagamento.'
    default: return 'Saldo não disponível para este tipo de conta.'
  }
}


interface SharedData {
  period: { key: string; start: string; end: string }
  summary: any
  byPlatform: Record<string, any>
  campaigns: any[]
  tree: any[]
  ads: any[]
  accounts: any[]
}

interface Props {
  token: string
  companyName: string
  contactName: string
  initialPeriod: string
  initialData: SharedData
}

function statusBadge(status: string) {
  const s = (status || '').toUpperCase()
  const active = s === 'ACTIVE' || s === 'ATIVO' || s === 'ENABLED'
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
      active ? 'bg-green-500/10 text-green-400 border-green-500/30' : 'bg-slate-600/20 text-slate-400 border-slate-600/40'
    }`}>
      {active ? 'Ativo' : 'Pausado'}
    </span>
  )
}

export function SharedDashboard({ token, companyName, contactName, initialPeriod, initialData }: Props) {
  const [data, setData] = useState<SharedData>(initialData)
  const [period, setPeriod] = useState(initialPeriod)
  const [loading, setLoading] = useState(false)
  const [showPeriods, setShowPeriods] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [previewAd, setPreviewAd] = useState<{ id: string; name: string } | null>(null)

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // ── Seletor de período: calendário personalizado (estilo Criativivo) ──
  const today = new Date()
  const todayStr = fmtYMD(today)
  const minStr = fmtYMD(new Date(today.getTime() - 89 * 86_400_000)) // retenção: 90 dias de histórico
  const [calBase, setCalBase] = useState({ y: today.getFullYear(), m: today.getMonth() }) // mês da DIREITA
  const [selStart, setSelStart] = useState<string | null>(null)
  const [selEnd, setSelEnd] = useState<string | null>(null)

  async function changePeriod(key: string) {
    setShowPeriods(false)
    setSelStart(null)
    setSelEnd(null)
    if (key === period) return
    setLoading(true)
    try {
      const res = await fetch(`/api/shared/${token}/metrics?period=${key}`)
      if (res.ok) {
        const json = await res.json()
        setData(json)
        setPeriod(key)
      }
    } finally {
      setLoading(false)
    }
  }

  async function changeCustom(startStr: string, endStr: string) {
    setShowPeriods(false)
    setLoading(true)
    try {
      const res = await fetch(`/api/shared/${token}/metrics?period=custom&start=${startStr}&end=${endStr}`)
      if (res.ok) {
        const json = await res.json()
        setData(json)
        setPeriod('custom')
      }
    } finally {
      setLoading(false)
    }
  }

  function quickCustom(days: number) {
    const end = new Date()
    const start = new Date(end.getTime() - (days - 1) * 86_400_000)
    setSelStart(fmtYMD(start))
    setSelEnd(fmtYMD(end))
    changeCustom(fmtYMD(start), fmtYMD(end))
  }

  // 1º clique marca o início; 2º clique marca o fim e aplica (invertendo se preciso)
  function pickDay(day: string) {
    if (!selStart || (selStart && selEnd)) {
      setSelStart(day)
      setSelEnd(null)
      return
    }
    const [a, b] = day < selStart ? [day, selStart] : [selStart, day]
    setSelStart(a)
    setSelEnd(b)
    changeCustom(a, b)
  }

  const leftDate = new Date(calBase.y, calBase.m - 1, 1)
  const canGoNext = calBase.y < today.getFullYear() || (calBase.y === today.getFullYear() && calBase.m < today.getMonth())

  const renderMonth = (y: number, m: number) => (
    <div className="w-full">
      <p className="text-center text-sm font-medium text-slate-200 capitalize mb-2">{monthTitle(y, m)}</p>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="text-[10px] text-slate-500">{w}</span>
        ))}
        {monthCells(y, m).map((day, i) => {
          if (!day) return <span key={`e${i}`} />
          const disabled = day > todayStr || day < minStr
          const isEdge = day === selStart || day === selEnd
          const inRange = !!selStart && !!selEnd && day > selStart && day < selEnd
          return (
            <button
              key={day}
              type="button"
              disabled={disabled}
              onClick={() => pickDay(day)}
              className={`h-8 w-8 mx-auto rounded-md text-xs transition-colors ${
                disabled
                  ? 'text-slate-700 cursor-default'
                  : isEdge
                    ? 'bg-blue-600 text-white font-semibold'
                    : inRange
                      ? 'bg-blue-600/25 text-blue-200'
                      : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              {parseInt(day.slice(8), 10)}
            </button>
          )
        })}
      </div>
    </div>
  )

  // ── Split por plataforma (Meta e Google NÃO se misturam, igual à Criativivo) ──
  const meta = data.byPlatform?.META
  const google = data.byPlatform?.GOOGLE

  const metaTree = (data.tree || []).filter((c) => c.platform === 'META')
  const googleCampaigns = (data.campaigns || []).filter((c) => c.platform === 'GOOGLE')

  const metaAccounts = (data.accounts || []).filter((a) => a.platform === 'META' && (a.balance != null || a.fundingType))
  const googleAccounts = (data.accounts || []).filter((a) => a.platform === 'GOOGLE' && (a.balance != null || a.fundingType))

  const hasMeta = metaTree.length > 0 || (meta?.spend || 0) > 0 || metaAccounts.length > 0
  const hasGoogle = googleCampaigns.length > 0 || (google?.spend || 0) > 0 || googleAccounts.length > 0

  const metaKpis = meta ? [
    { label: 'Investimento', value: formatCurrency(meta.spend), icon: DollarSign,
      info: 'Total investido em anúncios no Meta (Facebook/Instagram) no período selecionado.' },
    { label: 'Conversas', value: formatNumber(meta.msgConversations || 0), icon: MessageSquare,
      info: 'Conversas iniciadas no WhatsApp ou Direct por pessoas que clicaram nos anúncios.' },
    { label: 'Custo por Conversa', value: (meta.costPerMsg || 0) > 0 ? formatCurrency(meta.costPerMsg) : 'N/A', icon: MessageSquare,
      info: 'Investimento dividido pelo número de conversas — quanto custou, em média, cada pessoa que chamou.' },
    { label: 'Impressões', value: formatNumber(meta.impressions), icon: Eye,
      info: 'Quantas vezes os anúncios foram exibidos. A mesma pessoa pode ver mais de uma vez.' },
    { label: 'Alcance', value: formatNumber(meta.reach || 0), icon: Eye,
      info: 'Número de pessoas únicas que viram os anúncios no período.' },
    { label: 'Cliques', value: formatNumber(meta.clicks), icon: Users,
      info: 'Total de cliques nos anúncios (inclui cliques no link, no perfil, em curtir etc.).' },
    { label: 'Frequência', value: (meta.frequency || 0).toFixed(2), icon: BarChart3,
      info: 'Média de vezes que cada pessoa viu os anúncios (impressões ÷ alcance). Muito alta pode indicar anúncio saturado.' },
    { label: 'CTR Médio', value: formatPercent(meta.ctr || 0), icon: MousePointerClick,
      info: 'Taxa de cliques: % das exibições que viraram clique. Quanto maior, mais o anúncio chama atenção.' },
    // Campanhas que levam ao perfil do Instagram
    ...((meta.profileVisits || 0) > 0 ? [
      { label: 'Visitas ao Perfil', value: formatNumber(meta.profileVisits), icon: Eye,
        info: 'Visitas ao perfil do Instagram geradas pelas campanhas que levam ao perfil.' },
      { label: 'Custo por Visita', value: (meta.costPerProfileVisit || 0) > 0 ? formatCurrency(meta.costPerProfileVisit) : 'N/A', icon: DollarSign,
        info: 'Investimento das campanhas de perfil dividido pelas visitas ao perfil.' },
      { label: 'Seguidores', value: formatNumber(meta.followers || 0), icon: Users,
        info: 'Pessoas que começaram a seguir o perfil do Instagram depois de interagir com os anúncios.' },
      { label: 'Custo por Seguidor', value: (meta.costPerFollower || 0) > 0 ? formatCurrency(meta.costPerFollower) : 'N/A', icon: DollarSign,
        info: 'Investimento das campanhas de perfil dividido pelos seguidores ganhos.' },
    ] : []),
  ] : []

  const googleKpis = google ? [
    { label: 'Investimento', value: formatCurrency(google.spend), icon: DollarSign,
      info: 'Total investido em anúncios no Google Ads no período selecionado.' },
    { label: 'Conversões', value: formatNumber(google.conversions || 0), icon: Target,
      info: 'Ações valiosas registradas pelo Google (ex: conversa no WhatsApp, ligação, formulário), conforme configurado na conta.' },
    { label: 'Custo por Conversão', value: (google.costPerConv || 0) > 0 ? formatCurrency(google.costPerConv) : 'N/A', icon: ShoppingCart,
      info: 'Investimento dividido pelo número de conversões — quanto custou, em média, cada resultado.' },
    { label: 'Cliques', value: formatNumber(google.clicks), icon: MousePointerClick,
      info: 'Total de cliques nos anúncios do Google (Pesquisa, Display, YouTube etc.).' },
    { label: 'CPC Médio', value: formatCurrency(google.avgCpc || 0), icon: DollarSign,
      info: 'Custo médio por clique: investimento dividido pelos cliques.' },
    { label: 'CTR Médio', value: formatPercent(google.ctr || 0), icon: BarChart3,
      info: 'Taxa de cliques: % das exibições que viraram clique. No Google Search, CTRs são normalmente maiores que em redes sociais.' },
  ] : []

  // Totais Meta (arvore)
  const metaSpend = metaTree.reduce((a, c) => a + c.spend, 0)
  const metaResults = metaTree.reduce((a, c) => a + (c.resultCount || 0), 0)
  const metaLinkClicks = metaTree.reduce((a, c) => a + (c.linkClicks || 0), 0)

  // Totais Google (tabela plana)
  const gSpend = googleCampaigns.reduce((a, c) => a + c.spend, 0)
  const gClicks = googleCampaigns.reduce((a, c) => a + (c.clicks || 0), 0)
  const gConversions = googleCampaigns.reduce((a, c) => a + (c.conversions || 0), 0)

  // Achata a arvore Meta em linhas visiveis conforme o que esta expandido
  type Row = { level: number; node: any; hasChildren: boolean; kind: 'camp' | 'set' | 'ad' }
  const rows: Row[] = []
  for (const camp of metaTree) {
    rows.push({ level: 0, node: camp, hasChildren: (camp.adSets?.length || 0) > 0, kind: 'camp' })
    if (expanded.has(camp.id)) {
      for (const set of camp.adSets || []) {
        rows.push({ level: 1, node: set, hasChildren: (set.ads?.length || 0) > 0, kind: 'set' })
        if (expanded.has(set.id)) {
          for (const ad of set.ads || []) rows.push({ level: 2, node: ad, hasChildren: false, kind: 'ad' })
        }
      }
    }
  }

  const topAds = (data.ads || []).filter((ad) => ad.platform === 'META').slice(0, 6)

  const periodLabel = `${formatPeriodDate(data.period.start)} - ${formatPeriodDate(data.period.end)}`

  const SectionTitle = ({ platform, children }: { platform: 'meta' | 'google'; children: React.ReactNode }) => (
    <div className="flex items-center gap-2 mb-4">
      {platform === 'meta' ? <InfinityIcon className="w-5 h-5 text-blue-400" /> : <GoogleIcon />}
      <h2 className="text-lg font-semibold text-white">{children}</h2>
    </div>
  )

  // Tooltip explicando a métrica: aparece no HOVER (desktop) ou ao CLICAR/tocar no
  // ícone (mobile, via focus) — e some ao clicar fora (blur). Sem estado JS.
  const KpiGrid = ({ items }: { items: { label: string; value: string; icon: any; info?: string }[] }) => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {items.map((k) => (
        <div key={k.label} className="bg-[#111f38] border border-slate-700/50 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-slate-400 font-medium">{k.label}</p>
            <div className="relative group">
              <button
                type="button"
                aria-label={`O que é ${k.label}?`}
                className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center cursor-help focus:outline-none focus:ring-1 focus:ring-blue-500/60"
              >
                <k.icon className="w-4 h-4 text-blue-400" />
              </button>
              {k.info && (
                <div className="pointer-events-none absolute right-0 top-full mt-2 w-64 z-30 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
                  <div className="bg-[#1b2c4a] border border-slate-600 rounded-lg p-3 shadow-xl">
                    <p className="text-[11px] font-semibold text-white mb-1">{k.label}</p>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{k.info}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="text-2xl font-bold text-white">{k.value}</p>
        </div>
      ))}
    </div>
  )

  return (
    <div className="min-h-screen bg-[#0b1424] text-slate-200">
      {/* Header */}
      <div className="bg-[#0f1c33] border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">{companyName}</h1>
            <p className="text-sm text-slate-400 mt-1">Período selecionado: {periodLabel}</p>
            <div className="relative mt-3">
              <button
                onClick={() => setShowPeriods((v) => !v)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-700/50 hover:bg-slate-700 border border-slate-600/50 text-sm text-slate-200 transition-colors"
              >
                <Calendar className="w-4 h-4" />
                Alterar período
              </button>
              {showPeriods && (
                <div className="absolute z-30 mt-2 bg-[#16233d] border border-slate-700 rounded-xl shadow-2xl flex flex-col sm:flex-row w-[min(94vw,640px)] max-h-[80vh] overflow-y-auto">
                  {/* Períodos rápidos */}
                  <div className="sm:w-44 shrink-0 p-2 border-b sm:border-b-0 sm:border-r border-slate-700">
                    <p className="px-3 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Períodos rápidos</p>
                    {QUICK_PERIODS.map((q) => (
                      <button
                        key={q.label}
                        onClick={() => ('days' in q ? quickCustom(q.days) : changePeriod(q.key))}
                        className={`block w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                          'key' in q && period === q.key ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700/60'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>

                  {/* Calendário: escolha o dia inicial e o final */}
                  <div className="relative p-4 flex-1">
                    <button
                      type="button"
                      onClick={() => setCalBase(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}
                      className="absolute left-3 top-4 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
                      aria-label="Meses anteriores"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => canGoNext && setCalBase(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}
                      disabled={!canGoNext}
                      className="absolute right-3 top-4 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                      aria-label="Próximos meses"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 px-6">
                      {renderMonth(leftDate.getFullYear(), leftDate.getMonth())}
                      {renderMonth(calBase.y, calBase.m)}
                    </div>

                    <p className="text-[11px] text-slate-500 mt-3 text-center">
                      {selStart && !selEnd
                        ? `Início: ${selStart.split('-').reverse().join('/')} — agora clique no dia final`
                        : 'Clique no dia inicial e depois no final — o período aplica sozinho'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {loading && <RefreshCw className="w-4 h-4 text-blue-400 animate-spin" />}
            <div className="text-right">
              <p className="text-sm font-semibold text-white leading-none">Tráfego Pro</p>
              <p className="text-[11px] text-slate-500 mt-1">Relatório de performance</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold">TP</div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-10">

        {/* ════════════════ BLOCO META ADS ════════════════ */}
        {hasMeta && (
          <>
            <section>
              <SectionTitle platform="meta">Visão Geral</SectionTitle>
              <KpiGrid items={metaKpis} />
            </section>

            {/* Tabela de Campanhas Meta (expansivel: campanha -> conjunto -> anuncio) */}
            <section>
              <SectionTitle platform="meta">Tabela de Campanhas</SectionTitle>
              <div className="bg-[#111f38] border border-slate-700/50 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-700/50">
                  <p className="text-white font-semibold">Tabela de Campanhas</p>
                  <p className="text-xs text-slate-400 mt-0.5">{metaTree.length} campanhas encontradas · clique para expandir</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#16233d] text-slate-400">
                      <tr>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">Campanha</th>
                        <th className="text-left px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Status</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Gasto</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Resultados</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">CPR</th>
                        <th className="text-right px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">Cliques no Link</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {rows.map(({ level, node, hasChildren, kind }) => (
                        <tr
                          key={`${kind}-${node.id}`}
                          className={`hover:bg-slate-800/40 ${level === 1 ? 'bg-slate-800/10' : level === 2 ? 'bg-slate-800/20' : ''} ${hasChildren ? 'cursor-pointer' : ''}`}
                          onClick={hasChildren ? () => toggle(node.id) : undefined}
                        >
                          <td className="py-3 pr-3" style={{ paddingLeft: 20 + level * 22 }}>
                            <div className="flex items-center gap-2">
                              {hasChildren ? (
                                <ChevronRight className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${expanded.has(node.id) ? 'rotate-90' : ''}`} />
                              ) : (
                                <span className="w-4 shrink-0" />
                              )}
                              {kind === 'ad' && (
                                <AdThumb token={token} adId={node.id} name={node.name} size="sm" onOpen={() => setPreviewAd({ id: node.id, name: node.name })} />
                              )}
                              <span className={`truncate ${level === 0 ? 'text-slate-100 font-medium' : 'text-slate-300'}`}>{node.name}</span>
                              {kind === 'ad' && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setPreviewAd({ id: node.id, name: node.name }) }}
                                  className="shrink-0 inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 px-1.5 py-0.5 rounded hover:bg-blue-500/10"
                                >
                                  <Play className="w-3 h-3" /> Ver anúncio
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3">{statusBadge(node.status)}</td>
                          <td className="px-3 py-3 text-right text-slate-200">{formatCurrency(node.spend)}</td>
                          <td className="px-3 py-3 text-right">
                            <span className="text-slate-100">{formatNumber(node.resultCount || 0)}</span>
                            {node.resultLabel && <span className="block text-[10px] text-slate-500">{node.resultLabel}</span>}
                            {node.followers != null && <span className="block text-[10px] font-medium text-emerald-400">+{formatNumber(node.followers)} seguidores</span>}
                          </td>
                          <td className="px-3 py-3 text-right text-slate-200">{node.cpr != null ? formatCurrency(node.cpr) : '—'}</td>
                          <td className="px-5 py-3 text-right text-slate-200">{formatNumber(node.linkClicks || 0)}</td>
                        </tr>
                      ))}
                      {metaTree.length === 0 && (
                        <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">Sem campanhas no período</td></tr>
                      )}
                    </tbody>
                    {metaTree.length > 0 && (
                      <tfoot>
                        <tr className="border-t border-slate-700 bg-[#16233d]/50 font-semibold text-slate-100">
                          <td className="px-5 py-3">Total</td>
                          <td className="px-3 py-3"></td>
                          <td className="px-3 py-3 text-right">{formatCurrency(metaSpend)}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(metaResults)}</td>
                          <td className="px-3 py-3 text-right">{metaResults > 0 ? formatCurrency(metaSpend / metaResults) : '—'}</td>
                          <td className="px-5 py-3 text-right">{formatNumber(metaLinkClicks)}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </section>

            {/* Melhores Anúncios (Meta) */}
            {topAds.length > 0 && (
              <section>
                <SectionTitle platform="meta">Melhores Anúncios</SectionTitle>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {topAds.map((ad, i) => (
                    <div key={i} className="bg-[#111f38] border border-slate-700/50 rounded-xl overflow-hidden">
                      <div className="flex gap-3 p-4">
                        {ad.id ? (
                          <AdThumb token={token} adId={ad.id} name={ad.name} size="lg" onOpen={() => setPreviewAd({ id: ad.id, name: ad.name })} />
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-5 h-5 text-slate-600" />
                          </div>
                        )}
                        <div className="min-w-0 flex flex-col">
                          <p className="text-sm font-medium text-slate-100 truncate">{ad.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{ad.campaignName}</p>
                          {ad.id && (
                            <button
                              type="button"
                              onClick={() => setPreviewAd({ id: ad.id, name: ad.name })}
                              className="mt-auto self-start inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                            >
                              <Play className="w-3.5 h-3.5" /> Ver anúncio
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 border-t border-slate-800 divide-x divide-slate-800 text-center">
                        <div className="py-2">
                          <p className="text-[10px] text-slate-500">Gasto</p>
                          <p className="text-xs font-semibold text-slate-200">{formatCurrency(ad.spend)}</p>
                        </div>
                        <div className="py-2">
                          <p className="text-[10px] text-slate-500">{ad.resultLabel || 'Resultados'}</p>
                          <p className="text-xs font-semibold text-slate-200">{formatNumber(ad.resultCount || 0)}</p>
                        </div>
                        <div className="py-2">
                          <p className="text-[10px] text-slate-500">CPR</p>
                          <p className="text-xs font-semibold text-slate-200">{ad.cpr != null ? formatCurrency(ad.cpr) : '—'}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Saldo da Conta (Meta) */}
            {metaAccounts.length > 0 && (
              <section>
                <SectionTitle platform="meta">Saldo da Conta</SectionTitle>
                <div className="space-y-4">
                  {metaAccounts.map((acc, i) => {
                    const bruto = acc.balance
                    const liquido = bruto != null ? bruto * (1 - META_TAX) : null
                    const isPrepaid = acc.fundingType === 'prepaid'
                    return (
                      <div key={i} className="bg-[#111f38] border border-slate-700/50 rounded-xl p-5">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div>
                            <p className="text-white font-semibold">{acc.accountName}</p>
                            <p className="text-[11px] text-slate-500 font-mono">ID: {acc.accountId}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-[11px] px-2 py-0.5 rounded-full border ${
                              acc.active ? 'bg-green-500/10 text-green-400 border-green-500/30' : 'bg-slate-600/20 text-slate-400 border-slate-600/40'
                            }`}>{acc.active ? 'Ativa' : 'Inativa'}</span>
                            {isPrepaid && <span className="text-[11px] px-2 py-0.5 rounded-full border bg-blue-500/10 text-blue-400 border-blue-500/30">Pré-paga</span>}
                          </div>
                        </div>
                        {liquido != null && isPrepaid ? (
                          <div className="mt-4 rounded-lg border border-green-500/30 bg-green-500/5 p-4">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2 text-slate-300">
                                <Wallet className="w-4 h-4 text-green-400" />
                                <span className="text-sm">Saldo disponível:</span>
                              </div>
                              <div className="text-right">
                                <span className="text-xl font-bold text-green-400">{formatCurrency(liquido)}</span>
                                <span className="text-xs text-slate-400 ml-2">(Bruto: {formatCurrency(bruto)})</span>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-2 text-right">Valor líquido já com desconto de 12,15% de impostos da Meta.</p>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800/30 p-4 text-sm text-slate-400">
                            {fundingLabel(acc.fundingType)}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {/* ════════════════ BLOCO GOOGLE ADS ════════════════ */}
        {hasGoogle && (
          <>
            <section className={hasMeta ? 'pt-6 border-t border-slate-800' : ''}>
              <SectionTitle platform="google">Visão Geral</SectionTitle>
              <KpiGrid items={googleKpis} />
            </section>

            {/* Tabela de Campanhas Google (com tipo/objetivo, igual ao Ads Manager) */}
            <section>
              <SectionTitle platform="google">Tabela de Campanhas</SectionTitle>
              <div className="bg-[#111f38] border border-slate-700/50 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-700/50">
                  <p className="text-white font-semibold">Tabela de Campanhas</p>
                  <p className="text-xs text-slate-400 mt-0.5">{googleCampaigns.length} campanhas encontradas</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#16233d] text-slate-400">
                      <tr>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">Campanha</th>
                        <th className="text-left px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Status</th>
                        <th className="text-left px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Objetivo</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Investimento</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Cliques</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">CPC</th>
                        <th className="text-right px-3 py-3 text-[11px] font-semibold uppercase tracking-wide">Conversões</th>
                        <th className="text-right px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">Custo/Conv.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {googleCampaigns.map((c, i) => {
                        const channel = c.objective && GOOGLE_CHANNEL_LABEL[c.objective]
                          ? { label: GOOGLE_CHANNEL_LABEL[c.objective], cls: GOOGLE_CHANNEL_CLASS_DARK[c.objective] || 'bg-slate-500/10 text-slate-300 border-slate-500/30' }
                          : null
                        const cpc = (c.clicks || 0) > 0 ? c.spend / c.clicks : null
                        const costConv = (c.conversions || 0) > 0 ? c.spend / c.conversions : null
                        return (
                          <tr key={i} className="hover:bg-slate-800/40">
                            <td className="px-5 py-3 text-slate-100 font-medium">{c.name}</td>
                            <td className="px-3 py-3">{statusBadge(c.status)}</td>
                            <td className="px-3 py-3">
                              {channel ? (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${channel.cls}`}>{channel.label}</span>
                              ) : (
                                <span className="text-slate-500 text-xs">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-200">{formatCurrency(c.spend)}</td>
                            <td className="px-3 py-3 text-right text-slate-200">{formatNumber(c.clicks || 0)}</td>
                            <td className="px-3 py-3 text-right text-slate-200">{cpc != null ? formatCurrency(cpc) : '—'}</td>
                            <td className="px-3 py-3 text-right text-slate-100">{formatNumber(c.conversions || 0)}</td>
                            <td className="px-5 py-3 text-right text-slate-200">{costConv != null ? formatCurrency(costConv) : '—'}</td>
                          </tr>
                        )
                      })}
                      {googleCampaigns.length === 0 && (
                        <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">Sem campanhas no período</td></tr>
                      )}
                    </tbody>
                    {googleCampaigns.length > 0 && (
                      <tfoot>
                        <tr className="border-t border-slate-700 bg-[#16233d]/50 font-semibold text-slate-100">
                          <td className="px-5 py-3">Total</td>
                          <td className="px-3 py-3"></td>
                          <td className="px-3 py-3"></td>
                          <td className="px-3 py-3 text-right">{formatCurrency(gSpend)}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(gClicks)}</td>
                          <td className="px-3 py-3 text-right">{gClicks > 0 ? formatCurrency(gSpend / gClicks) : '—'}</td>
                          <td className="px-3 py-3 text-right">{formatNumber(gConversions)}</td>
                          <td className="px-5 py-3 text-right">{gConversions > 0 ? formatCurrency(gSpend / gConversions) : '—'}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </section>

            {/* Saldo da Conta (Google) */}
            {googleAccounts.length > 0 && (
              <section>
                <SectionTitle platform="google">Saldo da Conta</SectionTitle>
                <div className="space-y-4">
                  {googleAccounts.map((acc, i) => (
                    <div key={i} className="bg-[#111f38] border border-slate-700/50 rounded-xl p-5">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <p className="text-white font-semibold">{acc.accountName}</p>
                          <p className="text-[11px] text-slate-500 font-mono">ID: {acc.accountId}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] px-2 py-0.5 rounded-full border ${
                            acc.active ? 'bg-green-500/10 text-green-400 border-green-500/30' : 'bg-slate-600/20 text-slate-400 border-slate-600/40'
                          }`}>{acc.active ? 'Ativa' : 'Inativa'}</span>
                          {acc.fundingType === 'monthly_invoicing' && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full border bg-green-500/10 text-green-400 border-green-500/30">Faturamento Ativo</span>
                          )}
                        </div>
                      </div>
                      {acc.balance != null ? (
                        <div className="mt-4 rounded-lg border border-green-500/30 bg-green-500/5 p-4">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 text-slate-300">
                              <Wallet className="w-4 h-4 text-green-400" />
                              <span className="text-sm">Saldo disponível:</span>
                            </div>
                            <span className="text-xl font-bold text-green-400">{formatCurrency(acc.balance)}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 rounded-lg border border-slate-700 bg-slate-800/30 p-4 text-sm text-slate-400">
                          {fundingLabel(acc.fundingType)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {!hasMeta && !hasGoogle && (
          <div className="bg-[#111f38] border border-slate-700/50 rounded-xl p-12 text-center text-slate-500">
            Sem dados no período selecionado
          </div>
        )}

        <p className="text-center text-[11px] text-slate-600 pt-4">
          Dados extraídos das plataformas de anúncios · Atualizado automaticamente
        </p>
      </div>
      {previewAd && <AdPreviewModal key={previewAd.id} token={token} ad={previewAd} onClose={() => setPreviewAd(null)} />}
    </div>
  )
}
