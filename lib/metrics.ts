import { prisma } from './prisma'
import { getResultByObjective } from './result-by-objective'

// Fonte unica de verdade da agregacao de metricas por cliente + periodo.
// Usada pela area logada (/api/metrics) e pelo dashboard publico (/api/shared/[token]/metrics).

// ── Helpers para a arvore hierarquica (campanha -> conjunto -> anuncio) ──
type RawAgg = {
  spend: number; impressions: number; leads: number; msgConv: number
  conversions: number; profileVisits: number; landingPageViews: number; linkClicks: number
  instagramFollows: number
}
const emptyAgg = (): RawAgg => ({ spend: 0, impressions: 0, leads: 0, msgConv: 0, conversions: 0, profileVisits: 0, landingPageViews: 0, linkClicks: 0, instagramFollows: 0 })
function addMetric(agg: RawAgg, m: any) {
  agg.spend += m.spend; agg.impressions += m.impressions
  agg.leads += m.leads; agg.msgConv += (m.msgConversations || 0); agg.conversions += m.conversions
  agg.profileVisits += (m.profileVisits || 0); agg.landingPageViews += (m.landingPageViews || 0); agg.linkClicks += (m.linkClicks || 0)
  agg.instagramFollows += (m.instagramFollows || 0)
}
function addAgg(dst: RawAgg, src: RawAgg) {
  dst.spend += src.spend; dst.impressions += src.impressions; dst.leads += src.leads; dst.msgConv += src.msgConv
  dst.conversions += src.conversions; dst.profileVisits += src.profileVisits; dst.landingPageViews += src.landingPageViews; dst.linkClicks += src.linkClicks
  dst.instagramFollows += src.instagramFollows
}
function nodeMetrics(objective: string | null | undefined, destinationType: string | null | undefined, agg: RawAgg) {
  const r = getResultByObjective(objective, {
    leads: agg.leads, msgConv: agg.msgConv, conversions: agg.conversions,
    profileVisits: agg.profileVisits, landingPageViews: agg.landingPageViews, linkClicks: agg.linkClicks,
    instagramFollows: agg.instagramFollows, destinationType,
  })
  return { spend: agg.spend, resultCount: r.count, resultLabel: r.label, cpr: r.count > 0 ? agg.spend / r.count : null, linkClicks: agg.linkClicks, followers: r.follows }
}

export interface ComputeMetricsInput {
  clientId: string
  start: Date
  end: Date
}

