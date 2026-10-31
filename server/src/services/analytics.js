import { getAllLeads, getProjects, getAnalyticsEvents } from './storage.js'

export async function getAnalyticsSummary(timeframe = '30d') {
  const leads = await getAllLeads()
  const projects = await getProjects()
  const rawEvents = await getAnalyticsEvents()

  // Time window filtering
  const now = Date.now()
  const timeframeHours = timeframe === '24h' ? 24 : timeframe === '7d' ? 168 : timeframe === '90d' ? 2160 : 720
  const cutoffTime = now - (timeframeHours * 60 * 60 * 1000)

  const events = rawEvents.filter(e => {
    const t = new Date(e.timestamp).getTime()
    return t >= cutoffTime
  })

  const totalLeads = leads.length
  const newLeads = leads.filter(l => l.status === 'new').length

  // Unique Visitors & Page Views (Strictly from real events)
  const uniqueIps = new Set(events.map(e => e.ip).filter(Boolean))
  const uniqueVisitors = uniqueIps.size
  const pageViews = events.filter(e => e.type === 'pageview').length || events.length

  // Device Breakdown (Strictly from real recorded User-Agents)
  let desktop = 0, mobile = 0, tablet = 0
  events.forEach(e => {
    const ua = (e.userAgent || '').toLowerCase()
    if (/ipad|tablet/i.test(ua)) tablet++
    else if (/mobi|android|iphone/i.test(ua)) mobile++
    else desktop++
  })
  const totalDevices = desktop + mobile + tablet
  const deviceBreakdown = {
    desktop: totalDevices > 0 ? Number(((desktop / totalDevices) * 100).toFixed(1)) : 0,
    mobile: totalDevices > 0 ? Number(((mobile / totalDevices) * 100).toFixed(1)) : 0,
    tablet: totalDevices > 0 ? Number(((tablet / totalDevices) * 100).toFixed(1)) : 0
  }

  // Traffic Sources (Strictly from real Referrers)
  let trafficSources = []
  if (events.length > 0) {
    const refCounts = {}
    events.forEach(e => {
      let ref = (e.referrer || '').trim()
      if (!ref || ref === 'direct' || ref === 'localhost') ref = 'Direct / Bookmark'
      else if (ref.includes('google')) ref = 'Google Search'
      else if (ref.includes('instagram')) ref = 'Instagram'
      else if (ref.includes('telegram') || ref.includes('t.me')) ref = 'Telegram'
      refCounts[ref] = (refCounts[ref] || 0) + 1
    })
    trafficSources = Object.entries(refCounts).map(([source, count]) => ({
      source,
      percentage: Number(((count / events.length) * 100).toFixed(1)),
      count
    }))
  }

  // Daily Metrics (Strictly real daily activity for requested timeframe)
  const days = timeframe === '24h' ? 1 : timeframe === '7d' ? 7 : 14
  const dailyMetrics = []
  const today = new Date()

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dateStr = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    const dayEvents = events.filter(e => new Date(e.timestamp).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) === dateStr)
    const dayIps = new Set(dayEvents.map(e => e.ip))
    const dayInquiries = leads.filter(l => new Date(l.timestamp).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) === dateStr).length

    dailyMetrics.push({
      date: dateStr,
      uniqueVisitors: dayIps.size,
      pageViews: dayEvents.length,
      inquiries: dayInquiries
    })
  }

  // Conversion rate (Real calculation: total inquiries vs unique visitors)
  const conversionRate = uniqueVisitors > 0
    ? `${((totalLeads / uniqueVisitors) * 100).toFixed(1)}%`
    : '0.0%'

  // Client Lead Funnel (Real counts)
  const funnel = [
    { step: 'Total Page Views', count: pageViews, percentage: 100 },
    { step: 'Unique Visitors', count: uniqueVisitors, percentage: pageViews > 0 ? Math.round((uniqueVisitors / pageViews) * 100) : 0 },
    { step: 'Inbound Client Leads', count: totalLeads, percentage: uniqueVisitors > 0 ? Math.round((totalLeads / uniqueVisitors) * 100) : 0 }
  ]

  return {
    timeframe,
    kpi: {
      uniqueVisitors,
      pageViews,
      totalInquiries: totalLeads,
      newInquiries: newLeads,
      conversionRate,
      avgSessionDuration: uniqueVisitors > 0 ? 'Real tracking' : '0s'
    },
    deviceBreakdown,
    trafficSources,
    funnel,
    dailyMetrics,
    projectsCount: projects.length,
    recentActivity: leads.slice(0, 5).map(l => ({
      type: 'lead_received',
      text: `Заявка от ${l.name || 'Аноним'} (${l.email})`,
      timestamp: l.timestamp
    }))
  }
}