export async function computeClientMetrics({ clientId, start, end }: ComputeMetricsInput) {
  // select explícito: evita puxar accessToken/refreshToken e colunas não usadas
  // em TODA requisição de dashboard (menos egress do banco, menos memória)
  const metricSelect = {
    date: true, spend: true, impressions: true, reach: true, clicks: true,
    linkClicks: true, ctr: true, cpc: true, leads: true, msgConversations: true,
    conversions: true, profileVisits: true, landingPageViews: true, instagramFollows: true, roas: true, frequency: true,
  } as const

  const adAccounts = await prisma.adAccount.findMany({
    where: { clientId },
    select: {
      platform: true, accountName: true, accountId: true, active: true,
      fundingType: true, balance: true,
      campaigns: {
        select: {
          id: true, name: true, status: true, objective: true, destinationType: true,
          dailyMetrics: { where: { date: { gte: start, lte: end } }, select: metricSelect },
          adSets: {
            select: {
              id: true, name: true, status: true,
              ads: {
                select: {
                  id: true, name: true, status: true, thumbnailUrl: true,
                  dailyMetrics: { where: { date: { gte: start, lte: end } }, select: metricSelect },
                },
              },
            },
          },
        },
      },
    },
  })

  let totalSpend = 0, totalImpressions = 0, totalReach = 0, totalClicks = 0
  let totalLeads = 0, totalMsgConv = 0, totalConversions = 0
  let totalCtr = 0, totalCpc = 0, totalRoas = 0, roasCount = 0, metricCount = 0
  let totalFrequency = 0, freqCount = 0

  const byPlatform: Record<string, any> = {}
  const campaignMap = new Map<string, any>()
  const dailyMap = new Map<string, any>()
  const dailyByPlatform: Record<string, Map<string, any>> = {}

  for (const account of adAccounts) {
    const platform = account.platform
    if (!byPlatform[platform]) {
      byPlatform[platform] = { spend: 0, impressions: 0, reach: 0, clicks: 0, ctr: 0, cpcSum: 0, leads: 0, msgConversations: 0, conversions: 0, ctrCount: 0, profileVisits: 0, profileSpend: 0, followers: 0 }
    }

    for (const campaign of account.campaigns) {
      let campSpend = 0, campImpressions = 0, campReach = 0, campClicks = 0, campLinkClicks = 0
      let campLeads = 0, campMsgConv = 0, campConversions = 0, campProfileVisits = 0, campLandingPageViews = 0, campFollows = 0
      let campCtr = 0, campCpc = 0, campRoas = 0, campRoasCount = 0, campCount = 0

      for (const m of campaign.dailyMetrics) {
        const msgConv = (m as any).msgConversations || 0
        totalSpend += m.spend; totalImpressions += m.impressions; totalReach += m.reach
        totalClicks += m.clicks; totalLeads += m.leads; totalMsgConv += msgConv
        totalConversions += m.conversions; totalCtr += m.ctr; totalCpc += m.cpc; metricCount++
        if (m.frequency) { totalFrequency += m.frequency; freqCount++ }

        byPlatform[platform].spend += m.spend
        byPlatform[platform].impressions += m.impressions
        byPlatform[platform].reach += m.reach
        byPlatform[platform].cpcSum += m.cpc
        byPlatform[platform].clicks += m.clicks
        byPlatform[platform].leads += m.leads
        byPlatform[platform].msgConversations += msgConv
        byPlatform[platform].conversions += m.conversions
        byPlatform[platform].ctr += m.ctr
        byPlatform[platform].ctrCount++

        if (m.roas) { totalRoas += m.roas; roasCount++ }

        campSpend += m.spend; campImpressions += m.impressions; campReach += m.reach; campClicks += m.clicks
        campLinkClicks += (m as any).linkClicks || 0
        campLeads += m.leads; campMsgConv += msgConv; campConversions += m.conversions
        campProfileVisits += (m as any).profileVisits || 0
        campLandingPageViews += (m as any).landingPageViews || 0
        campFollows += (m as any).instagramFollows || 0
        campCtr += m.ctr; campCpc += m.cpc
        if (m.roas) { campRoas += m.roas; campRoasCount++ }
        campCount++

        const dateKey = m.date.toISOString().substring(0, 10)
        if (!dailyMap.has(dateKey)) dailyMap.set(dateKey, { date: dateKey, spend: 0, clicks: 0, leads: 0, msgConversations: 0, conversions: 0, costPerMsg: 0 })
        const d = dailyMap.get(dateKey)!
        d.spend += m.spend; d.clicks += m.clicks; d.leads += m.leads
        d.msgConversations += msgConv; d.conversions += m.conversions

        // Série diária POR PLATAFORMA (gráficos separados Meta/Google)
        if (!dailyByPlatform[platform]) dailyByPlatform[platform] = new Map()
        const pMap = dailyByPlatform[platform]
        if (!pMap.has(dateKey)) pMap.set(dateKey, { date: dateKey, spend: 0, clicks: 0, leads: 0, msgConversations: 0, conversions: 0, costPerMsg: 0 })
        const dp = pMap.get(dateKey)!
        dp.spend += m.spend; dp.clicks += m.clicks; dp.leads += m.leads
        dp.msgConversations += msgConv; dp.conversions += m.conversions
      }

      if (campSpend > 0 || campImpressions > 0) {
        const { count: resultCount, label: resultLabel, follows } = getResultByObjective(campaign.objective, {
          leads: campLeads, msgConv: campMsgConv, conversions: campConversions,
          profileVisits: campProfileVisits, landingPageViews: campLandingPageViews, linkClicks: campLinkClicks,
          instagramFollows: campFollows, destinationType: campaign.destinationType,
        })
        // Totais de perfil do IG por plataforma: só campanhas de perfil (as demais têm visitas orgânicas)
        if (follows !== null) {
          byPlatform[platform].profileVisits += resultCount
          byPlatform[platform].profileSpend += campSpend
          byPlatform[platform].followers += follows
        }
        campaignMap.set(campaign.id, {
          name: campaign.name,
          platform,
          status: campaign.status,
          objective: campaign.objective,
          spend: campSpend,
          impressions: campImpressions,
          reach: campReach,
          clicks: campClicks,
          linkClicks: campLinkClicks,
          leads: campLeads,
          msgConversations: campMsgConv,
          conversions: campConversions,
          resultCount,
          resultLabel,
          followers: follows,
          cpr: resultCount > 0 ? campSpend / resultCount : null,
          ctr: campCount > 0 ? campCtr / campCount : 0,
          cpc: campCount > 0 ? campCpc / campCount : 0,
          roas: campRoasCount > 0 ? campRoas / campRoasCount : null,
        })
      }
    }
  }

  // Finaliza médias/derivadas por plataforma (usadas nas "Visão Geral" separadas do dashboard compartilhado)
  for (const p of Object.values(byPlatform)) {
    p.ctr = p.ctrCount > 0 ? p.ctr / p.ctrCount : 0
    p.avgCtr = p.ctr // alias — o PDF (pdf-generator) lê avgCtr; dashboards leem ctr
    p.avgCpc = p.ctrCount > 0 ? p.cpcSum / p.ctrCount : 0
    p.costPerMsg = p.msgConversations > 0 ? p.spend / p.msgConversations : 0
    p.costPerConv = p.conversions > 0 ? p.spend / p.conversions : 0
    p.frequency = p.reach > 0 ? p.impressions / p.reach : 0
    p.costPerProfileVisit = p.profileVisits > 0 ? p.profileSpend / p.profileVisits : 0
    p.costPerFollower = p.followers > 0 ? p.profileSpend / p.followers : 0
    delete p.ctrCount
    delete p.cpcSum
  }

  const avgCtr = metricCount > 0 ? totalCtr / metricCount : 0
  const avgCpc = metricCount > 0 ? totalCpc / metricCount : 0
  const avgCpl = totalLeads > 0 ? totalSpend / totalLeads : 0
  const avgCostPerMsg = totalMsgConv > 0 ? totalSpend / totalMsgConv : 0
  const avgRoas = roasCount > 0 ? totalRoas / roasCount : null
  const avgFrequency = freqCount > 0 ? totalFrequency / freqCount : 0

  const campaigns = Array.from(campaignMap.values()).sort((a, b) => b.spend - a.spend)
  const chartData = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, costPerMsg: d.msgConversations > 0 ? d.spend / d.msgConversations : 0 }))

  const chartDataByPlatform: Record<string, any[]> = {}
  for (const [plat, map] of Object.entries(dailyByPlatform)) {
    chartDataByPlatform[plat] = Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ ...d, costPerMsg: d.msgConversations > 0 ? d.spend / d.msgConversations : 0 }))
  }

  // Ad-level aggregation
  const adMap = new Map<string, any>()
  for (const account of adAccounts) {
    for (const campaign of account.campaigns) {
      for (const adSet of (campaign as any).adSets || []) {
        for (const ad of adSet.ads || []) {
          let adSpend = 0, adImpressions = 0, adReach = 0, adClicks = 0, adLinkClicks = 0
          let adLeads = 0, adMsgConv = 0, adConversions = 0, adProfileVisits = 0, adLandingPageViews = 0, adFollows = 0
          let adCtr = 0, adCpc = 0, adCount = 0
          for (const m of ad.dailyMetrics) {
            adSpend += m.spend; adImpressions += m.impressions; adReach += m.reach
            adClicks += m.clicks; adLinkClicks += (m as any).linkClicks || 0
            adLeads += m.leads; adMsgConv += (m as any).msgConversations || 0; adConversions += m.conversions
            adProfileVisits += (m as any).profileVisits || 0; adLandingPageViews += (m as any).landingPageViews || 0
            adFollows += (m as any).instagramFollows || 0
            adCtr += m.ctr; adCpc += m.cpc; adCount++
          }
          if (adSpend > 0 || adImpressions > 0) {
            const { count: adResultCount, label: adResultLabel, follows: adFollowers } = getResultByObjective(campaign.objective, {
              leads: adLeads, msgConv: adMsgConv, conversions: adConversions,
              profileVisits: adProfileVisits, landingPageViews: adLandingPageViews, linkClicks: adLinkClicks,
              instagramFollows: adFollows, destinationType: campaign.destinationType,
            })
            adMap.set(ad.id, {
              id: ad.id,
              name: ad.name,
              status: ad.status,
              thumbnailUrl: ad.thumbnailUrl || null,
              platform: account.platform,
              campaignName: campaign.name,
              spend: adSpend, impressions: adImpressions, reach: adReach,
              clicks: adClicks, linkClicks: adLinkClicks, leads: adLeads,
              msgConversations: adMsgConv, conversions: adConversions,
              resultCount: adResultCount,
              resultLabel: adResultLabel,
              followers: adFollowers,
              cpr: adResultCount > 0 ? adSpend / adResultCount : null,
              ctr: adCount > 0 ? adCtr / adCount : 0,
              cpc: adCount > 0 ? adCpc / adCount : 0,
            })
          }
        }
      }
    }
  }
  const ads = Array.from(adMap.values()).sort((a, b) => {
    const camp = a.campaignName.localeCompare(b.campaignName, 'pt-BR')
    if (camp !== 0) return camp
    return b.spend - a.spend
  })

  // Arvore hierarquica campanha -> conjunto -> anuncio (para tabela expansivel).
  // Agrega de baixo pra cima (anuncio -> conjunto -> campanha) para os totais baterem.
  // Inclui entidades com atividade no periodo (spend/impressions > 0), com o status real
  // de cada uma (Ativo/Pausado). Campanhas sem dados de anuncio (ex: Google) viram folha.
  const tree: any[] = []
  for (const account of adAccounts) {
    for (const campaign of account.campaigns) {
      const objective = campaign.objective
      const destinationType = campaign.destinationType
      const adSetNodes: any[] = []
      const campAgg = emptyAgg()

      for (const adSet of (campaign as any).adSets || []) {
        const adNodes: any[] = []
        const setAgg = emptyAgg()
        for (const ad of adSet.ads || []) {
          const adAgg = emptyAgg()
          for (const m of ad.dailyMetrics) addMetric(adAgg, m)
          if (adAgg.spend > 0 || adAgg.impressions > 0) {
            adNodes.push({ id: ad.id, name: ad.name, status: ad.status, thumbnailUrl: ad.thumbnailUrl || null, ...nodeMetrics(objective, destinationType, adAgg) })
            addAgg(setAgg, adAgg)
          }
        }
        if (adNodes.length > 0) {
          adNodes.sort((a, b) => b.spend - a.spend)
          adSetNodes.push({ id: adSet.id, name: adSet.name, status: adSet.status, ...nodeMetrics(objective, destinationType, setAgg), ads: adNodes })
          addAgg(campAgg, setAgg)
        }
      }

      if (adSetNodes.length > 0) {
        adSetNodes.sort((a, b) => b.spend - a.spend)
        tree.push({ id: campaign.id, name: campaign.name, platform: account.platform, status: campaign.status, ...nodeMetrics(objective, destinationType, campAgg), adSets: adSetNodes })
      } else {
        // Sem dados de anuncio — usa metricas da propria campanha (ex: Google Ads)
        const cAgg = emptyAgg()
        for (const m of campaign.dailyMetrics) addMetric(cAgg, m)
        if (cAgg.spend > 0 || cAgg.impressions > 0) {
          tree.push({ id: campaign.id, name: campaign.name, platform: account.platform, status: campaign.status, ...nodeMetrics(objective, destinationType, cAgg), adSets: [] })
        }
      }
    }
  }
  tree.sort((a, b) => b.spend - a.spend)

  // Snapshot financeiro das contas (secao "Saldo da Conta").
  // Apenas campos seguros — este payload alimenta o dashboard PUBLICO, entao NAO
  // inclui fundingDisplay (pode ter final do cartao) nem gasto total/moeda.
  const accounts = adAccounts.map((a) => ({
    accountName: a.accountName,
    accountId: a.accountId,
    platform: a.platform,
    active: a.active,
    fundingType: a.fundingType,
    balance: a.balance,
  }))

  return {
    summary: {
      totalSpend,
      totalImpressions,
      totalReach,
      totalClicks,
      totalLeads,
      totalMsgConv,
      totalConversions,
      avgCtr,
      avgCpc,
      avgCpl,
      avgCostPerMsg,
      avgRoas,
      avgFrequency,
    },
    byPlatform,
    campaigns,
    ads,
    tree,
    chartData,
    chartDataByPlatform,
    accounts,
  }
}
